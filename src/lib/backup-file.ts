import { displayDay } from "./calendar/display";
import type { DateDisplay } from "./calendar/lunar";
import { format } from "date-fns";

export function downloadBackup(data: unknown) {
  const now = new Date();
  const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "odyssey-backup-" + format(now, "yyyy-MM-dd") + ".json";
  document.body.appendChild(link);
  try { link.click(); } finally { link.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000); }
  return now.toISOString();
}
export function backupDate(iso: string | null | undefined, display: DateDisplay) {
  if (!iso || !Number.isFinite(Date.parse(iso))) return "暂无导出记录";
  const date = new Date(iso);
  return "上次导出备份 · " + displayDay(date, display, date.getFullYear() === new Date().getFullYear() ? "M 月 d 日" : "yyyy 年 M 月 d 日");
}
