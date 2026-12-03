import type { SupabaseClient } from "@supabase/supabase-js";
import { journalRows } from "./restore-journal";
import { presenceRows, type PresenceFile } from "./import-presence";

export type ImportRow = { id: string; user_id: string; day_number: number; created_at: string; content: string; summary: string; tags: string[] };
export type ImportPlan = { rows: ImportRow[]; total: number; presence: boolean; owner: string };
export type BackupOwner = { id: string; email: string; birthdate: string; journalOrigin?: string };

async function missingRows(db: SupabaseClient, rows: ImportRow[], presence: boolean, owner: string) {
  const missing: ImportRow[] = [];
  for (let i = 0; i < rows.length; i += 60) {
    const batch = rows.slice(i, i + 60);
    const ids = batch.map(r => r.id);
    const byId = await db.from('journal_entries').select('id').eq('user_id',owner).in('id',ids);
    if (byId.error) throw Error('暂时无法核对已有日记，请重试。');
    const known = new Set(byId.data.map(r => r.id));
    const contents = new Map<number, Set<string>>();
    if (presence) {
      let cursor: string | undefined;
      for (;;) {
        let query = db.from('journal_entries').select('id,day_number,content').eq('user_id',owner)
          .in('day_number',batch.map(r=>r.day_number)).order('id').limit(500);
        if (cursor) query = query.gt('id', cursor);
        const { data, error } = await query;
        if (error) throw Error('暂时无法核对打卡记录，请重试。');
        for (const row of data) {
          if (!contents.has(row.day_number)) contents.set(row.day_number,new Set());
          contents.get(row.day_number)!.add(row.content);
        }
        if (data.length < 500) break;
        cursor = data[data.length-1].id;
      }
    }
    for (const row of batch) {
      if (presence && contents.get(row.day_number)?.has(row.content)) continue;
      if (!known.has(row.id)) missing.push(row);
      else if (presence) throw Error('同一日期的打卡内容有变化，已保留原日记。');
    }
  }
  return missing;
}

export async function previewImport(db: SupabaseClient, data: Record<string, unknown>, profile: BackupOwner): Promise<ImportPlan> {
  const presence = data?.format === 'ibetter-presence-v1';
  const owner = { ...profile, birthdate: profile.journalOrigin ?? profile.birthdate };
  const rows = presence ? await presenceRows(data as unknown as PresenceFile,owner) : await journalRows(data,owner);
  const unique = new Map<string,ImportRow>();
  for (const row of rows) {
    const prior = unique.get(row.id);
    if (prior && prior.content !== row.content) throw Error('同一条记录出现了两个不同版本，请核对文件。');
    unique.set(row.id,row);
  }
  return { owner: profile.id, presence, total: rows.length, rows: await missingRows(db,[...unique.values()],presence,profile.id) };
}

export async function confirmImport(db: SupabaseClient, plan: ImportPlan) {
  const { data: { user } } = await db.auth.getUser();
  if (user?.id !== plan.owner) throw Error('账号已切换，请重新预览文件。');
  const pending = await missingRows(db,plan.rows,plan.presence,plan.owner);
  let added = 0;
  for (let i=0; i<pending.length; i+=60) {
    const batch = pending.slice(i,i+60);
    const { data, error } = await db.from('journal_entries').upsert(batch,{onConflict:'id',ignoreDuplicates:true}).select('id');
    if (error || !data) throw Error('导入中断，重新预览同一份文件即可继续。');
    added += data.length;
    if (data.length < batch.length && (await missingRows(db,batch,plan.presence,plan.owner)).length) throw Error('部分日记无法写入，请核对账号和备份。');
  }
  return added;
}
