import { assertTrialWritable } from './trial-binding';
import { journalRows } from './restore-journal';
import { presenceRows, type PresenceFile } from './import-presence';
import { notifyTrial, openTrial, trialEntries, trialOwner, type TrialEntry, type TrialMessage } from './trial-journal';
import type { ImportPlan, ImportRow } from './journal-import';

type LocalRow = ImportRow & Pick<TrialEntry, 'messages' | 'sourceAccount'>;
function missing(rows: LocalRow[], presence: boolean) {
  const entries = trialEntries(), byId = new Map(entries.map(e=>[e.id,e.content]));
  const byDay = new Set(entries.map(e=>JSON.stringify([e.dayNumber,e.content])));
  return rows.filter(row=>{
    if (byId.has(row.id)) {
      if (presence && byId.get(row.id) !== row.content) throw Error('同一日期的打卡内容有变化，已保留原日记。');
      return false;
    }
    return !presence || !byDay.has(JSON.stringify([row.day_number,row.content]));
  });
}

export async function previewTrialImport(file: Record<string,unknown>): Promise<ImportPlan> {
  if (!file || !Array.isArray(file.entries)) throw Error('请选择 Odyssey 备份或支持的打卡文件。');
  const account = file.profile as {id?: string; email?: string} | undefined;
  const presence = file.format === 'ibetter-presence-v1', portable = file.format === 'odyssey-trial-v1';
  // The user selected a file to open locally. Its owner is used only to check its internal consistency.
  const owner = {id: account?.id ?? trialOwner, email: account?.email ?? (typeof file.email === 'string' ? file.email : ''), birthdate:openTrial()};
  const rows = presence ? await presenceRows(file as unknown as PresenceFile,owner) : await journalRows(file,owner,true);
  const unique = new Map<string, LocalRow>();
  rows.forEach((row,index)=>{
    const entry = (file.entries as Record<string,unknown>[])[index];
    if (unique.has(row.id) && unique.get(row.id)?.content !== row.content) throw Error('同一条记录出现了两个版本，请核对文件。');
    const sourceAccount = portable ? entry.sourceAccount : account?.id;
    const messages = portable && Array.isArray(entry.messages) ? entry.messages : [];
    if (!messages.every(m=>m && (m.role==='assistant'||m.role==='user') && typeof m.content==='string')) throw Error('备份中的对话记录格式有误。');
    unique.set(row.id,{...row,sourceAccount:typeof sourceAccount==='string'?sourceAccount:undefined,messages:messages as TrialMessage[]});
  });
  return { owner:trialOwner, presence, total:rows.length, rows:missing([...unique.values()],presence) };
}

export async function confirmTrialImport(plan: ImportPlan) {
  const save = () => {
      assertTrialWritable();
    let added = 0;
    try {
      for (const row of missing(plan.rows,plan.presence)) {
        const e: TrialEntry = {id:row.id, content:row.content, summary:row.summary, tags:row.tags, dayNumber:row.day_number,
          createdAt:row.created_at, messages:row.messages, sourceAccount:row.sourceAccount};
        localStorage.setItem('odyssey:trial:entry:'+e.id, JSON.stringify(e));
        added++;
      }
    } catch (error) {
      if (error instanceof DOMException && error.name==='QuotaExceededError') throw Error('本机存储空间不足。已导入的日记已保留，腾出空间后可重新预览并继续。');
      throw error;
    } finally { if (added) notifyTrial(); }
    return added;
  };
  return navigator.locks ? navigator.locks.request('odyssey:trial:import',save) : save();
}
