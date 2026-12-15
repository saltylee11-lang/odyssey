'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { Dashboard } from '../dashboard/Dashboard';
import dynamic from 'next/dynamic';
import { dailyCounts } from '@/lib/writing-count';
import { trialProfile, trialEntries, trialOwner, updateTrialEntry, type TrialEntry } from '@/lib/trial-journal';

import { momentTags } from '@/lib/moments';

import { journalDayOffset } from '@/lib/birthdate';
import pkg from '../../../package.json';

import timeline from '../timeline/timeline.module.css';

const TimelineReader = dynamic(() => import('../timeline/TimelineReader').then(m => m.TimelineReader));
const Atlas = dynamic(() => import('../search/Atlas').then(m => m.Atlas));
const JournalEditor = dynamic(() => import('../journal/new/JournalEditor').then(m => m.JournalEditor));
const JournalDetailView = dynamic(() => import('../journal/JournalDetailView').then(m => m.JournalDetailView));

const Celebrations = dynamic(() => import('../celebrations/Celebrations').then(m => m.Celebrations));
const Settings = dynamic(() => import('../settings/Settings').then(m=>m.Settings));
type Book = { profile: ReturnType<typeof trialProfile>; entries: TrialEntry[]; revision: string };
export function TrialNotebook({ route, day, guided }: { route: string; day: number | null; guided:boolean }) {
  const [book, setBook] = useState<Book | null>(null);
  const [error, setError] = useState(false);
  useEffect(()=>{
    function load() {
      try {
        const profile = trialProfile();
        const entries = route === 'celebrations' ? [] : trialEntries(profile.birthdate);
        profile.firstDay = entries.reduce((first,e)=>Math.min(first,e.dayNumber),profile.firstDay);
        setBook({profile,entries,revision:crypto.randomUUID()});
        setError(false);
      }
      catch { setError(true); }
    }
    const changed = (e: StorageEvent) => { if (!e.key || e.key.startsWith('odyssey:trial:')) load(); };
    load();
    window.addEventListener('storage',changed); window.addEventListener('odyssey-trial',load);
    return ()=>{ window.removeEventListener('storage',changed); window.removeEventListener('odyssey-trial',load); };
  },[route]);
  if (error) return <main className="today-page"><p>浏览器无法读取本地日记本。请检查浏览器存储权限。</p><Link href="/">返回首页</Link></main>;
  if (!book) return <main className="today-page" role="status">正在打开本地日记本…</main>;
  const {profile} = book;
  if (route === 'dashboard') return <Dashboard trial profile={profile} revision={book.revision} entries={book.entries.slice(0,5)} />;
  if (route === 'journal/new') return <JournalEditor key={String(day)+String(guided)} owner={trialOwner} birthdate={profile.birthdate} journalOrigin={profile.journalOrigin} display={profile.atlasDisplay} day={day !== null && day >= profile.firstDay ? day : null} guided={guided} />;
  if (route === 'timeline') return <main className={timeline.page}><h1 className="journal-title">时间轴</h1><TimelineReader scope={{owner:trialOwner,birthday:profile.birthdate,display:profile.atlasDisplay,hasBirthday:profile.hasBirthday,birthdayCalendar:profile.birthdayCalendar,firstDay:profile.firstDay,offset:journalDayOffset(profile.birthdate,profile.journalOrigin),revision:book.revision}} /></main>;
  if (route === 'celebrations') return <Celebrations owner={trialOwner} birthday={profile.birthdate} display={profile.atlasDisplay} />;
  if (route === 'search') return <TrialAtlas book={book}/>;
  if (route === 'settings') return <Settings trial hasBirthday={profile.hasBirthday} profile={profile} entryCount={book.entries.length} version={pkg.version}/>;
  const entry = book.entries.find(e=>route==='journal/'+e.id);
  return entry ? <TrialDetail key={entry.id} entry={entry} profile={profile}/> : <main className="today-page"><p>这条记录在当前浏览器里找不到了。</p><Link href="/trial/timeline">返回时间轴</Link></main>;
}

function TrialAtlas({ book }: { book: Book }) {
  const birthday = useMemo(()=>Promise.resolve(book.profile.birthdate),[book.profile.birthdate]);
  const cloud = useMemo(() => import('../search/words').then(({ frequentWords }) => ({
    count: book.entries.length, words: frequentWords(book.entries), days: dailyCounts(book.entries, book.profile.birthdate),
  })).catch(() => null), [book]);
  return <Atlas hasBirthday={book.profile.hasBirthday} display={book.profile.atlasDisplay} birthday={birthday} cloud={cloud} trialEntries={book.entries}/>;
}

function TrialDetail({ entry, profile }: { entry: TrialEntry; profile: Book['profile'] }) {
  return <JournalDetailView trial entry={entry} birthdate={profile.birthdate} display={profile.atlasDisplay}
    messages={(entry.messages ?? []).map((message, i) => ({ ...message, sequence: i + 1 }))}
    onContent={(content, moment) => updateTrialEntry(entry.id, latest => ({
      ...latest, content, tags: moment === undefined ? latest.tags : momentTags(moment ?? undefined, latest.tags),
    }))}
    onSummary={summary => updateTrialEntry(entry.id, latest => ({ ...latest, summary }))}
    onChatTurn={(question, answer, sequence) => updateTrialEntry(entry.id, latest => {
      const messages = latest.messages ?? [];
      if (messages.length + 1 !== sequence) throw Error('对话已在其他页面更新，请核对后重试。');
      return { ...latest, messages: [...messages, { role: 'user', content: question }, { role: 'assistant', content: answer }] };
    })} />;
}
