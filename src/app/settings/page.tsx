import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getProfile } from '@/actions/profile';
import { getReader } from '@/lib/db';
import { Settings } from './Settings';
import pkg from '../../../package.json';

export const metadata: Metadata = { title: '设置 · 奥德赛' };

export default async function SettingsPage() {
  const { db, user } = await getReader();
  if (!user) redirect('/');
  const [profile, { count }] = await Promise.all([
    getProfile(),
    db.from('journal_entries').select('id', { count: 'exact', head: true }).eq('user_id', user.id),
  ]);
  if (!profile) redirect('/');
  return <Settings key={profile.id} profile={profile} entryCount={count} version={pkg.version} />;
}
