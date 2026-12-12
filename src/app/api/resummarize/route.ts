import { NextResponse } from "next/server";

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
        {
          role: "system",
          content:
            "你是一个温柔的摘要助手。用户有一段个人记录，请用一句话（15字以内）概括这段记录的核心感受或洞见，要具体、可回忆，像朋友留下的便签。只返回摘要本身，不要加任何前缀、引号或解释。好的例子：「被理解的感觉真好」「学会和焦虑做朋友」「原来我比自己想象的勇敢」",
        },
        { role: "user", content },
      ],
      temperature: 0.5,
      max_tokens: 64,
    }),
  }).catch(() => null);

  if (!res) return NextResponse.json({ error: "暂时连不上 DeepSeek，请稍后重试。" }, { status: 502 });
  if (!res.ok) {
    return NextResponse.json({ error: `DeepSeek API 错误: ${res.status}` }, { status: res.status });
  }

  const data = await res.json().catch(() => null);
  if (typeof data?.choices?.[0]?.message?.content !== "string" || !data.choices[0].message.content.trim())
    return NextResponse.json({error:"没有收到有效回复，请稍后再试。"}, { status: 502 });
  const summary = (data.choices[0].message.content as string).trim();

  return NextResponse.json({ summary });
}
