import table from './lunar-months.json';

const years: Record<number, { start: string; lengths: number[] }> = table;
const dayMs = 86_400_000;
export const firstLunarYear = Number(Object.keys(years)[0]);
export const lastLunarYear = Number(Object.keys(years).at(-1));
const monthNames = ['正','二','三','四','五','六','七','八','九','十','冬','腊'];
const digits = '一二三四五六七八九十';
const stems = '甲乙丙丁戊己庚辛壬癸';
const branches = '子丑寅卯辰巳午未申酉戌亥';

export function lunarYearLabel(year: number) {
  // 1984 was a 甲子 year. Use the lunar year so the cycle changes on 正月初一.
  const index = ((year - 1984) % 60 + 60) % 60;
  return stems[index % 10] + branches[index % 12] + '年';
}
export type LunarDate = { year: number; month: number; day: number };
export type BirthdayCalendar = 'solar' | 'lunar';
export type DateDisplay = BirthdayCalendar | 'both';
export function dateDisplay(value: unknown): DateDisplay {
  return value === 'lunar' || value === 'both' ? value : 'solar';
}
export const displayLabels = { solar: '只显示公历', lunar: '只显示农历', both: '同时显示公历和农历' } as const;

export function monthLabel(month: number) {
  return (month < 0 ? '闰' : '') + monthNames[Math.abs(month) - 1] + '月';
}
export function dayLabel(day: number) {
  if (day === 20) return '二十';
  if (day === 30) return '三十';
  return (day <= 10 ? '初' : day < 20 ? '十' : '廿') + digits[(day - 1) % 10];
}

const monthsByYear = new Map<number, { month: number; days: number; start: number }[]>();
export function lunarMonths(year: number) {
  const existing = monthsByYear.get(year);
  if (existing) return existing;
  const row = years[year];
  if (!row) return [];
  let start = Date.parse(row.start), regular = 0;
  const months = row.lengths.map(length => {
    const month = length < 0 ? -regular : ++regular;
    const days = Math.abs(length);
    const result = { month, days, start };
    start += days * dayMs;
    return result;
  });
  monthsByYear.set(year, months);
  return months;
}

export function asLunar(iso: string): LunarDate | null {
  const stamp = Date.parse(iso);
  if (!Number.isFinite(stamp)) return null;
  const solarYear = Number(iso.slice(0, 4));
  const year = years[solarYear] && iso >= years[solarYear].start ? solarYear : solarYear - 1;
  const month = lunarMonths(year).find(m => stamp >= m.start && stamp < m.start + m.days * dayMs);
  return month ? { year, month: month.month, day: (stamp - month.start) / dayMs + 1 } : null;
}
export function asSolar({ year, month, day }: LunarDate) {
  const record = lunarMonths(year).find(m => m.month === month);
  if (!record || !Number.isInteger(day) || day < 1 || day > record.days) return '';
  return new Date(record.start + (day - 1) * dayMs).toISOString().slice(0, 10);
}
export function lunarLabel(date: LunarDate, withYear = true) {
  return (withYear ? lunarYearLabel(date.year) : '') + monthLabel(date.month) + dayLabel(date.day);
}
