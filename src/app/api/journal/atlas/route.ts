import { getProfile } from '@/actions/profile';
import { getSupabaseServer } from '@/lib/db';
import { summarizeBook } from '@/app/search/summary';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const [profile, db] = await Promise.all([getProfile(), getSupabaseServer()]);
  if (!profile) return new Response(null, {status: 401});

  // Stored day numbers already refer to journalOrigin, even after a birthday change.
  const summarize = summarizeBook(profile.journalOrigin);
  const encoder = new TextEncoder();
  const cancel = new AbortController();
  const signal = AbortSignal.any([request.signal, cancel.signal]);
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let cursor = '';
      let limit = 400;
      try {
        while (!signal.aborted) {
          const query = db.from('journal_entries').select('id,content,day_number,created_at')
            .eq('user_id', profile.id).order('id').limit(limit);
          if (cursor) query.gt('id', cursor);
          const timeout = AbortSignal.timeout(8000);
          const {data, error, status} = await query.abortSignal(AbortSignal.any([signal, timeout]));
          if (signal.aborted) return;
          if (error) {
            // Re-read only the unacknowledged batch, with a smaller response on poor connections.
            if (limit > 100 && (timeout.aborted || !status || status >= 500)) {
              limit = 100;
              continue;
            }
            throw new Error('Atlas batch unavailable');
          }
          const complete = data.length < limit;
          const next = data.at(-1)?.id;
          if (!complete && (!next || next <= cursor)) throw new Error('Invalid atlas cursor');
          const entries = data.map(row => ({
            content: row.content ?? '', dayNumber: row.day_number, createdAt: row.created_at,
          }));
          const summary = summarize(entries, complete);
          controller.enqueue(encoder.encode(JSON.stringify(summary) + '\n'));
          if (complete) break;
          cursor = next;
          // Keep subsequent requests at the usual page size unless we had to back off.
          if (limit === 400) limit = 500;
        }
      } catch {
        // A missing final marker tells the client to offer a retry, preserving the visible sample.
        if (!signal.aborted) console.warn('Atlas read interrupted before completion');
      } finally {
        if (!cancel.signal.aborted) controller.close();
      }
    },
    cancel() { cancel.abort(); },
  });
  return new Response(stream, {headers: {
    'Content-Type': 'application/x-ndjson; charset=utf-8',
    'Cache-Control': 'private, no-store, no-transform',
    'X-Accel-Buffering': 'no',
  }});
}
