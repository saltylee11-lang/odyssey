'use client';

import { useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { parseISO } from 'date-fns';
import { BirthdayField } from '@/components/BirthdayField';
import { useLocalDay } from '@/hooks/useLocalDay';
import { useCelebrations } from '@/hooks/useCelebrations';
import { changeCelebration } from '@/lib/celebration-store';
import { daysBetween, upcoming, validCelebration, type Celebration } from '@/lib/celebrations';
import { displayDay } from '@/lib/calendar/display';
import type { DateDisplay } from '@/lib/calendar/lunar';
import { trialOwner } from '@/lib/trial-journal';
import styles from './celebrations.module.css';

type Props = { owner: string; birthday: string; display: DateDisplay };
function blank(today: string): Celebration {
  return { id: crypto.randomUUID(), revision: crypto.randomUUID(), title: '', start_date: today, calendar: 'solar', yearly: true, hundreds: true };
}

export function Celebrations({ owner, birthday, display }: Props) {
  const today = useLocalDay();
  const { events, error, retry } = useCelebrations(owner);
  const [editor, setEditor] = useState<{ prior: Celebration | null; value: Celebration } | null>(null);
  const [removing, setRemoving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const lock = useRef(false);
  const trigger = useRef<HTMLButtonElement | null>(null);

  function open(event: Celebration | null, button: HTMLButtonElement) {
    trigger.current = button;
    setRemoving(false); setProblem('');
    setEditor({ prior: event, value: event ?? blank(today) });
  }
  function close() {
    setEditor(null); setProblem(''); setRemoving(false);
    requestAnimationFrame(() => trigger.current?.isConnected ? trigger.current.focus() : document.getElementById('new-celebration')?.focus());
  }
  function edit(fields: Partial<Celebration>) {
    setEditor(old => old && { ...old, value: { ...old.value, ...fields } });
    setProblem('');
  }
  async function save(e: FormEvent, remove = false) {
    e.preventDefault();
    if (!editor || lock.current) return;
    lock.current = true; setBusy(true); setProblem('');
    try {
      const next = remove ? null : { ...editor.value, title: editor.value.title.trim(), revision: crypto.randomUUID() };
      await changeCelebration(owner, editor.prior, next);
      close();
    } catch (error) {
      setProblem(error instanceof Error ? error.message : '保存失败，请重试。');
      retry();
    } finally { lock.current = false; setBusy(false); }
  }

  const base = owner === trialOwner ? '/trial' : '';
  const timeline = (iso: string) => base + '/timeline?day=' + (daysBetween(birthday, iso) + 1);
  const rows = (today ? events ?? [] : []).map(event => ({ event, next: upcoming(event, today) }));
  rows.sort((a, b) => {
    if (a.next && b.next) return a.next.date.localeCompare(b.next.date) || a.event.title.localeCompare(b.event.title, 'zh');
    if (a.next || b.next) return a.next ? -1 : 1;
    return b.event.start_date.localeCompare(a.event.start_date);
  });

  return <main className={styles.page}>
    <header className={styles.header}><h1>庆祝日</h1>
      <button id="new-celebration" className={styles.primary} disabled={!today || !!editor} onClick={e => open(null, e.currentTarget)}>添加庆祝日</button>
    </header>
    {editor && <form className={styles.editor} onSubmit={e => void save(e, removing)} onKeyDown={e => { if (e.key === 'Escape' && !busy) close(); }}>
      <h2>{editor.prior ? '编辑庆祝日' : '新的庆祝日'}</h2>
      <fieldset disabled={busy}>
        <label>名称<input autoFocus required maxLength={80} value={editor.value.title} placeholder="例如，第一次看海" onChange={e => edit({ title: e.target.value })} /></label>
        <BirthdayField label="起始日期" purpose="celebration" value={editor.value.start_date} calendar={editor.value.calendar}
          today="9999-12-31" onChange={start_date => edit({ start_date })} onCalendar={calendar => edit({ calendar })} />
        <div className={styles.options}>
          <label><input type="checkbox" checked={editor.value.yearly} onChange={e => edit({ yearly: e.target.checked })} />每年周年</label>
          <label><input type="checkbox" checked={editor.value.hundreds} onChange={e => edit({ hundreds: e.target.checked })} />每逢整百天</label>
        </div>
        <p className={styles.note}>起始日算第 1 天。勾选后，第 100、200 天等都会出现在时间轴。</p>
        {problem && <p role="alert" className={styles.error}>{problem}</p>}
        <div className={styles.actions}>
          {removing ? <><span>删除这个庆祝日及其时间轴提示？</span>
            <button type="submit" className={styles.danger} formNoValidate>确认删除</button>
            <button type="button" onClick={() => setRemoving(false)}>保留</button></> : <>
            <button className={styles.primary} disabled={!validCelebration(editor.value)}>保存</button>
            <button type="button" onClick={close}>取消</button>
            {editor.prior && <button className={styles.delete} type="button" onClick={() => setRemoving(true)}>删除庆祝日</button>}
          </>}
        </div>
      </fieldset>
    </form>}
    {error && <p className={styles.message} role="alert">庆祝日暂时无法读取。<button onClick={retry}>重新读取</button></p>}
    {!events && !error && <p className={styles.message} role="status">正在读取庆祝日…</p>}
    {events && !error && !events.length && !editor && <div className={styles.empty}><h2>想记住哪一天？</h2>
      <p>记下一个日期，等到周年或整百天，在时间轴上再遇见它。</p></div>}
    <ul className={styles.list}>{rows.map(({ event, next }) => {
      const date = next?.date ?? event.start_date;
      const isStart = date === event.start_date;
      const distance = daysBetween(today, date);
      const elapsed = daysBetween(event.start_date, today);
      return <li className="glass-pane" key={event.id}>
        <div className={styles.row}>
          <div><h2><Link href={timeline(date)}>{event.title}</Link></h2>
            <p className={styles.when}>{isStart ? '起始日' : next?.label} · <time dateTime={date}>{displayDay(parseISO(date), display)}</time></p>
          </div>
          <Link className={styles.count} href={timeline(date)} aria-label={event.title + '，查看' + date + '的时间轴'}>
            {distance === 0 ? <strong>今天</strong> : <>{distance > 0 ? '还有' : '已过'} <strong>{Math.abs(distance).toLocaleString('zh-CN')}</strong> 天</>}
          </Link>
        </div>
        <div className={styles.foot}>
          {!isStart && <Link href={timeline(event.start_date)}>起始日 · <time dateTime={event.start_date}>{displayDay(parseISO(event.start_date), display)}</time></Link>}
          {elapsed > 0 && next && <span>已过 {elapsed.toLocaleString('zh-CN')} 天</span>}
          <button aria-label={'编辑「' + event.title + '」'} disabled={!!editor} onClick={e => { open(event, e.currentTarget); window.scrollTo(0, 0); }}>编辑</button>
        </div>
      </li>;
    })}</ul>
  </main>;
}
