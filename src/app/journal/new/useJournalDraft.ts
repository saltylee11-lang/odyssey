"use client";

import { useEffect, useRef, useState } from "react";
import { differenceInCalendarDays, parseISO } from "date-fns";

type Message = { role: "assistant" | "user"; content: string };
type Draft = { content: string; messages: Message[]; reply: string; summary: string };
const empty: Draft = { content: "", messages: [], reply: "", summary: "" };
type Status = "loading" | "empty" | "stored" | "unavailable" | "conflict";

export function useJournalDraft(owner: string, birthday: string, target: number | null, guided: boolean) {
  const [draft, setDraft] = useState(empty);
  const [status, setStatus] = useState<Status>("loading");
  const [day, setDay] = useState<number | null>(null);
  const state = useRef(empty);
  const saved = useRef<string | null>(null);
  const separate = useRef(false);
  const key = useRef("");
  const activeKey = `odyssey:draft:${owner}:${guided ? "guided" : "journal"}:active`;

  useEffect(() => {
    let mounted = true;
    queueMicrotask(() => {
      if (!mounted) return;
      const today = differenceInCalendarDays(new Date(), parseISO(birthday)) + 1;
      let selected = target ?? today;
      const keyFor = (n: number) => `${activeKey}:${n}`;
      try {
        const active = Number(sessionStorage.getItem(activeKey) ?? localStorage.getItem(activeKey));
        if (!target && Number.isSafeInteger(active) && active > 0 && (sessionStorage.getItem(keyFor(active)) || localStorage.getItem(keyFor(active)))) selected = active;
        saved.current = localStorage.getItem(keyFor(selected));
        const tabCopy = sessionStorage.getItem(keyFor(selected));
        separate.current = tabCopy !== null;
        const raw = tabCopy ?? saved.current;
        const value: Draft = raw ? JSON.parse(raw) : empty;
        if (typeof value.content !== "string" || !Array.isArray(value.messages) || typeof value.reply !== "string") throw Error();
        state.current = value;
        setDraft(value);
        setStatus(separate.current ? "conflict" : saved.current ? "stored" : "empty");
      } catch { setStatus("unavailable"); }
      key.current = keyFor(selected);
      setDay(selected);
    });
    return () => { mounted = false; };
  }, [activeKey, birthday, target]);

  function update(patch: Partial<Draft>) {
    const value = { ...state.current, ...patch };
    state.current = value;
    setDraft(value);
    if (!key.current) return;
    try {
      if (separate.current || localStorage.getItem(key.current) !== saved.current) {
        sessionStorage.setItem(key.current, JSON.stringify(value));
        if (!target) sessionStorage.setItem(activeKey, String(day));
        separate.current = true;
        setStatus("conflict");
        return;
      }
      const serialized = value.content || value.reply || value.messages.length ? JSON.stringify(value) : null;
      if (serialized) {
        localStorage.setItem(key.current, serialized);
        if (!target || day === differenceInCalendarDays(new Date(), parseISO(birthday)) + 1) localStorage.setItem(activeKey, String(day));
      } else {
        localStorage.removeItem(key.current);
        if (localStorage.getItem(activeKey) === String(day)) localStorage.removeItem(activeKey);
      }
      saved.current = serialized;
      setStatus(serialized ? "stored" : "empty");
    } catch { setStatus("unavailable"); }
  }

  function clearSaved() {
    try {
      sessionStorage.removeItem(key.current);
      if (sessionStorage.getItem(activeKey) === String(day)) sessionStorage.removeItem(activeKey);
      if (separate.current || localStorage.getItem(key.current) !== saved.current) return;
      localStorage.removeItem(key.current);
      if (localStorage.getItem(activeKey) === String(day)) localStorage.removeItem(activeKey);
    } catch { /* The journal entry has already been saved to the account. */ }
  }
  return { draft, day, status, update, clearSaved };
}
