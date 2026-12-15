'use client';
import { useEffect, useState } from 'react';
import { readBinding } from '@/lib/trial-binding';

export function TrialSync({source,owner,email}: {source:string;owner:string;email:string}) {
  const [text,setText] = useState('');
  const [failed,setFailed] = useState(false);
  const [attempt,retry] = useState(0);
  useEffect(() => {
    let live = true;
    async function run() {
      const local=readBinding();
      if (local?.source !== source || local.email !== email.toLowerCase()) {
        const { createClient } = await import('@/lib/auth/client');
        const {data,error}=await createClient().from('trial_registrations').select('completed_at').eq('user_id',owner).eq('source',source).maybeSingle();
        if (error) throw Error('暂时无法核对试用同步状态。');
        if (live && data && !data.completed_at) setText('请在原来写试用日记的浏览器登录这个账号，即可自动同步。');
        return;
      }
      if (local.phase === 'done') {
        if (sessionStorage.getItem('odyssey:transfer-notice:'+source)) {
          sessionStorage.removeItem('odyssey:transfer-notice:'+source);
          if (live) setText('试用日记已同步，可以继续写了。');
        }
        return;
      }
      if (live) setText('正在把本地日记同步到这个账号…');
      const { transferTrial } = await import('@/lib/trial-transfer');
      await transferTrial(local,owner);
      if (live) {
        sessionStorage.setItem('odyssey:transfer-notice:'+source,'1');
        window.location.replace('/dashboard');
      }
    }
    run().catch(e=>{if(live){setText(e instanceof Error?e.message:'同步中断，本地原件已保留。');setFailed(true);}});
    return ()=>{live=false;};
  },[attempt,email,owner,source]);
  useEffect(()=>{
    if (!failed) return;
    const online=()=>{setFailed(false);retry(n=>n+1);};
    window.addEventListener('online', online); return ()=>window.removeEventListener('online', online);
  },[failed]);
  if (!text) return null;
  return <aside className="trial-sync" role={failed?'alert':'status'}>{text} {failed && <button onClick={()=>{setFailed(false);retry(n=>n+1);}}>重试同步</button>}</aside>;
}
