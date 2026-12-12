import { dateOf } from "./journal-date";
import { journalDayOffset } from './birthdate';
import { differenceInCalendarDays, parseISO } from 'date-fns';
import type { ImportRow } from './journal-import';

type RecordObject = Record<string, unknown>;
function record(value: unknown): RecordObject {
  if (!value || Array.isArray(value) || typeof value !== 'object') throw Error('备份格式不正确。');
  return value as RecordObject;
}

async function restoredId(owner: string, entry: RecordObject, timestamp: string, index: number, portable = false) {
  const id = typeof entry.id === 'string' ? entry.id : '';
  if (!portable && /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(id)) return id.toLowerCase();
  const seed = JSON.stringify(portable ? ["trial", owner, id || [timestamp, entry.content, index]] : [owner, id || [timestamp, entry.content, index]]);
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(seed))).slice(0, 16);
  bytes[6] = (bytes[6] & 15) | 80;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
  return [hex.slice(0,8), hex.slice(8,12), hex.slice(12,16), hex.slice(16,20), hex.slice(20)].join('-');
}

export async function journalRows(file: RecordObject, owner: { id: string; email: string; birthdate: string }, localTrial = false) {
  record(file);
  const profile = file.profile ? record(file.profile) : {};
  if ((profile.id && profile.id !== owner.id) || (typeof profile.email === 'string' && profile.email.toLowerCase() !== owner.email.toLowerCase())) throw Error('这份备份属于另一个账号。');
  if (!Array.isArray(file.entries)) throw Error('请选择 Odyssey 日记备份或 iBetter「存在」导入文件。');
  const trial = file.format === "odyssey-trial-v1";
  const sourceBirth = profile.birthdate ?? owner.birthdate;
  if (typeof sourceBirth !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(sourceBirth) || !Number.isFinite(parseISO(sourceBirth).getTime())) throw Error('备份中的出生日期无效。');
  const offset = journalDayOffset(sourceBirth, owner.birthdate);
  return Promise.all(file.entries.map(async (value: unknown, i: number) => {
    const entry = record(value);
    if (trial && !localTrial && entry.sourceAccount && entry.sourceAccount !== owner.id) throw Error('备份中的账号日记属于其他账号。');
    if (entry.userId && entry.userId !== owner.id) throw Error('备份包含其他账号的日记。');
    const timestamp = entry.createdAt ?? entry.timestamp;
    if (typeof timestamp !== 'string' || !Number.isFinite(Date.parse(timestamp)) || typeof entry.content !== 'string'
      || (entry.tags != null && (!Array.isArray(entry.tags) || !entry.tags.every(t => typeof t === 'string')))) throw Error(`第 ${i + 1} 篇日记的数据不完整。`);
    if (trial && (typeof entry.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(entry.date) || !Number.isFinite(parseISO(entry.date).getTime()))) throw Error(`第 ${i+1} 篇试用日记缺少有效日期。`);
    if (!trial && entry.dayNumber != null && (!Number.isSafeInteger(entry.dayNumber)
        || !dateOf(sourceBirth,Number(entry.dayNumber)))) throw Error(`第 ${i+1} 篇日记的天数超出有效范围。`);
    return { id: await restoredId(owner.id, entry, timestamp, i, trial && !localTrial && entry.sourceAccount !== owner.id), user_id: owner.id, content: entry.content,
      created_at: timestamp, summary: typeof entry.summary === 'string' ? entry.summary : '', tags: (entry.tags ?? []) as string[],
      day_number: trial && typeof entry.date === 'string'
        ? differenceInCalendarDays(parseISO(entry.date), parseISO(owner.birthdate)) + 1
        : Number.isInteger(entry.dayNumber) ? Number(entry.dayNumber) + offset : differenceInCalendarDays(new Date(timestamp), parseISO(owner.birthdate)) + 1 } satisfies ImportRow;
  }));
}
