'use client';

import { useRef, useState, useSyncExternalStore, type ChangeEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { getProfile, saveAvatar, updateBirthdate, updateProfile } from '@/actions/profile';
import { getAllEntries, refreshAfterImport } from '@/actions/journal';
import { prepareAvatar } from '@/lib/avatar';
import { Avatar } from '@/components/ui/Avatar';
import { useToast } from '@/components/ui/Toast';
import { remainingBirthdateChanges, shanghaiDate } from '@/lib/birthdate';
import { backupDate, downloadBackup } from '@/lib/backup-file';
import type { ImportPlan } from '@/lib/journal-import';
import { BirthdayField } from '@/components/BirthdayField';
import { parseISO } from 'date-fns';
import { displayDay } from '@/lib/calendar/display';
import { asLunar, type BirthdayCalendar } from '@/lib/calendar/lunar';
import { AtlasDateSettings } from './AtlasDateSettings';
import { saveTrialBirthday, saveTrialSetting, trialBackup, trialEntries } from '@/lib/trial-journal';
import { journalKeyName, readJournalKey, subscribeKey } from '@/lib/journal-key';
import { Recommend } from './Recommend';
import styles from './settings.module.css';

async function accountClient() {
  const { createClient } = await import('@/lib/auth/client');
  return createClient();
}

type Profile = NonNullable<Awaited<ReturnType<typeof getProfile>>>;
export function Settings({ profile, entryCount, version, trial = false, hasBirthday = true }: { trial?: boolean; hasBirthday?: boolean; profile: Profile; entryCount: number | null; version: string }) {
  const router = useRouter();
  const { toast } = useToast();
  const [editing, setEditing] = useState<'name' | 'birthday' | null>(null);
  const [calendar, setCalendar] = useState<BirthdayCalendar>(profile.birthdayCalendar);
  const [originalCalendar, setOriginalCalendar] = useState(profile.birthdayCalendar);
  const [value, setValue] = useState('');
  const [editError, setEditError] = useState('');
  const [original, setOriginal] = useState('');
  const nameButton = useRef<HTMLButtonElement>(null);
  const birthdayButton = useRef<HTMLButtonElement>(null);
  const today = shanghaiDate();
  const remaining = remainingBirthdateChanges(profile.birthdateYear, profile.birthdateUsed, today);
  const [photo, setPhoto] = useState(profile.avatar);
  const [busy, setBusy] = useState('');
  const lock = useRef(false);
  const [dataNote, setDataNote] = useState('');
  const [lastExport, setLastExport] = useState(profile.lastExport);
  const [preview, setPreview] = useState<ImportPlan | null>(null);
  const photoFile = useRef<HTMLInputElement>(null);
  const backupFile = useRef<HTMLInputElement>(null);
  async function run(action: string, task: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(action);
    try { await task(); } catch (e) { toast(e instanceof Error ? e.message : '操作失败，请重试。', 'error'); }
    finally { lock.current = false; setBusy(''); }
  }
  function edit(field: 'name' | 'birthday') {
    const current = field === 'name' ? profile.name : hasBirthday ? profile.birthdate : '';
    setCalendar(profile.birthdayCalendar);
    setOriginalCalendar(profile.birthdayCalendar);
    setValue(current);
    setOriginal(current);
    setEditError('');
    setEditing(field);
  }
  function closeEditor() {
    const trigger = editing === 'name' ? nameButton : birthdayButton;
    setEditing(null);
    setValue('');
    setEditError('');
    requestAnimationFrame(() => trigger.current?.focus());
  }
  async function saveField() {
    if (editing === 'name') {
      if (trial) saveTrialSetting('name', value.trim());
      else await updateProfile({ name: value.trim() });
      toast('昵称已保存', 'success');
    } else if (editing === 'birthday') {
      const result = await (trial ? saveTrialBirthday : updateBirthdate)(value, original, calendar, originalCalendar);
      if (result.error) {
        if (result.refresh) {
          closeEditor();
          toast(result.error, 'error');
          router.refresh();
        } else setEditError(result.error);
        return;
      }
      setPreview(null);
      toast('出生日期已保存', 'success');
    }
    closeEditor();
    if (!trial) router.refresh();
  }
  function choosePhoto(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]; e.target.value = '';
    if (file) void run('photo', async () => setPhoto(await prepareAvatar(file)));
  }
  function importFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]; e.target.value = '';
    if (!file) return;
    void run('import', async () => {
      setDataNote('正在核对文件…');
      setPreview(null);
      try {
        const data = JSON.parse(await file.text());
        if (trial) {
          const { previewTrialImport } = await import('@/lib/trial-import');
          setPreview(await previewTrialImport(data));
        } else {
          const { previewImport } = await import('@/lib/journal-import');
          setPreview(await previewImport(await accountClient(), data, profile));
        }
        setDataNote('');
      } catch (error) { setDataNote(error instanceof SyntaxError ? '文件无法读取，请选择 JSON 备份。' : error instanceof Error ? error.message : '读取失败。'); }
    });
  }
  async function exportFile() {
    if (trial) {
      const entries = trialEntries(profile.birthdate);
      const when = downloadBackup(trialBackup(entries,profile.birthdate));
      setLastExport(when);
      saveTrialSetting('last-export',when);
      setDataNote('已生成备份，共 '+entries.length+' 篇日记。');
      return;
    }
    const db = await accountClient();
    const entries = await getAllEntries(profile.birthdate);
    const { id, email, birthdate, name } = profile;
    const when = downloadBackup({ profile: { id, email, birthdate, name }, entries });
    setLastExport(when);
    const { error } = await db.auth.updateUser({ data: { odyssey_last_export: when } });
    setDataNote('已生成备份，共 '+entries.length+' 篇日记。'+(error ? '导出日期暂未同步到账号。' : ''));

  }
  const changed = !!value.trim() && (value.trim() !== original || (editing === 'birthday' && calendar !== originalCalendar));
  const canSave = changed && (editing !== 'birthday' || ((remaining > 0 || value === original) && (calendar !== 'lunar' || !!asLunar(value))));
  const differentPhoto = photo !== profile.avatar;
  return <main className={styles.page}>
    <header className={styles.header}><h1>设置</h1></header>
    <section className={styles.section} aria-labelledby="personal"><h2 id="personal">个人资料</h2>
      <div className={styles.panel}>
        <div className={styles.identity}><Avatar photo={photo} name={profile.name} /><div><h3>{profile.name}</h3>
          <div className={styles.links}><button disabled={!!busy} onClick={() => photoFile.current?.click()}>{busy === 'photo' ? '读取中…' : '更换头像'}</button>
          {photo && <button disabled={!!busy} onClick={() => setPhoto(null)}>恢复默认头像</button>}</div></div>
        </div>
        <input type="file" hidden ref={photoFile} aria-label="选择头像图片" accept="image/jpeg,image/png,image/webp" onChange={choosePhoto} />
        {differentPhoto && <div className={styles.inline}><button className={styles.primary} disabled={!!busy} onClick={() => run('avatar', async () => {
          if (trial) saveTrialSetting('avatar',photo);
          else { await saveAvatar(photo); router.refresh(); }
          toast('头像已保存', 'success');
        })}>{busy === 'avatar' ? '保存中…' : '保存头像'}</button><button className={styles.secondary} disabled={!!busy} onClick={() => setPhoto(profile.avatar)}>取消</button></div>}
        <dl className={styles.facts}><div><dt>出生日期</dt><dd className="whitespace-pre-line">{hasBirthday ? displayDay(parseISO(profile.birthdate), profile.atlasDisplay, 'yyyy-MM-dd') : '未设置'}</dd></div>{trial ? <div><dt>记录位置</dt><dd>本机浏览器</dd></div> : <div><dt>登录邮箱</dt><dd>{profile.email}</dd></div>}</dl>
        <div className={styles.inline}>
          <button ref={nameButton} className={styles.secondary} aria-expanded={editing === 'name'} disabled={!!busy}
            onClick={() => editing === 'name' ? closeEditor() : edit('name')}>修改昵称</button>
          <button ref={birthdayButton} className={styles.secondary} aria-expanded={editing === 'birthday'} disabled={!!busy}
            onClick={() => editing === 'birthday' ? closeEditor() : edit('birthday')}>{hasBirthday ? '修改出生日期' : '设置出生日期'}</button>
        </div>
        {editing && <form key={editing} className={styles.editor} onSubmit={e => {
          e.preventDefault();
          if (canSave) void run('profile', saveField);
        }} onKeyDown={e => { if (e.key === 'Escape' && !busy) closeEditor(); }}>
          {editing === 'birthday' && !hasBirthday && <p>首次设置不占修改次数。</p>}
          {editing === 'birthday' && <p id="birthday-quota">{remaining > 0
            ? `每年可修改 2 次，今年还可修改 ${remaining} 次。仅切换历法不占次数。`
            : '今年的两次修改机会已用完，明年 1 月 1 日可再修改。'}</p>}
          {editing === 'birthday' ? <BirthdayField label="新的出生日期" value={value} today={today} calendar={calendar}
            locked={remaining === 0} busy={!!busy} onCalendar={setCalendar}
            onChange={v => { setValue(v); setEditError(''); }} /> :
            <><label htmlFor="profile-value">新昵称</label>
              <input id="profile-value" autoFocus type="text" autoComplete="nickname" required value={value} disabled={!!busy}
                onChange={e => { setValue(e.target.value); setEditError(''); }} /></>}
          {editError && <p role="alert">{editError}</p>}
          <div className={styles.inline}>{(remaining > 0 || editing === 'name' || changed) &&
            <button className={styles.primary} disabled={!!busy || !canSave}>
              {busy === 'profile' ? '保存中…' : '保存'}</button>}
            <button type="button" className={styles.secondary} disabled={!!busy} onClick={closeEditor}>
              {editing === 'birthday' && remaining === 0 ? '收起' : '取消'}</button>
          </div>
        </form>}
      </div>
    </section>
    <section className={styles.section} aria-labelledby="data-title"><h2 id="data-title">日记数据</h2><div className={styles.panel}>
      <div className={styles.dataTitle}><h3>日记备份</h3>{entryCount !== null && <span>{entryCount.toLocaleString('zh-CN')} 篇日记</span>}</div>
      <p className="whitespace-pre-line">{backupDate(lastExport, profile.atlasDisplay)}</p>
      {trial && <p>记录保存在这个浏览器。注册后，已有日记会自动同步到新账号。</p>}
      <p>{trial ? "备份包含日记正文、思考、标签和对话。" : "备份包含日记正文、思考和标签，不含对话。"}草稿与庆祝日需另行保留。</p>
      <div className={styles.inline}><button className={styles.secondary} disabled={!!busy} onClick={() => run('export', exportFile)}>{busy === 'export' ? '导出中…' : '导出备份'}</button>
      <button className={styles.secondary} disabled={!!busy} onClick={() => backupFile.current?.click()}>{busy === 'import' ? '核对中…' : '导入文件'}</button></div>
      <input ref={backupFile} hidden type="file" aria-label="选择日记备份" accept=".json,application/json" onChange={importFile} />
      {preview && <div className={styles.preview}><h3>导入预览</h3>
        <p role="status">将新增 {preview.rows.length} 篇，跳过 {preview.total - preview.rows.length} 篇重复记录。</p>
        <div className={styles.inline}>{preview.rows.length > 0 && <button className={styles.primary} disabled={!!busy} onClick={()=>run('confirm',async()=>{
          try {
            const added = trial
              ? await (await import('@/lib/trial-import')).confirmTrialImport(preview)
              : await (await import('@/lib/journal-import')).confirmImport(await accountClient(),preview);
            setDataNote('已新增 '+added+' 篇，跳过 '+(preview.total-added)+' 篇重复记录。');
          } finally { setPreview(null); if (!trial) await refreshAfterImport().catch(()=>router.refresh()); }
        })}>{busy==='confirm'?'正在导入…':'确认导入'}</button>}
        <button className={styles.secondary} disabled={!!busy} onClick={()=>setPreview(null)}>{preview.rows.length?'取消':'完成'}</button></div></div>}
      <p role="status">{dataNote}</p>
    </div></section>
    <AtlasDateSettings display={profile.atlasDisplay} onLocalSave={trial ? mode=>saveTrialSetting('atlas-display',mode) : undefined} />
    <section id="ai" className={styles.section} aria-labelledby="ai-title"><h2 id="ai-title">接入智能</h2><div className={styles.panel}><KeySettings trial={trial} owner={profile.id} /></div></section>
    <Recommend />
    <footer className={styles.footer}><Link href={trial ? "/trial/settings/versions" : "/settings/versions"} aria-label={`查看版本更新记录，当前 v${version}`}>奥德赛 · v{version}</Link>{trial ? <Link href="/?trial=register" prefetch={false}>注册并同步日记</Link> : <button disabled={!!busy} onClick={() => run('logout', async () => {
      const { error } = await (await accountClient()).auth.signOut({ scope: 'local' });
      if (error) throw Error('退出失败，请重试。');
      try {
        localStorage.removeItem(journalKeyName(false,profile.id)); localStorage.removeItem('odyssey_api_key');
      } finally { window.location.replace('/'); }
    })}>{busy === 'logout' ? '正在退出…' : '退出登录'}</button>}</footer>
  </main>;
}

function KeySettings({trial,owner}: {trial:boolean;owner:string}) {
  const keyName = journalKeyName(trial,owner);
  const { toast } = useToast();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const trigger = useRef<HTMLButtonElement>(null);
  const stored = useSyncExternalStore(subscribeKey, () => !!readJournalKey(trial,owner), () => null);
  function close() {
    setDraft('');
    setEditing(false);
    requestAnimationFrame(() => trigger.current?.focus());
  }
  function save(key: string) {
    try {
      if (key) localStorage.setItem(keyName, key); else localStorage.removeItem(keyName);
      if (!trial) localStorage.removeItem('odyssey_api_key');
      window.dispatchEvent(new Event('odyssey-key')); close(); toast(key ? '密钥已保存' : '密钥已移除', 'success');
    } catch { toast('浏览器无法保存密钥。', 'error'); }
  }
  return <div><h3>DeepSeek 密钥</h3><p>密钥保存在当前浏览器。使用智能对话或生成思考时，相关日记内容和密钥会经本站转发给 DeepSeek。</p>
    <div className={styles.inline}>
      <button ref={trigger} className={styles.secondary} aria-expanded={editing} disabled={stored === null}
        onClick={() => editing ? close() : setEditing(true)}>{stored ? '更换密钥' : '设置密钥'}</button>
      {stored && <span className={styles.keyState}>已设置</span>}
    </div>
    {editing && <form className={styles.editor} onSubmit={e => { e.preventDefault(); if (draft.trim()) save(draft.trim()); }}
      onKeyDown={e => { if (e.key === 'Escape') close(); }}>
      <label htmlFor="deepseek-key">{stored ? '新密钥' : 'DeepSeek 密钥'}</label>
      <input id="deepseek-key" autoFocus type="password" autoComplete="off" spellCheck={false}
        value={draft} onChange={e => setDraft(e.target.value)} />
      <div className={styles.inline}><button className={styles.primary} disabled={!draft.trim()}>保存</button>
        <button type="button" className={styles.secondary} onClick={close}>取消</button>
        {stored && <button type="button" onClick={() => save('')}>移除密钥</button>}
      </div>
    </form>}</div>;
}
