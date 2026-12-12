"use client";

import { differenceInCalendarDays, parseISO } from "date-fns";
import type { BirthdayCalendar, DateDisplay } from "@/lib/calendar/lunar";
import { notesForDate } from "@/lib/calendar/annotations";
import { displayDay } from "@/lib/calendar/display";
import { CalendarNotes } from "@/components/CalendarNotes";
import { useLocalDay } from "@/hooks/useLocalDay";

export function DayNumber({ birthdate, birthdayCalendar, trial, display }: { display: DateDisplay; birthdate: string; birthdayCalendar?: BirthdayCalendar; trial?: boolean }) {
  const day = useLocalDay();
  const today = parseISO(day), birth = parseISO(birthdate);
  const notes = day ? notesForDate(today, trial ? undefined : birth, birthdayCalendar) : [];
  return <>
    <h2>第 <strong>{day ? (differenceInCalendarDays(today, birth) + 1).toLocaleString("en-US") : "…"}</strong> 天</h2>
    {day && <time className="today-date" dateTime={day}>{displayDay(today, display, undefined, "星期" + "日一二三四五六"[today.getDay()])}</time>}
    <CalendarNotes notes={notes} />
  </>;
}
