'use client';

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import Link from 'next/link';
import { BirthdayField } from '@/components/BirthdayField';
import { shanghaiDate } from '@/lib/birthdate';
import { readBinding, type TrialBinding } from '@/lib/trial-binding';
import { downloadBackup } from '@/lib/backup-file';
import { trialBackup, trialEntries, trialProfile, saveTrialBirthday, saveTrialSetting } from '@/lib/trial-journal';
import type { BirthdayCalendar } from '@/lib/calendar/lunar';

type Profile = ReturnType<typeof trialProfile>;
export function TrialWelcome({ children }: { children: ReactNode }) {
  const [state, setState] = useState<{ profile: Profile; binding: TrialBinding | null } | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    function load() {
      try { setState({ profile:trialProfile(), binding:readBinding() }); setFailed(false); }
      catch { setFailed(true); }
    }
    const changed = (e: StorageEvent) => { if (!e.key || e.key.startsWith('odyssey:trial:')) load(); };
    load();
    window.addEventListener('storage',changed); window.addEventListener('odyssey-trial',load);
    return () => { window.removeEventListener('storage',changed); window.removeEventListener('odyssey-trial',load); };
  },[]);
  if (failed) return <main className="today-page">无法读取本地日记，请检查浏览器的存储权限。</main>;
  if (!state) return <main className="today-page" role="status">正在打开日记本…</main>;
  if (state.binding && state.binding.phase !== 'waiting') return <main className="today-page">
    <h1 className="journal-title">{state.binding.phase === 'done' ? '日记本已同步' : '继续同步日记本'}</h1>
    <p className="auth-intro">{state.binding.phase === "done" ? "请登录同步时使用的账号，继续这本日记。" : "用 " + state.binding.email + " 登录，继续这本日记。"}</p>
    <Link href="/?trial=login" className="ink-button">前往账号</Link>
    {state.binding.phase === 'syncing' && <p><button className="trial-return" onClick={()=>{
      const date=state.profile.birthdate;
      downloadBackup(trialBackup(trialEntries(date),date));
    }}>导出本机日记备份</button></p>}
  </main>;
  if (!state.profile.hasBirthday || !state.profile.name.trim()) return <WelcomeForm profile={state.profile}/>;
  return children;
}

function WelcomeForm({profile}: {profile:Profile}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [name,setName] = useState(profile.name);
  const [date,setDate] = useState(profile.hasBirthday ? profile.birthdate : '');
  const [calendar,setCalendar] = useState<BirthdayCalendar>(profile.birthdayCalendar);
  const [error,setError] = useState('');
  const [busy,setBusy] = useState(false);
  useEffect(() => { const el=dialog.current; el?.showModal(); return () => el?.close(); },[]);
  async function submit(e:FormEvent) {
    e.preventDefault();
    if (busy || !name.trim() || !date) return;
    setBusy(true); setError('');
    try {
      if (!profile.hasBirthday || date !== profile.birthdate || calendar !== profile.birthdayCalendar) {
        const result = await saveTrialBirthday(date,profile.hasBirthday ? profile.birthdate : '',calendar,profile.birthdayCalendar);
        if (result.error) throw Error(result.error);
      }
      saveTrialSetting('name',name.trim());
    } catch(e) { setError(e instanceof Error ? e.message : '未能保存，请再试一次。'); }
    finally { setBusy(false); }
  }
  return <dialog ref={dialog} className="auth-dialog" aria-labelledby="trial-title" onCancel={e=>{e.preventDefault();window.location.assign('/');}}>
    <section className="auth-panel auth-form-wrap"><h2 id="trial-title">开启本机日记</h2>
      <p className="auth-intro">用生日算出你在世上的第几天。试用日记只存在当前浏览器，清除网站数据前请先导出备份。</p>
      <form onSubmit={submit}><label>昵称<input autoComplete="nickname" autoFocus value={name} required onChange={e=>setName(e.target.value)}/></label>
        <BirthdayField value={date} calendar={calendar} today={shanghaiDate()} onChange={setDate} onCalendar={setCalendar} busy={busy}/>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="ink-button" disabled={busy || !name.trim() || !date}>进入日记本 <span aria-hidden="true">→</span></button>
        <Link href="/" className="trial-return">返回首页</Link>
      </form>
    </section>
  </dialog>;
}
