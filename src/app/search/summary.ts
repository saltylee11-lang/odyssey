import { dailyCounts } from '@/lib/writing-count';
import { wordCounter, type CloudWord } from './words';

export type AtlasSummary = {
  count: number;
  days: Record<string, number>;
  words: CloudWord[] | null;
  complete: boolean;
};

type Entry = { content: string; dayNumber?: number | null; createdAt: string };

// This accumulator belongs to one request (or trial book), never to the server process.
export function summarizeBook(origin?: string | null) {
  let count = 0;
  let counter: ReturnType<typeof wordCounter> | null;
  try { counter = wordCounter(); } catch { counter = null; }
  return (entries: Entry[], complete: boolean): AtlasSummary => {
    count += entries.length;
    const days = dailyCounts(entries, origin);
    let words: CloudWord[] | null = null;
    // A word segmentation failure must not discard the character totals.
    if (counter) {
      try {
        for (const entry of entries) counter.add(entry.content);
        words = counter.top();
      } catch { counter = null; }
    }
    return { count, days, words, complete };
  };
}

// Each message contains the running word ranking but only this batch's character counts.
export async function readSummaries(stream: ReadableStream<Uint8Array>, show: (data: AtlasSummary) => void) {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  const days: Record<string, number> = {};
  let buffer = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) throw new Error('Incomplete atlas');
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop()!;
      for (const line of lines) {
        const batch: AtlasSummary = JSON.parse(line);
        if (!batch.days || !Number.isInteger(batch.count)) throw new Error('Atlas read failed');
        for (const [date, n] of Object.entries(batch.days)) days[date] = (days[date] ?? 0) + n;
        show({ ...batch, days: { ...days } });
        if (batch.complete) return;
      }
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
}
