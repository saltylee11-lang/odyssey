import type { Metadata } from 'next';
import { getProfile } from '@/actions/profile';
import { getAllEntries } from '@/actions/journal';
import { Atlas } from './Atlas';
import { dailyCounts } from '@/lib/writing-count';
import { frequentWords } from './words';

export const metadata: Metadata = { title: '航海图 · 奥德赛' };

export default async function AtlasPage() {
  const profile = getProfile().catch(() => null);
  const birthday = profile.then(p => p?.birthdate ?? null);
  const cloud = Promise.all([getAllEntries(),birthday]).then(([entries,birth]) => ({ count: entries.length, words: frequentWords(entries), days: dailyCounts(entries,birth) })).catch(() => null);
  return <Atlas display={(await profile)?.atlasDisplay ?? 'solar'} birthday={birthday} cloud={cloud} />;
}
