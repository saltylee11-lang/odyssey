import { addDays, format, parseISO } from 'date-fns';
import { createClient } from './auth/client';
import { readBinding, setBinding, type TrialBinding } from './trial-binding';
import { trialBackup, trialEntries, trialOwner, trialProfile } from './trial-journal';
import { readCelebrations } from './celebration-store';
import { trialVariantPrefix } from './trial-draft-copies';
import { journalKeyName } from './journal-key';

function trialDrafts(origin: string) {
  const rows: {written_on:string;guided:boolean;active:boolean;content:Record<string,unknown>}[] = [];
  const seen = new Set<string>();
  const add = (key:string,raw:string|null,active:boolean) => {
    const prefix = 'odyssey:draft:' + trialOwner + ':';
    if (!key.startsWith(prefix)) return;
    const match = /^(journal|guided):active:(-?\d+)$/.exec(key.slice(prefix.length));
    if (!match || !raw || seen.has(key + raw)) return;
    seen.add(key + raw);
    const content = JSON.parse(raw);
    if (typeof content.content !== 'string' || !Array.isArray(content.messages)) throw Error('有一份本地草稿未能读取。');
    rows.push({ written_on:format(addDays(parseISO(origin),Number(match[2])-1),'yyyy-MM-dd'),
      guided:match[1]==='guided',active,content });
  };
  for (const storage of [sessionStorage,localStorage]) {
    for (const key of Object.keys(storage)) {
      if (key.startsWith(trialVariantPrefix)) {
        const copy = JSON.parse(storage.getItem(key)!);
        add(copy.key,copy.raw,copy.active);
      } else if (key.startsWith('odyssey:draft:'+trialOwner+':')) {
        const end=key.lastIndexOf(':');
        add(key,storage.getItem(key),storage.getItem(key.slice(0,end))===key.slice(end+1));
      }
    }
  }
  return rows;
}

export async function transferTrial(expected: TrialBinding, account: string) {
  const synchronize = async () => {
    const binding=readBinding();
    if (!binding || binding.source !== expected.source) throw Error('本地试用已变更。');
    if (binding.phase === 'done') return;
    const db=createClient();
    const {data:{user},error:authError}=await db.auth.getUser();
    if (authError || user?.id !== account || user.email?.toLowerCase() !== binding.email ||
        user.user_metadata.odyssey_trial_source !== binding.source) throw Error('请使用本次注册的邮箱登录。');
    setBinding({...binding,phase:'syncing'});
    const profile=trialProfile();
    const book = {
      profile:{name:profile.name,birthdate:profile.birthdate,birthdayCalendar:profile.birthdayCalendar,
        atlasDisplay:profile.atlasDisplay,avatar:profile.avatar,lastExport:profile.lastExport},
      entries:trialBackup(trialEntries(profile.birthdate),profile.birthdate).entries,
      celebrations:await readCelebrations(trialOwner),drafts:trialDrafts(profile.journalOrigin),
    };
    const {data,error}=await db.rpc('finish_trial_registration',{notebook:binding.source,book});
    if (error || data !== true) throw Error('同步尚未完成。本地原件已保留，可以重试。');
    // The AI key belongs to this device and is deliberately excluded from the upload.
    const key=localStorage.getItem(journalKeyName(true));
    if (key && !localStorage.getItem(journalKeyName(false,account))) localStorage.setItem(journalKeyName(false,account),key);
    setBinding({...binding,phase:'done'});
  };
  if (navigator.locks) await navigator.locks.request('odyssey-trial-transfer',synchronize);
  else await synchronize();
}
