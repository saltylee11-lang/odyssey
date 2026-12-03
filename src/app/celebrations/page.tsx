import { redirect } from 'next/navigation';
import { getProfile } from '@/actions/profile';
import { Celebrations } from './Celebrations';

export const metadata = { title: '庆祝日 · 奥德赛' };
export default async function CelebrationsPage() {
  const profile = await getProfile();
  if (!profile) redirect('/');
  return <Celebrations owner={profile.id} birthday={profile.birthdate} display={profile.atlasDisplay} />;
}
