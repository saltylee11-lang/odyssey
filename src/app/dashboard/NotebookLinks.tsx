"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { addDays, format, parseISO } from "date-fns";
import { useLocalDay } from "@/hooks/useLocalDay";
import { useCelebrations } from "@/hooks/useCelebrations";
import { celebrationNotes } from "@/lib/celebrations";
import { journalDayOffset } from "@/lib/birthdate";
import { dayOf } from "@/lib/journal-date";
import { listDrafts, draftKey } from "@/lib/draft-index";
import { trialOwner } from "@/lib/trial-journal";
import { ArrowUpRight } from "@/components/ui/ArrowUpRight";
import { useRange } from "../timeline/useTimelineRecords";
import type { DateDisplay } from "@/lib/calendar/lunar";
import { displayDay } from "@/lib/calendar/display";

type Props = { profile: { id: string; birthdate: string; journalOrigin: string; firstDay: number; atlasDisplay: DateDisplay }; revision: string };

function useDraftIndex(owner: string, birth: string, offset: number) {
  const [drafts, setDrafts] = useState<ReturnType<typeof listDrafts>>([]);
  useEffect(() => {
    function read() {
      try { setDrafts(listDrafts(owner, birth, offset, localStorage, sessionStorage)); }
      catch { setDrafts([]); }
    }
    read();
    window.addEventListener("storage", read);
    window.addEventListener("pageshow", read);
    return () => {
      window.removeEventListener("storage", read);
      window.removeEventListener("pageshow", read);
    };
  }, [owner, birth, offset]);
  return drafts;
}

export function WriteLink({profile}: Pick<Props,"profile">) {
  const {id, birthdate, journalOrigin} = profile;
  const localDate = useLocalDay();
  const base = id === trialOwner ? "/trial" : "";
  const today = localDate ? dayOf(birthdate, parseISO(localDate)) : null;
  const todayKey = today === null ? null : draftKey(id,false) + ":" + (today + journalDayOffset(birthdate, journalOrigin));
  const [resume, setResume] = useState(false);
  useEffect(() => {
    function check() {
      try { setResume(!!todayKey && !!(sessionStorage.getItem(todayKey) || localStorage.getItem(todayKey))); }
      catch { setResume(false); }
    }
    check();
    window.addEventListener("storage", check);
    window.addEventListener("pageshow", check);
    return () => { window.removeEventListener("storage", check); window.removeEventListener("pageshow", check); };
  }, [todayKey]);
  return <div className="today-actions">
    <Link className="ink-button" href={base + "/journal/new" + (today === null ? "" : "?day=" + today)}>
      {resume ? "继续写今天" : "写日记"} <ArrowUpRight />
    </Link>
    <Link href={base + "/search#compass"} className="find-entry" prefetch={false}>
      <svg viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6"><circle cx="8.4" cy="8.4" r="5.8"/><path d="m13 13 5 5"/></svg>搜索日记
    </Link>
  </div>;
}

export function NotebookLinks({profile, revision}: Props) {
  const localDate = useLocalDay();
  const {id:owner, birthdate, journalOrigin, atlasDisplay:display} = profile;
  const offset = journalDayOffset(birthdate, journalOrigin);
  const base = owner === trialOwner ? "/trial" : "";
  const drafts = useDraftIndex(owner, birthdate, offset);
  const {events} = useCelebrations(owner);
  const occasions = localDate && events ? celebrationNotes(events, localDate, localDate).get(localDate) : undefined;
  return <>
    {occasions?.length ? <Link className="occasion-link" href={base+"/celebrations"}>
      <span>今日庆祝</span>{occasions.map(note => note.label).join("、")} <ArrowUpRight /></Link> : null}
    {drafts.length > 0 && <details className="draft-shelf">
      <summary>本机草稿 · {drafts.length} 份<span>查看草稿</span></summary>
      {drafts.map(({day, date, guided}) =>
        <Link key={day + String(guided)} href={base+"/journal/new?day="+day+(guided ? "&mode=guided" : "")}>
          <time dateTime={date}>{displayDay(parseISO(date),display)}</time>
          <span>{guided ? "继续对话" : "继续写"} <ArrowUpRight /></span>
        </Link>)}
    </details>}
    {localDate ? <Week profile={profile} revision={revision} localDate={localDate} /> : <div className="week-placeholder" />}
  </>;
}

function Week({profile, revision, localDate}: Props & {localDate:string}) {
  const {id:owner, birthdate:birthday, journalOrigin, firstDay, atlasDisplay:display} = profile;
  const today = parseISO(localDate);
  const day = dayOf(birthday, today);
  const base = owner === trialOwner ? "/trial" : "";
  const offset = journalDayOffset(birthday, journalOrigin);
  const markers = useRange({owner, birthday, display, revision, offset}, Math.max(day - 6, firstDay), day, true);
  return <section className="week" aria-label="最近七天">
    <h2>最近七天<small>{markers.failed ? <button onClick={markers.retry}>重试读取</button>
      : markers.data ? `写了 ${markers.data.days.size} 天` : "读取中…"}</small></h2>
    <div>{Array.from({length:7}, (_, i) => {
      const date = addDays(today, i - 6), n = day+i-6;
      const label = i === 6 ? "今天" : "周" + "日一二三四五六"[date.getDay()];
      const recorded = markers.data?.days.has(n);
      const content = <><span>{label}</span><b>{format(date,"dd")}</b></>;
      return n < firstDay ? <span className="before-birth" key={n}>{content}</span>
        : <Link href={base+"/timeline?day="+n} prefetch={false} key={n} data-written={recorded} aria-current={i === 6 ? "date" : undefined}
            aria-label={displayDay(date,display) + "，" + label + (recorded ? "，有记录" : "")}>{content}</Link>;
    })}</div>
  </section>;
}
