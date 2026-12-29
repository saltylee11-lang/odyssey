'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { displayDay } from '@/lib/calendar/display';
import type { DateDisplay } from '@/lib/calendar/lunar';
import { format, parseISO } from 'date-fns';
import { dateOf } from '@/lib/journal-date';
import { searchEntries } from '@/actions/journal';
import { CopyEntryButton } from '@/components/ui/CopyEntryButton';
import { BookCharts } from './BookCharts';
import { SeaCalendar } from './SeaCalendar';
import styles from './atlas.module.css';

import type { TrialEntry } from '@/lib/trial-journal';

type Result = { dayNumber: number; id: string; summary: string; content: string; createdAt: string };

function Snippet({ content, term }: { content: string; term: string }) {
  const found = content.toLowerCase().indexOf(term.toLowerCase());
  if (found === -1) return <>{content.slice(0, 110)}{content.length > 110 && '…'}</>;
  const start = Math.max(0, found - 24), end = found + term.length;
  return <>{start > 0 && '…'}{content.slice(start, found)}<mark>{content.slice(found, end)}</mark>{content.slice(end, end + 80)}{end + 80 < content.length && '…'}</>;
}

function SearchResults({ term, entries, display, birthday }: {
  display: DateDisplay; term: string; entries?: TrialEntry[]; birthday: string | null;
}) {
  const birth = birthday;
  const [results, setResults] = useState<Result[]>([]);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [page, setPage] = useState(0);
  const [loaded, setLoaded] = useState(-1);
  const [more, setMore] = useState(false);
  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      const needle = term.toLowerCase();
      const request = entries ? Promise.resolve(entries.filter(e => e.content.toLowerCase().includes(needle)
        || e.summary.toLowerCase().includes(needle)).slice(page*20,page*20+21)) : searchEntries(term, [], page);
      request.then(rows => {
        if (!active) return;
        setResults(old => {
          const found = new Map((page ? old : []).map(row => [row.id,row]));
          for (const row of rows.slice(0,20)) found.set(row.id,row);
          return [...found.values()];
        });
        setLoaded(page);
        setMore(rows.length > 20);
      }).catch(() => { if (active) setFailed(true); });
    }, page ? 0 : 240);
    return () => { active = false; clearTimeout(timer); };
  }, [term, attempt, entries, page]);
  const pending = loaded < page;
  return <div className={styles.results}>
    {!!results.length && <><p className={styles.resultCount} role="status">{more ? "已显示" : "找到"} {results.length} 篇日记</p>
      <ul>{results.map(entry => {
        const iso = birth && dateOf(birth,entry.dayNumber);
        const created = new Date(entry.createdAt);
        const date = iso ? parseISO(iso) : created;
        const detail = !iso || iso === format(created,'yyyy-MM-dd') ? format(created,'HH:mm') : '补记';
        return <li key={entry.id}><Link href={(entries ? '/trial' : '')+'/journal/'+entry.id} prefetch={false}>
          <time dateTime={iso || entry.createdAt}>{displayDay(date,display,'yyyy.MM.dd',detail)}</time>
          {entry.summary && <strong><Snippet content={entry.summary} term={term} /></strong>}
          <p><Snippet content={entry.content} term={term} /></p>
        </Link><CopyEntryButton content={entry.content} /></li>;
      })}</ul></>}
    {failed ? <p className={styles.note} role="alert">暂时无法搜索。<button className={styles.textButton} onClick={() => { setFailed(false); setAttempt(n => n + 1); }}>重试</button></p>
      : pending ? <p className={styles.note} role="status">正在翻找日记…</p>
      : !results.length ? <p className={styles.note} role="status">没有找到「{term}」，可以试试人名、地点或别的词。</p>
      : more && <button className={styles.more} onClick={() => setPage(page+1)}>加载更多日记</button>}
  </div>;
}

export function Atlas({ birthday, trialEntries, display, hasBirthday }: { hasBirthday?: boolean; display: DateDisplay; trialEntries?: TrialEntry[]; birthday: string | null }) {
  const [query, setQuery] = useState('');
  const term = query.trim();
  const searchHeading = useRef<HTMLHeadingElement>(null);
  const input = useRef<HTMLInputElement>(null);
  function selectWord(word: string) {
    setQuery(word);
    searchHeading.current?.focus({ preventScroll: true });
    searchHeading.current?.scrollIntoView({ block: 'start' });
  }
  return <main className={styles.atlas}>
    <header className={styles.masthead}><h1>航海图</h1><nav aria-label="航海图目录"><a href="#compass">搜索</a><a href="#calendar">海历</a><a href="#cloud">云图</a><a href="#nautical-miles">海里</a></nav></header>
    <section aria-labelledby="compass" className={styles.section}>
      <h2 id="compass" ref={searchHeading} tabIndex={-1}>搜索日记</h2>
      <div className={styles.searchBox} role="search"><span className={styles.searchIcon} aria-hidden="true" /><input ref={input} type="search" aria-label="搜索日记" placeholder="搜索正文或思考里的词句…" value={query} onChange={event => setQuery(event.target.value)} />
      {query && <button type="button" aria-label="清空搜索" onClick={() => { setQuery(''); input.current?.focus(); }}>×</button>}</div>
      {term && <SearchResults birthday={birthday} display={display} key={term} term={term} entries={trialEntries} />}
    </section>
    <section aria-labelledby="calendar" className={styles.section}><h2 id="calendar">海历</h2><p className={styles.description}>{trialEntries && !hasBirthday ? '从开始试用那天起，把走过的时间涂在格子里。' : '从出生那天起，把走过的时间涂在格子里。'}</p>
      <SeaCalendar display={display} birthday={birthday} />
    </section>
    <section aria-labelledby="cloud" className={styles.section}><h2 id="cloud">云图</h2>
      <BookCharts display={display} birthday={birthday} trialEntries={trialEntries} select={selectWord} />
    </section>
  </main>;
}
