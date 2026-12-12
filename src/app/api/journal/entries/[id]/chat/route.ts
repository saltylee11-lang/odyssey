import { NextResponse } from "next/server";
import { getSupabaseServer } from "@/lib/db";
import { SYSTEM_PROMPT } from "@/lib/ai/prompts";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  // Auth check
  const supabase = await getSupabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });

  // Verify ownership
  const { data: entry, error: entryErr } = await supabase
    .from("journal_entries")
    .select("*")
    .eq("id", id)
    .eq("user_id", user.id)
    .single();

  if (entryErr || !entry) return NextResponse.json({ error: "记录不存在" }, { status: 404 });

  const { content, apiKey } = await request.json().catch(() => null) ?? {};
  if (typeof content !== "string" || !content.trim() || typeof apiKey !== "string" || !apiKey.trim()) {
    return NextResponse.json({ error: "缺少参数" }, { status: 400 });
  }

  // Get existing AI messages
  const { data: existingMessages, error: historyError } = await supabase
    .from("ai_messages")
    .select("*")
    .eq("entry_id", id)
    .order("sequence", { ascending: true });

  if (historyError) return NextResponse.json({error:"暂时无法读取对话。"}, {status:503});

  // Build conversation
  const messages: { role: string; content: string }[] = [
    { role: "system", content: SYSTEM_PROMPT },
    { role: "user", content: entry.content },
    ...(existingMessages ?? []).map((m: {role: string; content: string}) => ({ role: m.role, content: m.content })),
    { role: "user", content },
  ];

  // Stream from DeepSeek
  const deepseekRes = await fetch("https://api.deepseek.com/chat/completions", {
    method: "POST",
    cache: "no-store",
    signal: AbortSignal.any([request.signal, AbortSignal.timeout(55_000)]),
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: "deepseek-chat",
      messages,
      temperature: 0.8,
      max_tokens: 1024,
      stream: true,
    }),
  }).catch(() => null);
  if (!deepseekRes?.ok || !deepseekRes.body) {
    return NextResponse.json({ error: "对话服务暂时不可用，请稍后重试。" }, { status: 502 });
  }

  const nextSeq = (existingMessages?.at(-1)?.sequence ?? 0) + 1;
  const decoder = new TextDecoder();
  const reader = deepseekRes.body.getReader();
  let fullResponse = "", buffer = "", complete = false;
  function parseLine(line: string) {
    if (!line.startsWith("data:")) return;
    const data = line.slice(5).trim();
    if (data === "[DONE]") { complete = true; return; }
    if (!data) return;
    const delta = JSON.parse(data).choices?.[0]?.delta?.content;
    if (typeof delta === "string") fullResponse += delta;
  }
  const stream = new ReadableStream({
    async start(controller) {
      try {
        for (;;) {
          const {done, value} = await reader.read();
          if (done) break;
          controller.enqueue(value);
          buffer += decoder.decode(value, {stream:true});
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";
          lines.forEach(parseLine);
        }
        parseLine(buffer + decoder.decode());
        if (!complete || !fullResponse.trim()) throw Error("回复中断。");
        // One database statement keeps a partial or conflicting turn out of the journal.
        const { error } = await supabase.from("ai_messages").insert([
          {entry_id:id, sequence:nextSeq, role:"user", content},
          {entry_id:id, sequence:nextSeq+1, role:"assistant", content:fullResponse},
        ]);
        if (error) throw Error("这轮对话未能保存。");
        const summary = fullResponse.match(/【摘要[：:]\s*(.+?)】/)?.[1];
        if (summary) await supabase.from("journal_entries").update({summary})
          .eq("id",id).eq("user_id",user.id).eq("summary",entry.summary);
        controller.close();
      } catch {
        controller.error(new Error("本次对话中断，请检查记录。"));
      } finally { reader.releaseLock(); }
    },
    cancel() { return reader.cancel(); }
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  });
}
