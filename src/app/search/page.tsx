import type { Metadata } from 'next';
import { getProfile } from '@/actions/profile';
import { Atlas } from './Atlas';

export const metadata: Metadata = { title: '航海图 · 奥德赛' };

export default async function AtlasPage() {
  const profile = await getProfile().catch(() => null);
  return <Atlas display={profile?.atlasDisplay ?? 'solar'} birthday={profile?.birthdate ?? null} />;
}
