"use client";

import { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore } from "react";
import { differenceInCalendarDays, format, parseISO } from "date-fns";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createEntry, createEntryWithAI } from "@/actions/journal";
import { chatWithAI } from "@/lib/ai";
import { Button } from "@/components/ui/Button";
import { PageHeader } from "@/components/ui/PageHeader";
import { JournalText } from "@/components/JournalText";
import { JournalField, type JournalFieldHandle } from "@/components/ui/JournalField";
import { Textarea } from "@/components/ui/Textarea";
import { useToast } from "@/components/ui/Toast";
import { createClient } from "@/lib/auth/client";
import type { ReactNode } from "react";
import { useJournalDraft, type ImportedDraft } from "./useJournalDraft";

import { momentTags } from "@/lib/moments";
import { MomentButtons } from "@/components/MomentButtons";
import { characterCount } from "@/lib/writing-count";
import { readJournalKey, subscribeKey } from "@/lib/journal-key";
import { trialOwner, newTrialEntry } from "@/lib/trial-journal";

const prompt = "芒格说我们每个人应该启用内部积分牌，它的分数只能由你自己填写，你的分数是你的好奇心、你的求知欲、你内心的平静、你拥有的深度关系、你帮助过的人、以及你是否忠于自己的原则，你活着是为了取悦你自己，为了成为一个你自己尊敬的人。";

export function JournalEditor({ owner, birthdate, journalOrigin = birthdate, day: target, guided, seed, draftLinks }: {
  owner: string; birthdate: string; journalOrigin?: string; day: number | null; guided: boolean; seed?: ImportedDraft; draftLinks?: ReactNode;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const { draft, day, status, update, clearSaved } = useJournalDraft(owner, birthdate, journalOrigin, target, guided, seed);
  const paper = useRef<JournalFieldHandle>(null);
  const lock = useRef(false);
  const [busy, setBusy] = useState<"" | "chat" | "save">("");
  const [error, setError] = useState("");
  const trial = owner === trialOwner;
  const base = trial ? "/trial" : "";
  const apiKey = useSyncExternalStore(subscribeKey, () => readJournalKey(trial, owner), () => "");
  const { content, messages, reply, summary } = draft;
  const conversation = guided || messages.length > 0;
  const text = [content, ...messages.filter(m => m.role === "user").map(m => m.content), reply].filter(Boolean).join("\n\n");
  const ready = day !== null && !busy;
  const active = useRef(false);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);

  async function chat() {
    if (!ready || !apiKey || lock.current) return;
    lock.current = true;
    setBusy("chat");
    setError("");
    const history = reply.trim() ? [...messages, { role: "user" as const, content: reply.trim() }] : messages;
    const input = messages.length || reply.trim()
      ? [content && `我的日记：${content}`, ...history.map(m => `${m.role === "user" ? "我" : "回声"}：${m.content}`), "请根据上面的记录继续回应我。"].filter(Boolean).join("\n\n")
      : guided ? "请温和地问我一个可以从今天的具体经历开始回答的问题。" : content;
    try {
      const response = await chatWithAI(input, apiKey);
      if (active.current) update({ messages: [...history, { role: "assistant", content: response.reply }], reply: "", summary: response.summary });
    } catch (e) { setError(e instanceof Error ? e.message : "连接失败，可以再试一次。"); }
    finally { lock.current = false; setBusy(""); }
  }

  const startedGuidance = useRef(false);
  const beginGuidance = useEffectEvent(() => { void chat(); });
  useEffect(() => {
    if (!guided || !apiKey || !ready || status !== "empty" || startedGuidance.current) return;
    startedGuidance.current = true;
    beginGuidance();
  }, [guided, apiKey, ready, status]);

  async function save() {
    if (day === null || !text.trim() || lock.current) return;
    lock.current = true;
    setBusy("save");
    setError("");
    try {
      const transcript = reply.trim() ? [...messages, { role: "user" as const, content: reply.trim() }] : messages;
      const tags = momentTags(draft.moment);
      const entry = trial ? newTrialEntry(text,tags,day,birthdate,summary,transcript) : transcript.length
        ? await createEntryWithAI(text, tags, birthdate, "", summary, undefined, day, transcript)
        : await createEntry(text, tags, birthdate, day);
      if ("messagesSaved" in entry && !entry.messagesSaved) toast("正文已保存，对话附件保存失败，已保留本机草稿。", "error");
      else {
        clearSaved();
        if (seed) {
          const {error} = await createClient().from('trial_drafts').delete().eq('id',seed.id).eq('user_id',owner);
          toast(error ? "日记已保存，注册时的草稿副本仍保留。" : "记录已保存", error ? "info" : "success");
        } else toast("记录已保存", "success");
      }
      router.replace(`${base}/journal/${entry.id}`);
    } catch { setError("保存失败，文字还在这里，可以再试一次。"); lock.current = false; setBusy(""); }
  }

  function stamp() {
    paper.current?.insertText(format(new Date(), "yyyy-MM-dd HH:mm:ss"));
  }

  const draftNotice = <span className="draft-status" title="草稿保存在当前浏览器" role="status">{status === "stored" ? "已保存"
    : status === "unavailable" ? "本机暂存失败" : status === "conflict" ? "此标签页已单独暂存" : ""}</span>;

  return <main className="flex-1 flex flex-col p-6 pb-24 max-w-lg mx-auto w-full">
    <PageHeader title={guided ? "深入对话" : "航海日志"} />
    {draftLinks}
    {day !== null && (target !== null || day !== differenceInCalendarDays(new Date(), parseISO(birthdate)) + 1) &&
      <p className="text-xs text-slate-400 text-center -mt-2 mb-3">记录在第 {day} 天</p>}
    {!guided && <div className="writing-paper" data-moment={draft.moment}>
      <div className="paper-meta"><span>思考、等待、斋戒</span><span>{characterCount(content)} 字</span></div>
      <JournalField controlsRef={paper} aria-label="日记正文" value={content} readOnly={!ready}
        onChange={content => update({ content })} placeholder={prompt} />
      <div className="paper-tools">{draftNotice}<MomentButtons value={draft.moment} disabled={!ready} onChange={moment=>update({moment})} /><button type="button" disabled={!ready} onClick={stamp}>
        <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" aria-hidden="true"><circle cx="10" cy="10" r="7.5" /><path d="M10 5.5v5l3 1.5" /></svg>时间戳
      </button></div>
    </div>}
    {messages.map((m,i) => <div className="dialogue mt-3" data-role={m.role} key={i}>
      <p className="text-xs text-slate-400 mb-1">{m.role === "assistant" ? "深处的回声" : "你"}</p>
      <JournalText>{m.content}</JournalText>
    </div>)}
    {conversation && <Textarea grow glass className="mt-3 min-h-20" aria-label="对话回应" readOnly={!ready}
      value={reply} onChange={e=>update({ reply:e.target.value })} placeholder="继续写下你的回应…" />}
    {guided && draftNotice}
    <div className="flex gap-3 mt-3">
      <Button onClick={save} disabled={!ready || !text.trim()} className="flex-1">{busy === "save" ? "保存中…" : guided ? "保存对话" : "保存记录"}</Button>
      {apiKey && <Button variant="secondary" onClick={chat} disabled={!ready || (messages.length ? !reply.trim() : !guided && !content.trim())}>
        {busy === "chat" ? "思考中…" : messages.length ? "发送" : "智能对话"}
      </Button>}
    </div>
    {guided && !apiKey && <Link href={base+"/settings#ai"} className="guided-link mt-4">去设置密钥 →</Link>}
    {guided && <Link href={target ? `/journal/new?day=${target}` : "/journal/new"} className="guided-link mt-4">回到航海日志</Link>}
    <Link href={base+"/timeline"} className="text-center text-sm text-slate-500 hover:text-slate-700 mt-4 py-3">返回今天</Link>
    {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
  </main>;
}
