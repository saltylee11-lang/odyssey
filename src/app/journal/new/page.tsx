import { redirect } from "next/navigation";
import { getProfile } from "@/actions/profile";
import { getReader } from "@/lib/db";
import { RegistrationDrafts } from "./RegistrationDrafts";
import { JournalEditor } from "./JournalEditor";

export default async function NewJournal({ searchParams }: {
  searchParams: Promise<{ day?: string; mode?: string; draft?: string }>;
}) {
  const { user, db } = await getReader();
  if (!user) redirect("/");
  const [profile, params, drafts] = await Promise.all([
    getProfile(), searchParams,
    user.user_metadata.odyssey_trial_source
      ? db.from('trial_drafts').select('id,written_on,guided,active,content')
          .eq('user_id', user.id).order('active',{ascending:false}).order('written_on',{ascending:false}).order('id')
      : null,
  ]);
  if (!profile) redirect("/");
  const number = Number(params.day);
  const day = params.day && Number.isSafeInteger(number) && number >= profile.firstDay ? number : null;
  const guided = params.mode === "guided";
  if (drafts) {
    const { data, error } = drafts;
    if (error) throw Error('暂时无法读取注册时的草稿。');
    if (data.length) return <RegistrationDrafts owner={profile.id} birthdate={profile.birthdate} journalOrigin={profile.journalOrigin} display={profile.atlasDisplay}
      drafts={data} day={day} guided={guided} chosen={params.draft} />;
  }
  return <JournalEditor key={`${profile.id}:${day}:${guided}`} owner={profile.id}
    birthdate={profile.birthdate} journalOrigin={profile.journalOrigin} display={profile.atlasDisplay} day={day} guided={guided} />;
}
