import { addDays, format, parseISO } from "date-fns";

// Count visible characters consistently in the editor and in the historical totals.
export function characterCount(content: string) {
  return Array.from(content.replace(/\s/gu, "")).length;
}

export function dailyCounts(entries: { content: string; dayNumber?: number | null; createdAt: string }[], birthdate?: string | null) {
  const days: Record<string, number> = {};
  for (const entry of entries) {
    // Older entries follow the reader's local date, just as they do on the timeline.
    const assigned = birthdate && Number.isInteger(entry.dayNumber);
    const date = assigned ? addDays(parseISO(birthdate), entry.dayNumber! - 1) : new Date(entry.createdAt);
    if (!Number.isFinite(date.getTime())) continue;
    const key = assigned ? format(date, "yyyy-MM-dd") : date.toISOString();
    days[key] = (days[key] ?? 0) + characterCount(entry.content);
  }
  return days;
}
