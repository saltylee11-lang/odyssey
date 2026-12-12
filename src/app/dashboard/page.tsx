import { TrialSync } from "./TrialSync";
import { Dashboard } from "./Dashboard";
import { Suspense } from "react";
import { getReader } from "@/lib/db";
import { redirect } from "next/navigation";
import { getProfile } from "@/actions/profile";
import { getEntries } from "@/actions/journal";

export default function DashboardPage() {
  return <Suspense fallback={<Dashboard profile={null} entries={null} />}><LoadedDashboard /></Suspense>;
}

async function LoadedDashboard() {
  const { user } = await getReader();
  if (!user) redirect("/");
  const [profile, entries] = await Promise.all([getProfile(), getEntries(5)]);
  if (!profile) redirect("/");
  const source = user.user_metadata.odyssey_trial_source;
  return <>{typeof source === "string" && <TrialSync source={source} owner={profile.id} email={profile.email}/>}
    <Dashboard profile={profile} revision={crypto.randomUUID()} entries={entries} /></>;
}
