type PresenceEntry = { date: string; timestamp: string; content: string };
export type PresenceFile = { email: string; entries: PresenceEntry[] };

const DAY = 86_400_000;

async function presenceId(userId: string, date: string) {
  const input = new TextEncoder().encode(`Odyssey/iBetter/存在/${userId}/${date}`);
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", input)).slice(0, 16);
  bytes[6] = (bytes[6] & 15) | 128;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join("-");
}

export async function presenceRows(file: PresenceFile, owner: { id: string; email: string; birthdate: string }) {
  if (!owner.email || typeof file.email !== 'string' || owner.email.toLowerCase() !== file.email.toLowerCase()) throw Error("请切换到导入文件对应的 Odyssey 账号。");
  if (!Array.isArray(file.entries) || !file.entries.length) throw Error("文件里没有日记。");

  return Promise.all(file.entries.map(async ({ date, timestamp, content }) => {
    const day = Date.parse(date);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(day) || new Date(day).toISOString().slice(0,10) !== date
      || !Number.isFinite(Date.parse(timestamp)) || typeof content !== "string" || !content.trim()) {
      throw Error("文件包含无效的打卡日期，请检查原表。");
    }
    return { id: await presenceId(owner.id, date), user_id: owner.id, day_number: (day - Date.parse(owner.birthdate)) / DAY + 1,
      content, summary: "", tags: ["iBetter", "存在"], created_at: timestamp };
  }));
}
