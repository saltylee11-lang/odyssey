'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import type { DateDisplay } from '@/lib/calendar/lunar';
import type { TrialEntry } from '@/lib/trial-journal';
import { PackedCloud } from './PackedCloud';
import { WritingStats } from './WritingStats';
import { readSummaries, summarizeBook, type AtlasSummary } from './summary';
import styles from './atlas.module.css';

type Props = {
  birthday: string | null;
  display: DateDisplay;
  trialEntries?: TrialEntry[];
  select: (text: string) => void;
};

export function BookCharts(props: Props) {
  const [attempt, setAttempt] = useState(0);
  return <Charts key={attempt} {...props} retry={() => setAttempt(n => n + 1)} />;
}

function Charts({ birthday, display, trialEntries, select, retry }: Props & { retry: () => void }) {
  const local = useMemo(() => trialEntries && summarizeBook(birthday)(trialEntries, true), [trialEntries, birthday]);
  const [remote, setRemote] = useState<AtlasSummary>();
  const [error, setError] = useState('');
  useEffect(() => {
    if (trialEntries) return;
    const abort = new AbortController();
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    function watch() {
      clearTimeout(timer);
      timer = setTimeout(() => abort.abort(), 20000);
    }
    async function load() {
      watch();
      try {
        const response = await fetch('/api/journal/atlas', { cache: 'no-store', signal: abort.signal });
        if (response.status === 401) {
          if (active) setError('登录已过期，请重新登录。');
          return;
        }
        if (!response.ok || !response.body) throw new Error('Unavailable');
        await readSummaries(response.body, data => {
          if (!active) return;
          watch();
          setRemote(data);
        });
      } catch {
        if (active) setError(abort.signal.aborted ? '读取超时。' : '日记读取中断。');
      } finally {
        clearTimeout(timer);
      }
    }
    void load();
    return () => { active = false; clearTimeout(timer); abort.abort(); };
  }, [trialEntries]);

  const data = local ?? remote;
  const count = data?.count.toLocaleString('zh-CN');
  const notice = data?.complete ? null : error
    ? <p className={styles.note} role="alert">{error}{data && <>仅显示已读取的 {count} 篇。</>}
        <button className={styles.textButton} onClick={retry}>重新读取</button></p>
    : <p className={styles.note} role="status">{data ? <>已读 {count} 篇，正在继续整理…</> : '正在读取日记…'}</p>;

  return <>
    {notice}
    {data && (data.words === null
      ? <p className={styles.note}>暂时无法整理词云。<button className={styles.textButton} onClick={retry}>重新整理</button></p>
      : data.words.length > 0
        ? <>{data.complete && <p className={styles.cloudCaption}>来自 {count} 篇日记 · 点一个词，翻回原文</p>}
            <PackedCloud words={data.words} select={select} /></>
        : data.complete && <p className={styles.note}>{data.count
            ? <>已读过 {count} 篇日记。一个词出现两次，就有机会在这里浮现。</>
            : <>写下第一篇日记，云图就有了起点。<Link className={styles.textButton} href={(trialEntries ? '/trial' : '')+'/journal/new'}>去写日记</Link></>}</p>)}
    <WritingStats display={display} days={data?.days} notice={data || error ? notice :
      <p className={styles.note}>正在统计字数…</p>} />
  </>;
}
