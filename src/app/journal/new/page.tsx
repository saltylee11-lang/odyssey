import { redirect } from "next/navigation";
import { getProfile } from "@/actions/profile";
import { JournalEditor } from "./JournalEditor";

export default async function NewJournal({ searchParams }: {
  searchParams: Promise<{ day?: string; mode?: string }>;
}) {
  const [profile, params] = await Promise.all([getProfile(), searchParams]);
  if (!profile) redirect("/");
  const number = Number(params.day);
  const day = Number.isSafeInteger(number) && number > 0 ? number : null;
  const guided = params.mode === "guided";
  return <JournalEditor key={`${profile.id}:${day}:${guided}`} owner={profile.id}
    birthdate={profile.birthdate} day={day} guided={guided} />;
}
