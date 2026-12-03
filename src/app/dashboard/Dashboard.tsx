import { Avatar } from "@/components/ui/Avatar";
import Link from "next/link";
import { DayNumber } from "./DayNumber";
import { EarthClock } from "./EarthClock";
import { ArrowUpRight } from "@/components/ui/ArrowUpRight";
import type { BirthdayCalendar, DateDisplay } from "@/lib/calendar/lunar";
import { momentOf } from "@/lib/moments";

export function Dashboard({ profile, entries, trial = false }: {
  trial?: boolean; profile: { name: string; birthdate: string; birthdayCalendar?: BirthdayCalendar; atlasDisplay: DateDisplay; hasBirthday?: boolean; avatar: string | null } | null;
  entries: { id: string; dayNumber: number; summary: string; content: string; tags: string[] }[] | null;
}) {
  const base = trial ? "/trial" : "";
  return (
    <main className="today-page">
      <header className="today-heading"><h1>当下</h1>{profile && <Link href={base+"/settings"} className="owner-link" aria-label={`打开 ${profile.name} 的个人设置`}><Avatar name={profile.name} photo={profile.avatar} /><span>{profile.name} 的日记本</span></Link>}</header>
      <section className="today-cover">
        <div className="today-text">
          <p className="day-label">{trial && !profile?.hasBirthday ? "这本试用日记，写到了" : "今天，是在地球漂泊的"}</p>
          {profile ? <DayNumber display={profile.atlasDisplay} trial={trial && !profile.hasBirthday} birthdate={profile.birthdate} birthdayCalendar={profile.birthdayCalendar} /> : <h2>第 <strong>…</strong> 天</h2>}
          <EarthClock />
          <div className="today-actions">
            <Link className="ink-button" href={base+"/journal/new"}>航海日志 <ArrowUpRight /></Link>
          </div>
        </div>
        <div className="today-photo" role="img" aria-label="月光下的小船" />
      </section>
      <section className="recent-section" aria-labelledby="recent-thoughts">
        <div className="section-heading"><h2 id="recent-thoughts">近期想法</h2><Link href={base+"/timeline"} prefetch={true}>打开时间轴 →</Link></div>
        {entries === null ? <p className="empty-recent" role="status">正在读取近期想法…</p> : entries.length ? entries.map(entry => (
          <Link className="entry-line" data-moment={momentOf(entry.tags)} key={entry.id} href={`${base}/journal/${entry.id}`}>
            <span className="entry-day">第 {entry.dayNumber} 天</span>
            <span className="entry-preview">{(entry.summary || entry.content).slice(0, 160)}</span><ArrowUpRight />
          </Link>
        )) : <p className="empty-recent">写好第一篇日记，就能在这里翻到它。</p>}
      </section>
    </main>
  );
}
