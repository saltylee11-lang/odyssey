import { addYears, format, parseISO } from 'date-fns';
import { asLunar, asSolar, lunarMonths, type BirthdayCalendar } from './calendar/lunar';
import type { CalendarNote } from './calendar/annotations';

export type Celebration = {
  id: string; revision: string; title: string; start_date: string;
  calendar: BirthdayCalendar; yearly: boolean; hundreds: boolean;
};
export type Occasion = { date: string; label: string };
const dayMs = 86_400_000;

// Work with calendar dates, including across daylight-saving changes.
export function daysBetween(from: string, to: string) {
  return (Date.parse(to) - Date.parse(from)) / dayMs;
}
function plusDays(iso: string, days: number) {
  return new Date(Date.parse(iso) + days * dayMs).toISOString().slice(0, 10);
}
export function validCelebration(event: Celebration) {
  const iso = event.start_date;
  return !!event.title.trim() && event.title.trim().length <= 80 && /^\d{4}-\d\d-\d\d$/.test(iso)
    && iso >= '0001-01-01' && Number.isFinite(Date.parse(iso)) && plusDays(iso, 0) === iso
    && (event.calendar === 'solar' || (event.calendar === 'lunar' && !!asLunar(iso)));
}

function anniversary(event: Celebration, year: number): Occasion | null {
  const origin = event.start_date;
  let number: number, date: string;
  if (event.calendar === 'lunar') {
    const lunar = asLunar(origin);
    if (!lunar) return null;
    number = year - lunar.year;
    const months = lunarMonths(year);
    const target = months.find(m => m.month === lunar.month) ?? months.find(m => m.month === Math.abs(lunar.month));
    if (!target) return null;
    date = asSolar({ year, month: target.month, day: Math.min(lunar.day, target.days) });
  } else {
    number = year - Number(origin.slice(0, 4));
    date = format(addYears(parseISO(origin), number), 'yyyy-MM-dd');
  }
  return number > 0 ? { date, label: number + ' 周年' } : null;
}

export function upcoming(event: Celebration, today: string): Occasion | null {
  if (event.start_date >= today) return { date: event.start_date, label: '纪念日' };
  const candidates: Occasion[] = [];
  if (event.yearly) {
    const year = event.calendar === 'solar' ? Number(today.slice(0, 4)) : asLunar(today)?.year;
    if (year !== undefined) {
      const thisYear = anniversary(event, year);
      const next = thisYear && thisYear.date >= today ? thisYear : anniversary(event, year + 1);
      if (next) candidates.push(next);
    }
  }
  if (event.hundreds) {
    const count = Math.ceil((daysBetween(event.start_date, today) + 1) / 100) * 100;
    candidates.push({ date: plusDays(event.start_date, count - 1), label: '第 ' + count + ' 天' });
  }
  return candidates.sort((a, b) => a.date.localeCompare(b.date))[0] ?? null;
}

// Compute only the occasions inside the visible ruler, without expanding years of daily events.
export function celebrationNotes(events: Celebration[], first: string, last: string) {
  const notes = new Map<string, CalendarNote[]>();
  for (const event of events) {
    if (event.start_date > last) continue;
    function mark(date: string, suffix: string) {
      if (date < first || date > last) return;
      const items = notes.get(date) ?? [];
      items.push({ id: event.id + suffix, kind: 'celebration', label: event.title + (suffix ? ' · ' + suffix : '') });
      notes.set(date, items);
    }
    mark(event.start_date, '');
    if (event.yearly) {
      // A lunar year can start in the previous Gregorian year relative to the selected date.
      for (let y = Number(first.slice(0, 4)) - 1; y <= Number(last.slice(0, 4)); y++) {
        const anniversaryDay = anniversary(event, y);
        if (anniversaryDay) mark(anniversaryDay.date, anniversaryDay.label);
      }
    }
    if (event.hundreds) {
      const begin = Math.max(100, Math.ceil((daysBetween(event.start_date, first) + 1) / 100) * 100);
      const end = daysBetween(event.start_date, last) + 1;
      for (let count = begin; count <= end; count += 100) mark(plusDays(event.start_date, count - 1), '第 ' + count + ' 天');
    }
  }
  return notes;
}
