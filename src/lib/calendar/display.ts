import { format } from 'date-fns';
import { asLunar, dayLabel, lunarLabel, lunarYearLabel, type DateDisplay } from './lunar';

function lunarParts(date: Date, iso: string) {
  const lunar = asLunar(iso);
  if (lunar) return { year: lunar.year, monthDay: lunarLabel(lunar, false) };

  // Outside the offline table, get the lunar year and month from the system calendar.
  const fmt = new Intl.DateTimeFormat('zh-CN-u-ca-chinese-nu-latn', { year: 'numeric', month: 'long', day: 'numeric' });
  const parts = Object.fromEntries(fmt.formatToParts(date).map(part => [part.type, part.value]));
  return { year: Number(parts.relatedYear), monthDay: parts.month + dayLabel(Number(parts.day)) };
}

export function calendarLabel(start: Date, end: Date, mode: DateDisplay, solar: string, short = false) {
  if (mode === 'solar') return solar;
  const first = format(start, 'yyyy-MM-dd'), last = format(end, 'yyyy-MM-dd');
  const a = lunarParts(start, first), b = first === last ? a : lunarParts(end, last);
  const crossesYear = a.year !== b.year;
  let label = (short ? '' : '农历') + (short && !crossesYear ? '' : lunarYearLabel(a.year)) + a.monthDay;
  if (first !== last) label += '至' + (crossesYear ? lunarYearLabel(b.year) : '') + b.monthDay;
  return mode === 'both' ? solar + '\n' + label : label;
}

/** Keep the weekday or time on the first line when showing both calendars. */
export function displayDay(date: Date, mode: DateDisplay, pattern = 'yyyy年M月d日', detail = '') {
  const label = calendarLabel(date, date, mode, format(date, pattern));
  if (!detail) return label;
  const [primary, secondary] = label.split('\n');
  return primary + ' ' + detail + (secondary ? '\n' + secondary : '');
}
