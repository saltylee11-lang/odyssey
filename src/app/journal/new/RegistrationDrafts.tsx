'use client';
import Link from 'next/link';
import { useSyncExternalStore } from 'react';
import { journalDayOffset } from '@/lib/birthdate';
import type { DateDisplay } from "@/lib/calendar/lunar";
import { JournalEditor } from './JournalEditor';
import type { ImportedDraft } from './useJournalDraft';

function subscribeStorage(update:()=>void) {
  window.addEventListener("storage",update); return ()=>window.removeEventListener("storage",update);
}

type Props = { display:DateDisplay; owner:string; birthdate:string; journalOrigin:string; day:number|null; guided:boolean; chosen?:string; drafts:ImportedDraft[] };

export function RegistrationDrafts({drafts,chosen,...props}:Props) {
  const {owner,birthdate,day,guided}=props;
  const activeKey='odyssey:draft:'+owner+':'+(guided?'guided':'journal')+':active';
  const hasDeviceDraft=useSyncExternalStore(subscribeStorage,()=>{
    try {
      const active=day === null ? sessionStorage.getItem(activeKey) ?? localStorage.getItem(activeKey) : String(day+journalDayOffset(birthdate,props.journalOrigin));
      return !!(active && (sessionStorage.getItem(activeKey+':'+active) || localStorage.getItem(activeKey+':'+active)));
    } catch { return false; }
  },()=>null);
  if (hasDeviceDraft === null) return <main className="today-page" role="status">正在打开草稿…</main>;
  const choice = drafts.find(d=>d.id===chosen) ?? (chosen !== 'new' && !hasDeviceDraft
    ? drafts.find(d=>d.guided===guided && (day===null ? d.active : journalDayOffset(d.written_on,birthdate)+1===day)) : undefined);
  return <JournalEditor {...props} guided={choice?.guided ?? guided}
    key={choice?.id ?? (String(day) + ':' + guided)} day={choice ? journalDayOffset(choice.written_on,birthdate)+1 : day} seed={choice ?? undefined}
    draftLinks={<details className="trial-drafts"><summary>试用时的草稿 · {drafts.length} 份</summary>
      {drafts.map((d,i)=><Link key={d.id} href={'/journal/new?draft='+d.id} aria-current={d.id===choice?.id?'page':undefined}>
        {d.written_on} · {d.content.content.slice(0,15) || '草稿 '+(i+1)}</Link>)}
      {choice && <Link href="/journal/new?draft=new">另写一条</Link>}</details>} />;
}
