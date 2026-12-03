'use client';
import { useCallback, useEffect, useState } from 'react';
import { readCelebrations, subscribeCelebrations } from '@/lib/celebration-store';
import type { Celebration } from '@/lib/celebrations';

export function useCelebrations(owner: string) {
  const [snapshot, setSnapshot] = useState<{ owner: string; events: Celebration[]; error: boolean } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt(value => value + 1), []);
  useEffect(() => {
    let generation = 0;
    function load() {
      const request = ++generation;
      readCelebrations(owner).then(events => {
        if (request === generation) setSnapshot({ owner, events, error: false });
      }).catch(() => {
        if (request === generation) setSnapshot(old => ({ owner, events: old?.owner === owner ? old.events : [], error: true }));
      });
    }
    load();
    const unsubscribe = subscribeCelebrations(load);
    window.addEventListener('pageshow', load);
    return () => { generation++; unsubscribe(); window.removeEventListener('pageshow', load); };
  }, [owner, attempt]);
  const current = snapshot?.owner === owner ? snapshot : null;
  return { events: current?.events, error: current?.error, retry };
}
