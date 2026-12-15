'use client';
import { assertTrialWritable } from './trial-binding';
import { trialOwner } from './trial-journal';
import { validCelebration, type Celebration } from './celebrations';

const prefix = 'odyssey:celebration:';
const columns = 'id,revision,title,start_date,calendar,yearly,hundreds';
const conflict = '这条庆祝日已有变动，请重新打开后修改。';
export function subscribeCelebrations(refresh: () => void) {
  const storage = (e: StorageEvent) => { if (!e.key || e.key.startsWith(prefix)) refresh(); };
  window.addEventListener('storage', storage);
  window.addEventListener('odyssey-celebrations', refresh);
  return () => {
    window.removeEventListener('storage', storage);
    window.removeEventListener('odyssey-celebrations', refresh);
  };
}
export async function readCelebrations(owner: string): Promise<Celebration[]> {
  if (owner === trialOwner) {
    return Object.keys(localStorage).filter(key => key.startsWith(prefix)).flatMap(key => {
      const raw = localStorage.getItem(key);
      return raw ? [JSON.parse(raw) as Celebration] : [];
    });
  }
  const { createClient } = await import('./auth/client');
  const db = createClient(), events: Celebration[] = [];
  for (;;) {
    let query = db.from('celebrations').select(columns).eq('user_id', owner).order('id').limit(500);
    if (events.length) query = query.gt('id', events[events.length - 1].id);
    const { data, error } = await query;
    if (error) throw Error('庆祝日暂时无法读取。');
    events.push(...data);
    if (data.length < 500) return events;
  }
}
export async function changeCelebration(owner: string, prior: Celebration | null, next: Celebration | null) {
  if (next && !validCelebration(next)) throw Error('请填写名称和有效日期。');
  const id = prior?.id ?? next?.id;
  if (!id || (next && next.id !== id)) throw Error('庆祝日无效。');
  if (owner === trialOwner) {
    const key = prefix + id;
    const save = () => {
      assertTrialWritable();
      const raw = localStorage.getItem(key);
      const old: Celebration | null = raw ? JSON.parse(raw) : null;
      if (old?.revision !== prior?.revision) throw Error(conflict);
      if (next) localStorage.setItem(key, JSON.stringify(next));
      else localStorage.removeItem(key);
    };
    if (navigator.locks) await navigator.locks.request(key, save);
    else save();
  } else {
    const { createClient } = await import('./auth/client');
    const table = createClient().from('celebrations');
    const result = prior
      ? await (next ? table.update(next) : table.delete()).eq('id', id).eq('user_id', owner).eq('revision', prior.revision).select('id')
      : await table.insert({ ...next, user_id: owner }).select('id');
    if (result.error) throw Error('庆祝日未能保存，请检查连接后重试。');
    if (!result.data?.length) throw Error(conflict);
  }
  window.dispatchEvent(new Event('odyssey-celebrations'));
}
