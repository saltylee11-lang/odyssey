"use server";

import { getReader, getSupabaseServer } from "@/lib/db";
import { cache } from "react";
import { shanghaiDate, journalDayOffset } from "@/lib/birthdate";
import { revalidatePath } from "next/cache";

import { asLunar, dateDisplay, type BirthdayCalendar, type DateDisplay } from "@/lib/calendar/lunar";
import { isAvatar } from "@/lib/avatar";

async function getUserId() {
  const supabase = await getSupabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("未登录");
  return user.id;
}

const readProfile = cache(async () => {
  const { db: supabase, user } = await getReader();
  if (!user) return null;

  const { data, error } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .single();

  if (error) throw new Error("资料暂时无法读取，请重试。");
  const transferred = user.user_metadata?.odyssey_trial_first_date;
  const first = String(data.earliest_birthdate ?? data.birthdate);
  const earliest = typeof transferred === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(transferred) && transferred < first ? transferred : first;
  return { id: String(data.id), name: String(data.name), birthdate: String(data.birthdate), email: user.email ?? "",
    birthdayCalendar: ((data.birthday_calendar ?? user.user_metadata?.birthday_calendar) === "lunar" ? "lunar" : "solar") as BirthdayCalendar,
    atlasDisplay: dateDisplay(user.user_metadata?.atlas_display),
    firstDay: 1 - journalDayOffset(String(data.birthdate), earliest),
    journalOrigin: String(data.journal_origin ?? data.birthdate),
    birthdateYear: typeof data.birthdate_change_year === "number" ? data.birthdate_change_year : null,
    birthdateUsed: Number(data.birthdate_change_count ?? 0),
    lastExport: typeof user.user_metadata?.odyssey_last_export === "string" ? user.user_metadata.odyssey_last_export as string : null,
    avatar: isAvatar(user.user_metadata?.odyssey_avatar) ? user.user_metadata.odyssey_avatar as string : null };
});

export async function getProfile() {
  return readProfile();
}

export async function saveAtlasDisplay(mode: DateDisplay) {
  if (!["solar","lunar","both"].includes(mode)) return { ok: false };
  const db = await getSupabaseServer();
  const { error } = await db.auth.updateUser({ data: { atlas_display: mode } });
  if (error) return { ok: false };
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function updateBirthdate(date: string, previous: string, calendar: BirthdayCalendar, previousCalendar: BirthdayCalendar) {
  if (!["solar","lunar"].includes(calendar) || (calendar === "lunar" && !asLunar(date))) {
    return { error: "请选择有效的农历出生日期。" } as const;
  }
  const today = shanghaiDate();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) ||
      new Date(date).toISOString().slice(0, 10) !== date || date > today || date < "0001-01-01") {
    return { error: "请选择有效的出生日期，最晚可选今天。" } as const;
  }
  const { db, user } = await getReader();
  if (!user) return { error: "请重新登录后再保存。" } as const;
  // Request the quota columns with the write, so an older database cannot accept an uncounted change.
  const { data, error } = await db.from("profiles").update({ birthdate: date, birthday_calendar: calendar })
    .eq("id", user.id).eq("birthdate", previous).eq("birthday_calendar", previousCalendar)
    .select("birthdate, birthdate_change_year, birthdate_change_count").maybeSingle();
  if (error) {
    if (error.message.includes("birthdate_limit_reached")) return { error: "今年的两次修改机会已用完。", refresh: true } as const;
    if (error.code === "42703" || error.code === "PGRST204") return { error: "当前账号库尚未启用生日修改，出生日期未更改。" } as const;
    return { error: "出生日期保存失败，请再试一次。" } as const;
  }
  if (!data) return { error: "出生日期已在其他页面更新，请核对后再修改。", refresh: true } as const;
  revalidatePath("/", "layout");
  return { date: String(data.birthdate), year: Number(data.birthdate_change_year), used: Number(data.birthdate_change_count) } as const;
}

export async function updateProfile(data: { name?: string }) {
  if (!data.name?.trim()) throw new Error("请输入昵称。");
  const userId = await getUserId();
  const supabase = await getSupabaseServer();
  const { error } = await supabase
    .from("profiles")
    .update({ name: data.name, updated_at: new Date().toISOString() })
    .eq("id", userId);

  if (error) throw new Error(error.message);
  revalidatePath("/settings");
  revalidatePath("/dashboard");
}

export async function saveAvatar(photo: string | null) {
  if (photo !== null && !isAvatar(photo)) throw new Error("头像格式不正确");
  const db = await getSupabaseServer();
  const { error } = await db.auth.updateUser({ data: { odyssey_avatar: photo } });
  if (error) throw new Error("头像保存失败");
  revalidatePath("/settings");
  revalidatePath("/dashboard");
}

export async function daysAlive(birthdate: string): Promise<number> {
  const birth = new Date(birthdate);
  const today = new Date();
  const diff = today.getTime() - birth.getTime();
  return Math.floor(diff / (1000 * 60 * 60 * 24)) + 1; // birth day = 1
}
