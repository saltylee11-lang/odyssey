'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { saveAtlasDisplay } from '@/actions/profile';
import { displayLabels, type DateDisplay } from '@/lib/calendar/lunar';
import { useToast } from '@/components/ui/Toast';
import { AppearanceSettings } from './AppearanceSettings';
import styles from './settings.module.css';

export function AtlasDateSettings({ display, onLocalSave }: { display: DateDisplay; onLocalSave?: (mode: DateDisplay) => void }) {
  const router = useRouter();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  async function choose(mode: DateDisplay) {
    if (busy) return;
    if (mode === display) { setOpen(false); return; }
    setBusy(true);
    try {
      if (onLocalSave) onLocalSave(mode);
      else {
        const result = await saveAtlasDisplay(mode);
        if (!result.ok) throw Error();
        router.refresh();
      }
      setOpen(false);
      toast('日期显示已保存', 'success');
    } catch { toast('日期显示保存失败，请重试。', 'error'); }
    finally { setBusy(false); }
  }
  return <section className={styles.section} aria-labelledby="display-preferences">
    <h2 id="display-preferences">显示偏好</h2><div className={styles.panel}>
      <AppearanceSettings />
      <div className={styles.dateControl}>
      <button type="button" className={styles.secondary} disabled={busy} aria-expanded={open}
        onClick={()=>setOpen(!open)}>日期显示</button>
      <span>{displayLabels[display]}</span></div>
      {open && <div className={styles.dateChoices} role="group" aria-label="日期显示">
        {(Object.keys(displayLabels) as DateDisplay[]).map(mode=><button type="button" key={mode} aria-pressed={mode===display}
          className={styles.secondary} disabled={busy} onClick={()=>choose(mode)}>{displayLabels[mode]}</button>)}
      </div>}
    </div></section>;
}
