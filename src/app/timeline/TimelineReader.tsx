"use client";

import { useLayoutEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { addDays, differenceInCalendarDays, format, parseISO } from "date-fns";
import { dateOf, dayOf } from "@/lib/journal-date";
import { displayDay } from "@/lib/calendar/display";
import { zhCN } from "date-fns/locale";
import { useLocalDay } from "@/hooks/useLocalDay";
import { useTimelineRecords, type TimelineScope } from "./useTimelineRecords";
import { CopyEntryButton } from "@/components/ui/CopyEntryButton";
import { JournalText } from "@/components/JournalText";
import { CalendarNotes } from "@/components/CalendarNotes";
import { useCelebrations } from "@/hooks/useCelebrations";
import { celebrationNotes, daysBetween, type Celebration } from "@/lib/celebrations";
import { notesForDate } from "@/lib/calendar/annotations";
import { Skeleton } from "@/components/ui/Skeleton";
import styles from "./timeline.module.css";

import { momentOf } from "@/lib/moments";
import { MomentLabel } from "@/components/MomentButtons";
import { trialOwner } from "@/lib/trial-journal";

const DAY_SPACING = 12;
const BUFFER_DAYS = 64;

const noCelebrations: Celebration[] = [];

export function TimelineReader({ scope }: { scope: TimelineScope }) {
  const localDay = useLocalDay();
  const params = useSearchParams();
  const { events = noCelebrations, error, retry } = useCelebrations(scope.owner);
  if (!localDay) return <Skeleton className="w-full h-20 mt-8" />;
  const birthdate = parseISO(scope.birthday);
  const today = differenceInCalendarDays(parseISO(localDay), birthdate) + 1;
  // An anniversary can start before the notebook, or lie beyond its usual ruler.
  const firstDay = events.reduce((min, e) => Math.min(min, daysBetween(scope.birthday, e.start_date) + 1), scope.firstDay ?? 1);
  const lastDay = events.reduce((max, e) => Math.max(max, daysBetween(scope.birthday, e.start_date) + 1), Math.max(30_000, today + 10_000));
  const target = params.get("day") ? Number(params.get("day")) : NaN;
  const initialDay = Number.isInteger(target) && target >= firstDay && target <= lastDay ? target : today;
  return <><Timeline key={scope.owner + ':' + initialDay} scope={scope} birthdate={birthdate} events={events}
    today={today} firstDay={firstDay} lastDay={lastDay} initialDay={initialDay} />
    {error && <p className={styles.empty}>庆祝日标记未能读取。<button onClick={retry}>重试</button></p>}</>;
}

function dayAtOffset(offset: number, firstDay: number, lastDay: number) {
  return Math.min(lastDay, Math.max(firstDay, Math.round(offset / DAY_SPACING) + firstDay));
}

function milestone(day: number) {
  if (day <= 0) return;
  if (day % 1000 === 0) return "thousand";
  if (day % 100 === 0) return "hundred";
}

function Timeline({ scope, birthdate, events, today, firstDay, lastDay, initialDay }: {
  scope: TimelineScope; birthdate: Date; events: Celebration[]; today: number; firstDay: number; lastDay: number; initialDay: number;
}) {
  const [day, setDay] = useState(initialDay);
  const [byDate, setByDate] = useState(true);
  const ruler = useRef<HTMLDivElement>(null);
  const position = useRef(initialDay);
  const date = addDays(birthdate, day - 1);
  const trial = scope.owner === trialOwner;
  const base = trial ? "/trial" : "";
  const birth = trial && !scope.hasBirthday ? undefined : birthdate;
  const block = Math.floor(day / BUFFER_DAYS) * BUFFER_DAYS;
  const personal = useMemo(() => {
    const origin = parseISO(scope.birthday);
    const start = format(addDays(origin, block - BUFFER_DAYS - 1), 'yyyy-MM-dd');
    const end = format(addDays(origin, block + BUFFER_DAYS * 2 - 1), 'yyyy-MM-dd');
    return celebrationNotes(events, start, end);
  }, [events, scope.birthday, block]);
  function notesAt(date: Date) {
    const publicNotes = notesForDate(date, birth, scope.birthdayCalendar);
    const ownNotes = personal.size && personal.get(format(date, 'yyyy-MM-dd'));
    return ownNotes ? [...ownNotes, ...publicNotes] : publicNotes;
  }
  const notes = notesAt(date);
  const dateLabel = displayDay(date, scope.display, undefined, format(date, "EEEE", { locale: zhCN }));
  const daysFromToday = day - today;
  const relativeDate = daysFromToday === 0 ? "今天"
    : `${Math.abs(daysFromToday)} 天${daysFromToday < 0 ? "前" : "后"}`;
  const distance = (lastDay - firstDay) * DAY_SPACING;
  const firstVisible = Math.max(firstDay, day - BUFFER_DAYS);
  const lastVisible = Math.min(lastDay, day + BUFFER_DAYS);
  const { selected, markers } = useTimelineRecords(scope, day);
  const selectedEntries = selected.data?.entries;

  function jump(target: number) {
    if (!Number.isInteger(target) || target < firstDay || target > lastDay || !dateOf(scope.birthday, target)) return;
    ruler.current?.scrollTo({ left: (target - firstDay) * DAY_SPACING, behavior: "instant" });
    position.current = target;
    setDay(target);
  }

  useLayoutEffect(() => {
    const scroller = ruler.current!;
    const anchor = Math.min(lastDay, Math.max(firstDay, position.current));
    scroller.scrollLeft = (anchor - firstDay) * DAY_SPACING;
    let timer: ReturnType<typeof setTimeout>;
    let touching = false;
    const nativeScrollEnd = Reflect.has(scroller, "onscrollend");

    function snap() {
      if (touching) return;
      const nearest = dayAtOffset(scroller.scrollLeft, firstDay, lastDay);
      const left = (nearest - firstDay) * DAY_SPACING;
      if (Math.abs(scroller.scrollLeft - left) > 0.01) scroller.scrollLeft = left;
      position.current = nearest;
      setDay(nearest);
    }
    function onScroll() {
      position.current = dayAtOffset(scroller.scrollLeft, firstDay, lastDay);
      setDay(position.current);
      if (!nativeScrollEnd) {
        clearTimeout(timer);
        timer = setTimeout(snap, 150);
      }
    }
    function startTouch() { touching = true; clearTimeout(timer); }
    function endTouch() { touching = false; clearTimeout(timer); timer = setTimeout(snap, 180); }
    scroller.addEventListener("scroll", onScroll, { passive: true });
    scroller.addEventListener("scrollend", snap);
    if (!nativeScrollEnd) {
      scroller.addEventListener("touchstart", startTouch, { passive: true });
      scroller.addEventListener("touchend", endTouch);
      scroller.addEventListener("touchcancel", endTouch);
    }
    return () => {
      clearTimeout(timer);
      scroller.removeEventListener("scroll", onScroll);
      scroller.removeEventListener("scrollend", snap);
      scroller.removeEventListener("touchstart", startTouch);
      scroller.removeEventListener("touchend", endTouch);
      scroller.removeEventListener("touchcancel", endTouch);
    };
  }, [firstDay, lastDay]);

  return (
    <>
      <div className={styles.selection}>
        <div className={styles.step}>
          <button type="button" disabled={day <= firstDay} aria-label="前一天" onClick={() => jump(day-1)}>‹</button>
          <p className={styles.day} data-milestone={milestone(day)}>{day < 1
          ? <><small>{trial && !scope.hasBirthday ? "日记起点前" : "出生前"}</small> {1 - day} <small>天</small></> : <><small>第</small> {day.toLocaleString("zh-CN")} <small>天</small></>}</p>
          <button type="button" disabled={day >= lastDay} aria-label="后一天" onClick={() => jump(day+1)}>›</button>
        </div>
        <p className={styles.date}>{dateLabel}</p>
        <div className={styles.notes}>
          <p className={styles.relativeDate}>{relativeDate}</p>
          <CalendarNotes notes={notes} />
        </div>
        <div className={styles.tools}>
          <button type="button" onClick={() => setByDate(!byDate)}>{byDate ? "按天数跳转" : "按日期跳转"}</button>
          {byDate ? <input className={styles.pick} type="date" aria-label="选择公历日期" value={dateOf(scope.birthday,day)}
            min={dateOf(scope.birthday,firstDay)} max={dateOf(scope.birthday,lastDay) || "9999-12-31"}
            onChange={e => {
              if (e.target.validity.valid && e.target.value) jump(dayOf(scope.birthday, parseISO(e.target.value)));
            }} /> :
          <form className={styles.jump} onSubmit={event => {
          event.preventDefault();
          const input = event.currentTarget.elements.namedItem("jumpDay") as HTMLInputElement;
          jump(input.valueAsNumber);
          input.value = "";
        }}>
          <label htmlFor="jumpDay">跳转到第</label>
          <input id="jumpDay" name="jumpDay" type="number" inputMode="numeric" min={firstDay} max={lastDay}
            required placeholder={String(day)} />
          <span>天</span>
          <button type="submit">前往</button>
        </form>}
          <button type="button" disabled={day===today} onClick={() => jump(today)}>回到今天</button>
        </div>
      </div>

      <div className={styles.ruler}>
        <div className={styles.indicator} aria-hidden="true" />
        <div ref={ruler} className={styles.scroller} role="slider" tabIndex={0}
          aria-label="按天浏览日记" aria-valuemin={firstDay} aria-valuemax={lastDay} aria-valuenow={day} aria-valuetext={[dateLabel, relativeDate, ...notes.map(note => note.label)].join("，")}
          onKeyDown={event => {
            const targets: Record<string, number> = {
              ArrowLeft: day - 1, ArrowRight: day + 1, ArrowDown: day - 1, ArrowUp: day + 1,
              Home: firstDay, End: lastDay, PageDown: day - 10, PageUp: day + 10,
            };
            if (event.key in targets) {
              event.preventDefault();
              jump(Math.min(lastDay, Math.max(firstDay, targets[event.key])));
            }
          }}
          onClick={event => {
            const rect = event.currentTarget.getBoundingClientRect();
            jump(dayAtOffset(event.currentTarget.scrollLeft + event.clientX - rect.left - rect.width / 2, firstDay, lastDay));
          }}>
          <div className={styles.track} style={{ width: `calc(100% + ${distance}px)` }}>
            <div className={styles.scale} style={{ width: distance }}>
              {Array.from({ length: lastVisible - firstVisible + 1 }, (_, index) => {
                const tick = firstVisible + index;
                const tickNotes = tick === day ? notes : notesAt(addDays(birthdate, tick - 1));
                return <div key={tick} data-milestone={milestone(tick)} data-calendar={tickNotes[0]?.kind}
                  title={tickNotes.length ? tickNotes.map(note => note.label).join(" · ") : undefined} data-day={tick} className={styles.tick} aria-hidden="true"
                  data-entry={markers.data?.days.has(tick) || (tick === day && !!selectedEntries?.length)} data-selected={day === tick} data-today={today === tick}
                  style={{ left: (tick - firstDay) * DAY_SPACING }}>
                  <i />
                  {tick % 10 === 0 && <span>{tick}</span>}
                </div>;
              })}
            </div>
          </div>
        </div>
      </div>

      {markers.failed && <div className={styles.empty}><button onClick={markers.retry}>重新读取日期标记</button></div>}
      <section className={styles.entries} aria-label="当天的日记">
        {selectedEntries && selectedEntries.length > 0 && <div className={styles.entriesHead}>
          <span>当天共 {selectedEntries.length} 篇</span>
          {day <= today && day >= (scope.firstDay ?? 1) && <Link href={base+"/journal/new?day="+day}>＋ 再写一条</Link>}
        </div>}
        {selected.failed ? <div className={styles.empty}><p>这一天的日记暂时无法读取</p><button onClick={selected.retry}>重试</button></div>
          : !selectedEntries ? <p className={styles.empty} role="status">正在读取当天的日记…</p>
          : selectedEntries.length ? selectedEntries.map(entry => (
          <article key={entry.id} className={styles.card} data-moment={momentOf(entry.tags)}>
            <Link href={`${base}/journal/${entry.id}`}>
              <MomentLabel value={momentOf(entry.tags)} />
              {entry.summary && entry.content && entry.summary !== entry.content && <p className={styles.summary}>{entry.summary}</p>}
              <JournalText className={styles.body}>{entry.content || entry.summary}</JournalText>
              <time dateTime={entry.created_at}>{format(new Date(entry.created_at), "yyyy-MM-dd") === format(date, "yyyy-MM-dd") ? format(new Date(entry.created_at), "HH:mm") : "写于 " + displayDay(new Date(entry.created_at), scope.display, "yyyy年M月d日", format(new Date(entry.created_at), "HH:mm"))}</time>
            </Link>
            <CopyEntryButton content={entry.content} />
          </article>
        )) : (
          <div className={styles.empty}>
            <p>{day > today ? "未来的日子，还没有到来" : "这一天还没有记录"}</p>
            {day <= today && day >= (scope.firstDay ?? 1) && <Link href={`${base}/journal/new?day=${day}`}>添加记录</Link>}
          </div>
        )}
      </section>
    </>
  );
}
