import { assertTrialWritable } from './trial-binding';
import { addDays, format, parseISO } from 'date-fns';
import { journalDayOffset, remainingBirthdateChanges, shanghaiDate } from './birthdate';
import { asLunar, dateDisplay, type BirthdayCalendar } from './calendar/lunar';

export const trialOwner = 'odyssey-local-trial';
const root = 'odyssey:trial:';
const prefix = root + 'entry:';
export type TrialMessage = { role: 'user' | 'assistant'; content: string };
export type TrialEntry = {
  id: string; content: string; tags: string[]; dayNumber: number; createdAt: string; summary: string;
  messages?: TrialMessage[]; sourceAccount?: string;
};
type TrialBirthday = { date: string; calendar: BirthdayCalendar; year: number | null; used: number; earliest: string };
export function notifyTrial() { window.dispatchEvent(new Event('odyssey-trial')); }
export function saveTrialSetting(key: 'name' | 'avatar' | 'last-export' | 'atlas-display', value: string | null) {
  assertTrialWritable();
  if (value === null) localStorage.removeItem(root + key);
  else localStorage.setItem(root + key, value);
  notifyTrial();
}
export function openTrial() {
  let start = localStorage.getItem(root + 'start');
  if (!start) {
    start = format(new Date(), 'yyyy-MM-dd');
    localStorage.setItem(root + 'start', start);
  }
  return start;
}
function readBirthday(): TrialBirthday | null {
  return JSON.parse(localStorage.getItem(root + 'birthday') ?? 'null');
}
export function trialProfile() {
  const journalOrigin = openTrial(), saved = readBirthday();
  const birthdate = saved?.date ?? journalOrigin;
  return {
    id: trialOwner, email: '', name: localStorage.getItem(root+'name') ?? '', avatar: localStorage.getItem(root+'avatar'),
    birthdate, hasBirthday: !!saved, birthdayCalendar: saved?.calendar ?? 'solar' as BirthdayCalendar,
    journalOrigin, firstDay: 1 - journalDayOffset(birthdate, saved?.earliest ?? journalOrigin),
    birthdateUsed: saved?.used ?? 0, birthdateYear: saved?.year ?? null,
    atlasDisplay: dateDisplay(localStorage.getItem(root+'atlas-display')), lastExport: localStorage.getItem(root+'last-export'),
  };
}
export async function saveTrialBirthday(date: string, previous: string, calendar: BirthdayCalendar, previousCalendar: BirthdayCalendar) {
  const save = () => {
    assertTrialWritable();
    const profile = trialProfile(), today = shanghaiDate(), year = Number(today.slice(0,4));
    if ((profile.hasBirthday ? profile.birthdate : '') !== previous || profile.birthdayCalendar !== previousCalendar)
      return { error: '出生日期已在其他页面更新，请重新打开后修改。', refresh: true };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0,10) !== date || date > today || date < '0001-01-01' || (calendar === 'lunar' && !asLunar(date)))
      return { error: '请选择有效的出生日期，最晚可选今天。' };
    const remaining = remainingBirthdateChanges(profile.birthdateYear, profile.birthdateUsed, today);
    const changed = profile.hasBirthday && date !== profile.birthdate;
    if (changed && !remaining) return { error: '今年的两次修改机会已用完。', refresh: true };
    const earliest = [readBirthday()?.earliest ?? profile.journalOrigin, date].sort()[0];
    const next: TrialBirthday = { date, calendar, year, earliest, used: 2 - remaining + Number(changed) };
    localStorage.setItem(root + 'birthday', JSON.stringify(next));
    notifyTrial();
    return { error: undefined, refresh: false };
  };
  return navigator.locks ? navigator.locks.request(root + 'birthday', save) : save();
}
export function trialEntries(birthdate = openTrial()): TrialEntry[] {
  const offset = journalDayOffset(birthdate, openTrial());
  const entries: TrialEntry[] = [];
  for (const key of Object.keys(localStorage)) {
    if (!key.startsWith(prefix)) continue;
    const raw = localStorage.getItem(key);
    if (!raw) continue;
    const entry: TrialEntry = JSON.parse(raw);
    entries.push({...entry, dayNumber: entry.dayNumber - offset});
  }
  return entries.sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
}
export function writeTrial(entry: TrialEntry, birthdate: string) {
  assertTrialWritable();
  const dayNumber = entry.dayNumber + journalDayOffset(birthdate, openTrial());
  localStorage.setItem(prefix+entry.id, JSON.stringify({...entry, dayNumber}));
  notifyTrial();
}
export async function updateTrialEntry(id: string, edit: (entry: TrialEntry) => TrialEntry) {
  const save = () => {
    assertTrialWritable();
    const value = localStorage.getItem(prefix + id);
    if (!value) throw Error('这篇日记已移除，请返回时间轴。');
    localStorage.setItem(prefix + id, JSON.stringify(edit(JSON.parse(value))));
    notifyTrial();
  };
  if (navigator.locks) await navigator.locks.request(prefix + id, save);
  else save();
}
export function newTrialEntry(content: string, tags: string[], dayNumber: number, birthday: string, summary: string, messages: TrialMessage[]) {
  const entry = { id: crypto.randomUUID(), content, tags, dayNumber, createdAt: new Date().toISOString(), summary, messages };
  writeTrial(entry, birthday);
  return entry;
}
export function trialBackup(entries: TrialEntry[], birthday: string) {
  return { format: 'odyssey-trial-v1', entries: entries.map(e=>({...e, date:format(addDays(parseISO(birthday),e.dayNumber-1),'yyyy-MM-dd')})) };
}
