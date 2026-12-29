"use client";

import Link from "next/link";
import { useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { addDays, format, isSameDay, parseISO } from "date-fns";
import type { DateDisplay } from "@/lib/calendar/lunar";
import { journalDayLabel } from "@/lib/journal-date";
import { displayDay } from "@/lib/calendar/display";
import { readJournalKey, subscribeKey } from "@/lib/journal-key";
import { chatWithAI } from "@/lib/ai";
import { CopyEntryButton } from "@/components/ui/CopyEntryButton";
import { GlassCard } from "@/components/ui/GlassCard";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { JournalText } from "@/components/JournalText";
import dynamic from "next/dynamic";
import { Textarea } from "@/components/ui/Textarea";
import { useToast } from "@/components/ui/Toast";
import { momentOf, type Moment } from "@/lib/moments";
import { MomentButtons, MomentLabel } from "@/components/MomentButtons";

const JournalField = dynamic(() => import("@/components/ui/JournalField").then(m => m.JournalField));

const reflectionPrompt = "给这篇日记留一句话…";

type Entry = { userId?: string; tags: string[]; content: string; summary: string; dayNumber: number; createdAt: string };
type Message = { sequence: number; role: string; content: string };

export function JournalDetailView({ entry, messages, birthdate, display, trial = false,
  onSummary, onContent, onChatTurn, onDelete }: {
  entry: Entry; messages: Message[]; birthdate: string; display: DateDisplay; trial?: boolean;
  onSummary: (summary: string) => void | Promise<void>;
  onContent: (content: string, moment?: Moment | null) => void | Promise<void>;
  onChatTurn: (question: string, answer: string, sequence: number) => void | Promise<void>;
  onDelete?: () => Promise<void>;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const base = trial ? "/trial" : "";
  const created = new Date(entry.createdAt);
  const journalDate = addDays(parseISO(birthdate), entry.dayNumber - 1);
  const sameDay = isSameDay(created, journalDate);
  const [chatInput, setChatInput] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const [expanded, setExpanded] = useState(false);

  const apiKey = useSyncExternalStore(subscribeKey, () => readJournalKey(trial, entry.userId), () => "");
  const [editingSummary, setEditingSummary] = useState(false);
  const [editedSummary, setEditedSummary] = useState("");
  const [resummarizing, setResummarizing] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [savingSummary, setSavingSummary] = useState(false);
  const [editMoment,setEditMoment] = useState<Moment | undefined>();
  const [bodyDraft, setBodyDraft] = useState<string | null>(null);
  const [savingBody, setSavingBody] = useState(false);
  const writing = savingBody || chatLoading || resummarizing || deleting || savingSummary;
  const writeLock = useRef(false);

  async function handleContinueChat() {
    if (!chatInput.trim() || !apiKey || editingSummary || writeLock.current) return;
    writeLock.current = true;
    setChatLoading(true);
    try {
      const contextMessages = messages.map((m) => `${m.role === "assistant" ? "回声" : "你"}: ${m.content}`).join("\n\n");
      const prompt = `我的日记：${entry.content}\n\n以下是之前的对话：\n\n${contextMessages}\n\n用户的新回应：${chatInput}`;
      const { reply, summary } = await chatWithAI(prompt, apiKey);

      const nextSeq = (messages.at(-1)?.sequence ?? 0) + 1;
      await onChatTurn(chatInput, reply, nextSeq);
      setChatInput("");
      if (summary) {
        try {
          await onSummary(summary);
        } catch {
          toast("对话已保存，思考未能更新。", "error");
          return;
        }
      }
      toast("对话已更新", "success");
    } catch (e) {
      toast(e instanceof Error ? e.message : "连接失败", "error");
    } finally {
      writeLock.current = false;
      setChatLoading(false);
    }
  }

  async function saveBody() {
    if (!bodyDraft?.trim() || writeLock.current) return;
    writeLock.current = true;
    setSavingBody(true);
    try {
      await onContent(bodyDraft, editMoment === momentOf(entry.tags) ? undefined : editMoment ?? null);
      setBodyDraft(null);
      toast("正文已保存", "success");
    } catch {
      toast("保存失败，修改的文字还在这里。", "error");
    } finally {
      writeLock.current = false;
      setSavingBody(false);
    }
  }

  async function handleSaveSummary() {
    if (writeLock.current) return;
    writeLock.current = true;
    setSavingSummary(true);
    try {
      await onSummary(editedSummary.trim());
      setEditingSummary(false);
      toast("思考已保存", "success");
    } catch {
      toast("保存失败", "error");
    } finally {
      writeLock.current = false;
      setSavingSummary(false);
    }
  }

  async function handleResummarize() {
    if (!apiKey || writeLock.current) return;
    writeLock.current = true;
    setResummarizing(true);
    try {
      const res = await fetch("/api/resummarize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: entry.content, apiKey }),
      });
      const data = await res.json();
      if (data.summary) {
        await onSummary(data.summary);
        toast("思考已更新", "success");
      } else {
        toast(data.error || "生成失败", "error");
      }
    } catch {
      toast("网络错误", "error");
    } finally {
      writeLock.current = false;
      setResummarizing(false);
    }
  }

  async function handleDelete() {
    if (!onDelete || writeLock.current) return;
    writeLock.current = true;
    setDeleting(true);
    try {
      await onDelete();
      router.replace(`${base}/timeline?day=${entry.dayNumber}`);
      toast("已删除", "success");
    } catch {
      toast("删除失败", "error");
      writeLock.current = false;
      setDeleting(false);
      setDeleteConfirm(false);
    }
  }

  return (
    <main className="entry-detail flex-1 flex flex-col p-6 pb-24 max-w-lg mx-auto w-full">

      <header className="section-heading detail-heading"><h1>{journalDayLabel(entry.dayNumber)}</h1><Link href={`${base}/timeline?day=${entry.dayNumber}`}>查看当天 →</Link></header>
      <div className="text-sm text-slate-500 mb-6 whitespace-pre-line">
        <time dateTime={format(journalDate, "yyyy-MM-dd")}>{displayDay(journalDate, display, undefined, sameDay ? format(created, "HH:mm") : "")}</time>
        {!sameDay && <p>写于 {displayDay(created, display, undefined, format(created, "HH:mm"))}</p>}
      </div>

      <GlassCard className="p-4 mb-4" data-moment={bodyDraft===null ? momentOf(entry.tags) : editMoment}>
        {bodyDraft===null && <MomentLabel value={momentOf(entry.tags)}/>}
        {bodyDraft === null ? <JournalText>{entry.content}</JournalText> :
          <div className="body-edit">
            <JournalField autoFocus aria-label="修改日记正文" value={bodyDraft}
              readOnly={savingBody} onChange={setBodyDraft} />
            <MomentButtons value={editMoment} disabled={writing} onChange={setEditMoment}/>
            <div className="entry-tools"><Button disabled={writing || !bodyDraft.trim()} onClick={saveBody}>
              {savingBody ? "保存中…" : "保存修改"}</Button>
              <button disabled={writing} onClick={() => {
                if ((bodyDraft === entry.content && momentOf(entry.tags) === editMoment) || window.confirm("放弃本次对正文和时刻的修改？")) setBodyDraft(null);
              }}>取消修改</button></div>
          </div>}
        {bodyDraft === null && <div className="entry-tools">
          <button disabled={writing || editingSummary} onClick={() => {setEditMoment(momentOf(entry.tags));setBodyDraft(entry.content);}}>修改正文</button>
          <button disabled={writing || editingSummary} aria-expanded={expanded} aria-controls="entry-chat"
            onClick={() => setExpanded(!expanded)}>智能对话</button>
          <Link href={`${base}/journal/new?day=${entry.dayNumber}`}>再写一条</Link>
          <CopyEntryButton content={entry.content} />
        </div>}
      </GlassCard>

      {/* AI conversation */}
      {messages.length > 0 && (
        <>
          {messages.map((msg) => (
            <div
              key={msg.sequence}
              data-role={msg.role} className="dialogue mb-4"
            >
              <p className={`text-xs mb-2 ${msg.role === "assistant" ? "text-indigo-400" : "text-slate-500"}`}>
                {msg.role === "assistant" ? "深处的回声" : "你"}
              </p>
              <JournalText className="text-sm whitespace-pre-wrap leading-relaxed">{msg.content}</JournalText>
            </div>
          ))}
        </>
      )}

      {expanded && !apiKey && <div id="entry-chat" className="dialogue mb-4"><p>连接 DeepSeek 后，可以围绕这条记录继续聊。</p><Link href={base+"/settings#ai"} className="guided-link">去设置密钥 →</Link></div>}
      {expanded && apiKey && (
        <div id="entry-chat" className="mb-6 space-y-3">
          <p className="ai-note">发送后，这篇日记和已有对话会交给 DeepSeek 处理。</p>
          <Textarea grow
            glass
            readOnly={writing}
            value={chatInput}
            onChange={(e) => setChatInput(e.target.value)}
            aria-label="继续对话" placeholder="继续对话…"
            className="w-full min-h-[80px]"
          />
          <div className="flex gap-2">
            <Button onClick={handleContinueChat} disabled={writing || editingSummary || bodyDraft !== null || !chatInput.trim()} className="flex-1">
              {chatLoading ? "..." : "发送"}
            </Button>
            <Button variant="secondary" onClick={() => setExpanded(false)}>收起</Button>
          </div>
        </div>
      )}

      {/* Summary */}
      <GlassCard className="p-4 mb-6">
        <p className="text-xs text-slate-400 mb-1">思考</p>
        {editingSummary ? (
          <div className="flex flex-col gap-2">
            <Input
              disabled={writing} value={editedSummary}
              onChange={(e) => setEditedSummary(e.target.value)}
              aria-label="编辑思考" placeholder={reflectionPrompt}
              className="w-full text-sm"
              autoFocus
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.nativeEvent.isComposing) handleSaveSummary();
                if (e.key === "Escape") setEditingSummary(false);
              }}
            />
            <div className="flex gap-2">
              <Button disabled={writing} onClick={handleSaveSummary} className="flex-1 py-1.5 text-sm">
                保存
              </Button>
              <Button
                variant="secondary" disabled={writing}
                onClick={() => setEditingSummary(false)}
                className="flex-1 py-1.5 text-sm"
              >
                取消
              </Button>
            </div>
          </div>
        ) : entry.summary ? (
          <div>
            <button
              disabled={writing || bodyDraft !== null}
              onClick={() => { setEditedSummary(entry.summary); setEditingSummary(true); }}
              className="text-sm font-medium text-left hover:text-indigo-500 transition-colors cursor-pointer"
            >
              {entry.summary}
            </button>
            <div className="flex gap-3 mt-1.5">
              {apiKey && (
                <button
                  onClick={handleResummarize}
                  disabled={writing || bodyDraft !== null}
                  className="text-xs text-indigo-400 hover:text-indigo-600 transition-colors cursor-pointer"
                >
                  {resummarizing ? "生成中..." : "重写思考"}
                </button>
              )}
              <button
                disabled={writing || bodyDraft !== null}
                onClick={() => { setEditedSummary(""); setEditingSummary(true); }}
                className="text-xs text-slate-300 hover:text-slate-500 transition-colors cursor-pointer"
              >
                清空
              </button>
            </div>
          </div>
        ) : (
          <div>
            <button
              disabled={writing || bodyDraft !== null}
              onClick={() => { setEditedSummary(""); setEditingSummary(true); }}
              className="text-sm text-left text-slate-500 hover:text-indigo-500 transition-colors cursor-pointer"
            >
              <strong>{reflectionPrompt}</strong>
            </button>
            {apiKey && (
              <button
                onClick={handleResummarize}
                disabled={writing || bodyDraft !== null}
                className="ml-3 text-xs text-indigo-400 hover:text-indigo-600 transition-colors cursor-pointer"
              >
                {resummarizing ? "生成中..." : "AI 生成"}
              </button>
            )}
          </div>
        )}
      </GlassCard>

      {onDelete && <div className="text-center space-y-4">
        <div>
          {!deleteConfirm ? (
            <button
              disabled={writing || editingSummary || bodyDraft !== null} onClick={() => setDeleteConfirm(true)}
              className="text-xs text-slate-300 hover:text-red-400 transition-colors cursor-pointer"
            >
              删除这条记录
            </button>
          ) : (
            <div className="flex items-center justify-center gap-2">
              <button
                onClick={handleDelete}
                disabled={writing || editingSummary || bodyDraft !== null}
                className="text-xs bg-red-500 text-white px-4 py-1.5 rounded-full hover:bg-red-600 transition-colors cursor-pointer"
              >
                {deleting ? "删除中..." : "确认删除"}
              </button>
              <button
                onClick={() => setDeleteConfirm(false)}
                className="text-xs text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                取消
              </button>
            </div>
          )}
        </div>
      </div>}
    </main>
  );
}
