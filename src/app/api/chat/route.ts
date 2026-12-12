import { NextResponse } from "next/server";
import { SYSTEM_PROMPT } from "@/lib/ai/prompts";

export async function POST(request: Request) {
  const { content, apiKey } = await request.json().catch(() => null) ?? {};

  if (typeof content !== "string" || !content.trim() || typeof apiKey !== "string" || !apiKey.trim()) {
    return NextResponse.json({ error: "缺少参数" }, { status: 400 });
  }

  const res = await fetch("https://api.deepseek.com/chat/completions", {
    method: "POST",
    cache: "no-store",
    signal: AbortSignal.any([request.signal, AbortSignal.timeout(55_000)]),
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: "deepseek-chat",
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content },
      ],
      temperature: 0.8,
      max_tokens: 1024,
    }),
  }).catch(() => null);

  if (!res) return NextResponse.json({ error: "暂时连不上 DeepSeek，请稍后重试。" }, { status: 502 });
  if (!res.ok) {
    return NextResponse.json(
      { error: `DeepSeek API 错误: ${res.status}` },
      { status: res.status }
    );
  }

  const data = await res.json().catch(() => null);
  if (typeof data?.choices?.[0]?.message?.content !== "string" || !data.choices[0].message.content.trim())
    return NextResponse.json({error:"没有收到有效回复，请稍后再试。"}, { status: 502 });
  const fullText = data.choices[0].message.content as string;

  const summaryMatch = fullText.match(/【摘要[：:]\s*(.+?)】/);
  let summary = summaryMatch ? summaryMatch[1] : "";
  const reply = fullText.replace(/【摘要[：:].+?】/, "").trim();

  // If summary is too similar to content or empty, return empty
  if (summary && content && (summary.trim() === content.trim().slice(0, summary.length) || summary.length < 3)) {
    summary = "";
  }

  return NextResponse.json({ reply, summary });
}
