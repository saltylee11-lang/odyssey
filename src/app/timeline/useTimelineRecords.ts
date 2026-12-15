'use client';

import { useEffect, useRef, useState } from 'react';
import { addDays, differenceInCalendarDays, parseISO } from 'date-fns';

import { momentPriority } from '@/lib/moments';
import { trialEntries, trialOwner } from '@/lib/trial-journal';

import type { DateDisplay } from '@/lib/calendar/lunar';

type Entry = { tags: string[]; id: string; content: string; summary: string; created_at: string };
export type TimelineScope = { owner: string; display: DateDisplay; birthday: string; birthdayCalendar?: 'solar' | 'lunar'; offset?: number; firstDay?: number; revision: string; hasBirthday?: boolean };
const pageSize = 500;
const blockSize = 128;

async function readRange(scope: Pick<TimelineScope, "owner" | "birthday" | "offset">, first: number, last: number, markers: boolean) {
  if (last < first) return { days: new Set<number>(), entries: [] as Entry[] };
  if (scope.owner === trialOwner) {
    const rows = trialEntries(scope.birthday).filter(e => e.dayNumber >= first && e.dayNumber <= last);
    return { days: new Set(rows.map(e=>e.dayNumber)), entries: markers ? [] : rows.map(e=>({...e,created_at:e.createdAt})).sort(orderEntries) };
  }
  const { createClient } = await import('@/lib/auth/client');
  const db = createClient();
  const birth = parseISO(scope.birthday);
  const start = addDays(birth, first - 1).toISOString(), end = addDays(birth, last).toISOString();
  const offset = scope.offset ?? 0;
  const numbered = first === last ? `day_number.eq.${first + offset}` : `and(day_number.gte.${first + offset},day_number.lte.${last + offset})`;
  // Older records without a day number follow the same local calendar as the ruler.
  const filter = `${numbered},and(day_number.is.null,created_at.gte.${start},created_at.lt.${end})`;
  const days = new Set<number>();
  const entries: Entry[] = [];
  let cursor: string | undefined;
  for (;;) {
    const table = db.from('journal_entries');
    let query = (markers ? table.select('id,day_number,created_at') : table.select('id,content,summary,created_at,tags'))
      .eq('user_id', scope.owner).or(filter).order('id').limit(pageSize);
    if (cursor) query = query.gt('id', cursor);
    const { data: rows, error } = await query;
    if (error) throw error;
    for (const row of rows) {
      if ('day_number' in row) {
        days.add(row.day_number == null ? differenceInCalendarDays(new Date(row.created_at), birth) + 1 : row.day_number - offset);
      } else {
        entries.push(row);
      }
    }
    if (rows.length < pageSize) break;
    cursor = rows[rows.length - 1].id;
  }
  return { days, entries: entries.sort(orderEntries) };
}

function orderEntries(a: Entry, b: Entry) {
  return momentPriority(a.tags) - momentPriority(b.tags) || Date.parse(b.created_at) - Date.parse(a.created_at) || a.id.localeCompare(b.id);
}
type Result = Awaited<ReturnType<typeof readRange>>;
type Cached = { data?: Result; pending?: Promise<Result>; expires: number };
// In-tab only. The server issues a new revision after a route refresh or journal edit.
const records = new Map<string, Cached>();
export function useRange(scope: TimelineScope, first: number, last: number, markers: boolean) {
  const { owner, birthday, offset, revision } = scope;
  const key = [owner, birthday, offset, revision, first, last, markers].join(':');
  const [errorKey, setErrorKey] = useState('');
  const [attempt, retry] = useState(0);
  const [, redraw] = useState(0);
  const visible = records.get(key)?.data;
  const initialKey = useRef(key);
  useEffect(() => {
    let active = true;
    function load() {
      let slot = records.get(key);
      if (slot?.data && slot.expires > Date.now()) {
        if (slot.data !== visible) redraw(n => n + 1);
        return;
      }
      if (!slot) {
        slot = { expires: 0 };
        records.set(key, slot);
        if (records.size > 64) records.delete(records.keys().next().value!);
      }
      const target = slot;
      target.pending ??= readRange({ owner, birthday, offset }, first, last, markers)
        .then(data => { target.data = data; target.expires = Date.now() + 60_000; return data; })
        .finally(() => { target.pending = undefined; });
      target.pending.then(() => { if (active) { setErrorKey(''); redraw(n => n + 1); } })
        .catch(() => { if (active) setErrorKey(key); });
    }
    // Open the initial date immediately. Debounce only uncached dates during a fling.
    const timer = setTimeout(load, !markers && !visible && initialKey.current !== key ? 60 : 0);
    return () => { active = false; clearTimeout(timer); };
  }, [key, owner, birthday, offset, revision, first, last, markers, attempt, visible]);
  return { data: visible, failed: errorKey === key, retry: () => { setErrorKey(''); retry(n => n + 1); } };
}

export function useTimelineRecords(scope: TimelineScope, day: number) {
  const block = Math.floor((day - 1) / blockSize) * blockSize + 1;
  const markers = useRange(scope, Math.max(scope.firstDay ?? 1, block - blockSize / 2), block + blockSize * 1.5 - 1, true);
  const selected = useRange(scope, day, day, false);
  return { markers, selected };
}
