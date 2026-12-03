import { format } from 'date-fns';
import { asLunar, lunarMonths, type BirthdayCalendar } from './lunar';

// In a year without the matching leap month, use the regular month. A short month ends on day 29.
export function birthdayGreeting(date: Date, birth: Date, calendar: BirthdayCalendar = 'solar'): string | undefined {
  if (calendar === 'lunar') {
    if (date < birth) return;
    const birthday = asLunar(format(birth, 'yyyy-MM-dd')), current = asLunar(format(date, 'yyyy-MM-dd'));
    if (!birthday || !current) return;
    const months = lunarMonths(current.year);
    const target = months.find(m => m.month === birthday.month) ?? months.find(m => m.month === Math.abs(birthday.month));
    if (!target || current.month !== target.month || current.day !== Math.min(birthday.day, target.days)) return;
    return current.year === birthday.year ? '出生的这一天，欢迎来到世界。' : `${current.year - birthday.year} 岁生日快乐！`;
  }
  const age = date.getFullYear() - birth.getFullYear();
  if (age < 0 || date.getMonth() !== birth.getMonth()) return;
  let day = birth.getDate();
  if (birth.getMonth() === 1 && day === 29) day = new Date(date.getFullYear(), 2, 0).getDate();
  if (date.getDate() !== day) return;
  return age === 0 ? '出生的这一天，欢迎来到世界。' : `${age} 岁生日快乐！`;
}
