"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { getEntryWithMessages, appendChatTurn, updateEntrySummary, updateEntryContent, deleteEntry } from "@/actions/journal";
import { momentTags } from "@/lib/moments";
import { Button } from "@/components/ui/Button";
import { Skeleton, TextSkeleton } from "@/components/ui/Skeleton";
import { JournalDetailView } from "../JournalDetailView";

export default function JournalDetail() {
  const { id } = useParams<{ id: string }>();
  return <EntryDetail key={id} id={id} />;
}

function EntryDetail({ id }: { id: string }) {
  type Entry = NonNullable<Awaited<ReturnType<typeof getEntryWithMessages>>>;
  const [entry, setEntry] = useState<Entry | null>(null);
  const [loading, setLoading] = useState(true);

  const [loadFailure, setLoadFailure] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    getEntryWithMessages(id).then(data => {
      if (!active) return;
      setEntry(data);
    }).catch(() => { if (active) setLoadFailure(true); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id, attempt]);

  if (loading) {
    return (
      <main className="flex-1 flex flex-col p-6 pb-24 max-w-lg mx-auto w-full">
        <PageHeaderSkeleton />
        <Skeleton className="h-6 w-48 mb-6" />
        <Skeleton className="h-40 mb-4 rounded-2xl" />
        <TextSkeleton lines={5} />
      </main>
    );
  }

  if (loadFailure || !entry) return <main className="today-page">
    <h1 className="journal-title">{loadFailure ? "日记暂时无法读取" : "未找到这篇日记"}</h1>
    {loadFailure && <Button variant="secondary" onClick={() => { setLoading(true); setLoadFailure(false); setAttempt(n => n + 1); }}>重试</Button>}
    <Link href="/timeline" className="guided-link m-3">返回时间轴 →</Link>
  </main>;

  return <JournalDetailView entry={entry} birthdate={entry.birthdate} display={entry.display} messages={entry.messages}
    onContent={async (content, moment) => {
      await updateEntryContent(id, content, moment);
      setEntry(current => current && { ...current, content, tags: moment === undefined ? current.tags : momentTags(moment ?? undefined, current.tags) });
    }}
    onSummary={async summary => {
      await updateEntrySummary(id, summary);
      setEntry(current => current && { ...current, summary });
    }}
    onChatTurn={async (question, answer, sequence) => {
      await appendChatTurn(id, question, answer, sequence);
      setEntry(current => current && { ...current, messages: [...current.messages,
        { role: "user", content: question, sequence }, { role: "assistant", content: answer, sequence: sequence + 1 }] });
    }}
    onDelete={() => deleteEntry(id)} />;
}

function PageHeaderSkeleton() {
  return (
    <div className="flex items-center justify-between mb-6">
      <Skeleton className="h-4 w-16" />
      <Skeleton className="h-4 w-8" />
    </div>
  );
}
