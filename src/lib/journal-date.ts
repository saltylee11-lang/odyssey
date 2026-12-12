import { addDays, differenceInCalendarDays, format, isValid, parseISO } from "date-fns";

export const dayOf = (birthday: string, date: Date) => differenceInCalendarDays(date, parseISO(birthday)) + 1;

export function dateOf(birthday: string, day: number) {
  const date = addDays(parseISO(birthday), day - 1);
  if (!Number.isSafeInteger(day) || !isValid(date) || date.getFullYear() < 1 || date.getFullYear() > 9999) return "";
  return format(date, "yyyy-MM-dd");
}

export function journalDayLabel(day: number) {
  return day < 1 ? `出生前 ${1 - day} 天` : `第 ${day.toLocaleString("zh-CN")} 天`;
}
