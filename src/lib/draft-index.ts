import { dateOf } from "./journal-date";

export function draftKey(owner: string, guided: boolean) {
  return `odyssey:draft:${owner}:${guided ? "guided" : "journal"}:active`;
}

export function listDrafts(owner: string, birthday: string, offset: number, local: Storage, tab: Storage) {
  const drafts = [];
  const keys = new Set([...Object.keys(local), ...Object.keys(tab)]);
  for (const guided of [false, true]) {
    const prefix = draftKey(owner, guided) + ":";
    for (const key of keys) {
      if (!key.startsWith(prefix) || !/^-?\d+$/.test(key.slice(prefix.length))) continue;
      const day = Number(key.slice(prefix.length)) - offset;
      const date = dateOf(birthday, day);
      if (!date) continue;
      try {
        const data = JSON.parse(tab.getItem(key) ?? local.getItem(key) ?? "null");
        if (data?.content?.trim() || data?.reply?.trim() || data?.messages?.length || data?.moment)
          drafts.push({ day, date, guided });
      } catch { /* A damaged draft must not hide other dates. */ }
    }
  }
  return drafts.sort((a,b) => b.day - a.day);
}
