"use server";

import { getReader, getSupabaseServer } from "@/lib/db";
import { revalidatePath } from "next/cache";
import { daysAlive } from "./profile";

async function getUserId() {
  const supabase = await getSupabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("未登录");
  return user.id;
}

export async function createEntry(content: string, tags: string[], birthdate: string, dayNumberOverride?: number) {
  const userId = await getUserId();
  const dayNumber = dayNumberOverride ?? await daysAlive(birthdate);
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
  const userId = await getUserId();
  const dayNumber = dayNumberOverride ?? await daysAlive(birthdate);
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

export async function updateEntryContent(entryId: string, content: string) {
  if (typeof content !== "string" || !content.trim()) throw new Error("请写下正文再保存。");
  const userId = await getUserId();
  const db = await getSupabaseServer();
  const { error } = await db.from("journal_entries").update({ content })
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
    .eq("user_id", userId);

  if (error) throw new Error(error.message);
  revalidatePath("/timeline");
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

export async function getEntries(limit = 20, offset = 0) {
  const { db, user } = await getReader();
  if (!user) throw new Error("未登录");
  const { data, error } = await db
    .from("journal_entries")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .range(offset, offset + limit - 1);

  if (error) throw new Error(error.message);
  return (data ?? []).map(mapEntry);
}

export async function getAllEntries() {
  const userId = await getUserId();
  const db = await getSupabaseServer();
  const entries: ReturnType<typeof mapEntry>[] = [];
  let cursor: string | undefined;
  while (true) {
    let query = db.from("journal_entries").select("*").eq("user_id", userId).order("id").limit(500);
    if (cursor) query = query.gt("id", cursor);
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    entries.push(...data.map(mapEntry));
    if (data.length < 500) break;
    cursor = data[data.length - 1].id;
  }
  return entries.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

export async function getEntry(id: string) {
  const userId = await getUserId();
  const supabase = await getSupabaseServer();
  const { data, error } = await supabase
    .from("journal_entries")
    .select("*")
    .eq("id", id)
    .eq("user_id", userId)
    .single();

  if (error) return null;
  return mapEntry(data);
}

export async function getEntryWithMessages(id: string) {
  const userId = await getUserId();
  const supabase = await getSupabaseServer();
  const { data: entry, error } = await supabase
    .from("journal_entries")
    .select("*")
    .eq("id", id)
    .eq("user_id", userId)
    .single();

  if (error && error.code !== "PGRST116") throw new Error("无法读取日记");
  if (!entry) return null;

  const { data: messages, error: messageError } = await supabase
    .from("ai_messages")
    .select("*")
    .eq("entry_id", id)
    .order("sequence", { ascending: true });

  if (messageError) throw new Error("无法读取对话");
  return { ...mapEntry(entry), messages: messages ?? [] };
}

export async function deleteEntry(id: string) {
  const userId = await getUserId();
  const supabase = await getSupabaseServer();
  const { error } = await supabase
    .from("journal_entries")
    .delete()
    .eq("id", id)
    .eq("user_id", userId);

  if (error) throw new Error(error.message);
  revalidatePath("/dashboard");
  revalidatePath("/timeline");
  revalidatePath("/search");
}

export async function searchEntries(query: string, tags: string[] = []) {
  // PostgREST translates wildcards even in a quoted pattern. Match these literally.
  if (/[\\%*_]/.test(query)) {
    const term = query.toLowerCase();
    const entries = await getAllEntries();
    return entries.filter(entry =>
      (entry.content.toLowerCase().includes(term) || entry.summary?.toLowerCase().includes(term)) &&
      (!tags.length || tags.some(tag => entry.tags.includes(tag)))
    ).slice(0, 20);
  }
  const userId = await getUserId();
  const supabase = await getSupabaseServer();

  let q = supabase
    .from("journal_entries")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(20);

  if (query) {
    const pattern = `"%${query.replaceAll('"', '\\"')}%"`;
    q = q.or(`content.ilike.${pattern},summary.ilike.${pattern}`);
  }

  if (tags.length > 0) {
    q = q.overlaps("tags", tags);
  }

  const { data, error } = await q;

  if (error) throw new Error(error.message);
  return (data ?? []).map(mapEntry);
}

// Map snake_case DB columns to camelCase for the frontend
function mapEntry(row: any) {
  return {
    id: row.id,
    userId: row.user_id,
    content: row.content,
    summary: row.summary,
    tags: row.tags ?? [],
    dayNumber: row.day_number,
    createdAt: row.created_at,
  };
}
