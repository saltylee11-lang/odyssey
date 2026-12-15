"use server";

import { getReader, getSupabaseServer } from "@/lib/db";
import { revalidatePath } from "next/cache";
import { momentTags, type Moment } from "@/lib/moments";
import { differenceInCalendarDays, parseISO } from "date-fns";
import { journalDayOffset } from "@/lib/birthdate";
import { daysAlive, getProfile } from "./profile";

async function getUserId() {
  const supabase = await getSupabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("未登录");
  return user.id;
}


async function journalDates() {
  const profile = await getProfile();
  if (!profile) throw new Error("未登录");
  return { userId: profile.id, display: profile.atlasDisplay, birthdate: profile.birthdate, origin: profile.journalOrigin, offset: journalDayOffset(profile.birthdate, profile.journalOrigin) };
}

export async function createEntry(content: string, tags: string[], birthdate: string, dayNumberOverride?: number) {
  const { userId, origin } = await journalDates();
  const dayNumber = (dayNumberOverride ?? await daysAlive(birthdate)) + journalDayOffset(birthdate, origin);
  const supabase = await getSupabaseServer();
  const { data, error } = await supabase
    .from("journal_entries")
    .insert({
      user_id: userId,
      content,
      summary: "",
      tags,
      day_number: dayNumber,
    })
    .select("id")
    .single();

  if (error) throw new Error(error.message);
  revalidatePath("/dashboard");
  revalidatePath("/timeline");
  revalidatePath("/search");
  return data as { id: string };
}

export async function createEntryWithAI(
  content: string,
  tags: string[],
  birthdate: string,
  aiReply: string,
  summary: string,
  userReply?: string,
  dayNumberOverride?: number,
  transcript?: { role: string; content: string }[]
) {
  const { userId, origin } = await journalDates();
  const dayNumber = (dayNumberOverride ?? await daysAlive(birthdate)) + journalDayOffset(birthdate, origin);
  const supabase = await getSupabaseServer();
  const { data: entry, error } = await supabase
    .from("journal_entries")
    .insert({
      user_id: userId,
      content,
      summary,
      tags,
      day_number: dayNumber,
    })
    .select("id")
    .single();

  if (error) throw new Error(error.message);

  const id = (entry as { id: string }).id;
  const conversation = transcript ?? [
    { role: "assistant", content: aiReply },
    ...(userReply ? [{ role: "user", content: userReply }] : []),
  ];
  const messages = conversation.map((message, index) => ({
    entry_id: id, sequence: index + 1, role: message.role, content: message.content,
  }));
  const { error: messageError } = await supabase.from("ai_messages").insert(messages);

  revalidatePath("/dashboard");
  revalidatePath("/timeline");
  revalidatePath("/search");
  return { id, messagesSaved: !messageError };
}

export async function appendChatTurn(entryId: string, question: string, answer: string, sequence: number) {
  const userId = await getUserId();
  const supabase = await getSupabaseServer();

  // Verify ownership
  const { data: entry } = await supabase
    .from("journal_entries")
    .select("id")
    .eq("id", entryId)
    .eq("user_id", userId)
    .single();

  if (!entry) throw new Error("记录不存在");

  const { error } = await supabase
    .from("ai_messages")
    .insert([
      { entry_id: entryId, role: "user", content: question, sequence },
      { entry_id: entryId, role: "assistant", content: answer, sequence: sequence + 1 },
    ]);

  if (error) throw new Error(error.message);
  revalidatePath(`/journal/${entryId}`);
}

export async function updateEntryContent(entryId: string, content: string, moment?: Moment | null) {
  if (typeof content !== "string" || !content.trim()) throw new Error("请写下正文再保存。");
  const userId = await getUserId();
  const db = await getSupabaseServer();
  const patch: { content: string; tags?: string[] } = { content };
  if (moment !== undefined) {
    if (moment !== null && moment !== "gold" && moment !== "blue") throw Error("无效的时刻标记。");
    const { data, error } = await db.from("journal_entries").select("tags").eq("id",entryId).eq("user_id",userId).single();
    if (error || !data) throw Error("日记暂时无法读取。");
    patch.tags = momentTags(moment ?? undefined,data.tags ?? []);
  }
  const { error } = await db.from("journal_entries").update(patch)
    .eq("id", entryId).eq("user_id", userId).select("id").single();
  if (error) throw new Error("正文未能保存，请再试一次。");
  revalidatePath(`/journal/${entryId}`);
  revalidatePath("/dashboard");
  revalidatePath("/timeline");
  revalidatePath("/search");
}

export async function updateEntrySummary(entryId: string, summary: string) {
  const userId = await getUserId();
  const supabase = await getSupabaseServer();
  const { error } = await supabase
    .from("journal_entries")
    .update({ summary })
    .eq("id", entryId)
    .eq("user_id", userId).select("id").single();

  if (error) throw new Error(error.message);
  revalidatePath("/timeline");
  revalidatePath("/search");
  revalidatePath("/dashboard");
  revalidatePath(`/journal/${entryId}`);
}

// Imports write directly through the signed-in browser's Supabase client.
export async function refreshAfterImport() {
  await getUserId();
  revalidatePath("/dashboard");
  revalidatePath("/timeline");
  revalidatePath("/search");
  revalidatePath("/settings");
}

const entryFields = "id,user_id,content,summary,tags,day_number,created_at";

// Verify the owner first. Calendar conversion needs the profile, the database filter does not.
async function readerForEntries() {
  const { db, user } = await getReader();
  if (!user) throw new Error("未登录");
  return { db, userId: user.id };
}

export async function getEntries(limit = 20, offset = 0) {
  const { db, userId } = await readerForEntries();
  const [dates, { data, error }] = await Promise.all([
    journalDates(),
    db.from("journal_entries").select(entryFields).eq("user_id", userId)
      .order("created_at", { ascending: false }).range(offset, offset + limit - 1),
  ]);
  if (error) throw new Error(error.message);
  return (data ?? []).map(row => mapEntry(row, dates.offset, dates.birthdate));
}

export async function getAllEntries(backupBirthdate?: string) {
  const { db, userId } = await readerForEntries();
  function page(cursor?: string) {
    const query = db.from("journal_entries").select(entryFields).eq("user_id", userId).order("id").limit(500);
    return cursor ? query.gt("id", cursor) : query;
  }
  const [dates, first] = await Promise.all([journalDates(), page()]);
  const birthdate = backupBirthdate ?? dates.birthdate;
  const dayOffset = journalDayOffset(birthdate, dates.origin);
  const entries: ReturnType<typeof mapEntry>[] = [];
  let batch = first;
  for (;;) {
    if (batch.error) throw new Error(batch.error.message);
    const rows = batch.data;
    entries.push(...rows.map(row => mapEntry(row, dayOffset, birthdate)));
    if (rows.length < 500) break;
    batch = await page(rows[rows.length - 1].id);
  }
  return entries.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

export async function getEntry(id: string) {
  const { userId, offset: dayOffset, birthdate } = await journalDates();
  const supabase = await getSupabaseServer();
  const { data, error } = await supabase
    .from("journal_entries")
    .select("*")
    .eq("id", id)
    .eq("user_id", userId)
    .single();

  if (error) return null;
  return mapEntry(data, dayOffset, birthdate);
}

export async function getEntryWithMessages(id: string) {
  const { db, userId } = await readerForEntries();
  const [dates, { data: entry, error }] = await Promise.all([
    journalDates(),
    db.from("journal_entries")
      .select(`${entryFields},ai_messages(sequence,role,content)`)
      .eq("id", id).eq("user_id", userId)
      .order("sequence", { referencedTable: "ai_messages", ascending: true })
      .single(),
  ]);
  if (error && error.code !== "PGRST116") throw new Error("无法读取日记");
  if (!entry) return null;
  const { offset, birthdate, display } = dates;
  return { ...mapEntry(entry, offset, birthdate), birthdate, display, messages: entry.ai_messages ?? [] };
}

export async function deleteEntry(id: string) {
  const userId = await getUserId();
  const supabase = await getSupabaseServer();
  const { error } = await supabase
    .from("journal_entries")
    .delete()
    .eq("id", id)
    .eq("user_id", userId).select("id").single();

  if (error) throw new Error(error.message);
  revalidatePath("/dashboard");
  revalidatePath("/timeline");
  revalidatePath("/search");
}

export async function searchEntries(query: string, tags: string[] = [], page = 0) {
  if (!Number.isSafeInteger(page) || page < 0) throw Error("页码无效。");
  const start = page * 20;
  // PostgREST translates wildcards even in a quoted pattern. Match these literally.
  if (/[\\%*_]/.test(query)) {
    const term = query.toLowerCase();
    const entries = await getAllEntries();
    return entries.filter(entry =>
      (entry.content.toLowerCase().includes(term) || entry.summary?.toLowerCase().includes(term)) &&
      (!tags.length || tags.some(tag => entry.tags.includes(tag)))
    ).slice(start, start + 21);
  }
  const { userId, offset: dayOffset, birthdate } = await journalDates();
  const supabase = await getSupabaseServer();

  let q = supabase
    .from("journal_entries")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range(start, start + 20);

  if (query) {
    const pattern = `"%${query.replaceAll('"', '\\"')}%"`;
    q = q.or(`content.ilike.${pattern},summary.ilike.${pattern}`);
  }

  if (tags.length > 0) {
    q = q.overlaps("tags", tags);
  }

  const { data, error } = await q;

  if (error) throw new Error(error.message);
  return (data ?? []).map(row => mapEntry(row, dayOffset, birthdate));
}

// Map snake_case DB columns to camelCase for the frontend
function mapEntry(row: { id: string; user_id: string; content: string; summary: string; tags: string[] | null; day_number: number | null; created_at: string }, offset: number, birthdate: string) {
  return {
    id: row.id,
    userId: row.user_id,
    content: row.content,
    summary: row.summary,
    tags: row.tags ?? [],
    dayNumber: row.day_number == null ? differenceInCalendarDays(new Date(row.created_at), parseISO(birthdate)) + 1 : row.day_number - offset,
    createdAt: row.created_at,
  };
}
