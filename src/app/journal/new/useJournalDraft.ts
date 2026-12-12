"use client";

import { useEffect, useRef, useState } from "react";
import { differenceInCalendarDays, parseISO } from "date-fns";

import { draftKey } from "@/lib/draft-index";
import { mirrorTrialDraft } from "@/lib/trial-draft-copies";
import { assertTrialWritable } from "@/lib/trial-binding";
import { trialOwner } from "@/lib/trial-journal";
import { journalDayOffset } from "@/lib/birthdate";
import type { Moment } from "@/lib/moments";

type Message = { role: "assistant" | "user"; content: string };
type Draft = { moment?: Moment; content: string; messages: Message[]; reply: string; summary: string };
export type ImportedDraft = { id:string; written_on:string; guided:boolean; active:boolean; content:Draft };
const empty: Draft = { content: "", messages: [], reply: "", summary: "" };
type Status = "loading" | "empty" | "stored" | "unavailable" | "conflict";

export function useJournalDraft(owner: string, birthday: string, journalOrigin: string, target: number | null, guided: boolean, seed?: ImportedDraft) {
  const [draft, setDraft] = useState(empty);
  const [status, setStatus] = useState<Status>("loading");
  const [day, setDay] = useState<number | null>(null);
  const state = useRef(empty);
  const saved = useRef<string | null>(null);
  const separate = useRef(false);
  const key = useRef("");
  const activeKey = seed ? `odyssey:draft:${owner}:registration:${seed.id}` : draftKey(owner, guided);

  const offset = journalDayOffset(birthday, journalOrigin);
  const storageDay = day === null ? null : day + offset;

  useEffect(() => {
    let mounted = true;
    queueMicrotask(() => {
      if (!mounted) return;
      const today = differenceInCalendarDays(new Date(), parseISO(birthday)) + 1;
      let selected = (target ?? today) + offset;
      const keyFor = (n: number) => `${activeKey}:${n}`;
      try {
        const last = sessionStorage.getItem(activeKey) ?? localStorage.getItem(activeKey);
        const active = last === null ? NaN : Number(last);
        if (target === null && Number.isSafeInteger(active) && (sessionStorage.getItem(keyFor(active)) || localStorage.getItem(keyFor(active)))) selected = active;
        saved.current = localStorage.getItem(keyFor(selected));
        const tabCopy = sessionStorage.getItem(keyFor(selected));
        separate.current = tabCopy !== null;
        if (owner === trialOwner && tabCopy) mirrorTrialDraft(keyFor(selected), tabCopy, String(active) === String(selected));
        const raw = tabCopy ?? saved.current;
        const value: Draft = raw ? JSON.parse(raw) : seed?.content ?? empty;
        if (typeof value.content !== "string" || !Array.isArray(value.messages) || typeof value.reply !== "string") throw Error();
        state.current = value;
        setDraft(value);
        setStatus(separate.current ? "conflict" : saved.current || seed ? "stored" : "empty");
      } catch {
        // Preserve unreadable originals. New text may only go to a separate tab copy.
        separate.current = true;
        setStatus("unavailable");
      }
      key.current = keyFor(selected);
      setDay(selected - offset);
    });
    return () => { mounted = false; };
  }, [activeKey, birthday, offset, target, seed, owner]);

  function update(patch: Partial<Draft>) {
    const value = { ...state.current, ...patch };
    state.current = value;
    setDraft(value);
    if (!key.current) return;
    try {
      if (owner === trialOwner) assertTrialWritable();
      if (separate.current || localStorage.getItem(key.current) !== saved.current) {
        sessionStorage.setItem(key.current, JSON.stringify(value));
        if (target === null) sessionStorage.setItem(activeKey, String(storageDay));
        if (owner === trialOwner) mirrorTrialDraft(key.current, JSON.stringify(value), target === null);
        separate.current = true;
        setStatus("conflict");
        return;
      }
      const serialized = value.content || value.reply || value.messages.length || value.moment ? JSON.stringify(value) : null;
      if (serialized) {
        localStorage.setItem(key.current, serialized);
        if (target === null || day === differenceInCalendarDays(new Date(), parseISO(birthday)) + 1) localStorage.setItem(activeKey, String(storageDay));
      } else {
        localStorage.removeItem(key.current);
        if (localStorage.getItem(activeKey) === String(storageDay)) localStorage.removeItem(activeKey);
      }
      saved.current = serialized;
      setStatus(serialized ? "stored" : "empty");
    } catch { setStatus("unavailable"); }
  }

  function clearSaved() {
    try {
      if (owner === trialOwner) mirrorTrialDraft(key.current, null);
      sessionStorage.removeItem(key.current);
      if (sessionStorage.getItem(activeKey) === String(storageDay)) sessionStorage.removeItem(activeKey);
      if (separate.current || localStorage.getItem(key.current) !== saved.current) return;
      localStorage.removeItem(key.current);
      if (localStorage.getItem(activeKey) === String(storageDay)) localStorage.removeItem(activeKey);
    } catch { /* The journal entry has already been saved to the account. */ }
  }
  return { draft, day, status, update, clearSaved };
}
