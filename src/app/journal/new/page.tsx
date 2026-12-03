import { redirect } from "next/navigation";
import { getProfile } from "@/actions/profile";
import { JournalEditor } from "./JournalEditor";

export default async function NewJournal({ searchParams }: {
  searchParams: Promise<{ day?: string; mode?: string }>;
}) {
  const [profile, params] = await Promise.all([getProfile(), searchParams]);
  if (!profile) redirect("/");
  const number = Number(params.day);
  const day = params.day && Number.isSafeInteger(number) && number >= profile.firstDay ? number : null;
  const guided = params.mode === "guided";
  return <JournalEditor key={`${profile.id}:${day}:${guided}`} owner={profile.id}
    birthdate={profile.birthdate} journalOrigin={profile.journalOrigin} day={day} guided={guided} />;
}
