import { CopyEntryButton } from "@/components/ui/CopyEntryButton";
import { Avatar } from "@/components/ui/Avatar";
import Link from "next/link";
import { DayNumber } from "./DayNumber";
import { MomentInfo } from "./MomentInfo";
import { EarthClock } from "./EarthClock";
import { NotebookLinks, WriteLink } from "./NotebookLinks";
import { ArrowUpRight } from "@/components/ui/ArrowUpRight";
import type { BirthdayCalendar, DateDisplay } from "@/lib/calendar/lunar";
import { displayDay } from "@/lib/calendar/display";
import { momentOf, moments } from "@/lib/moments";
import { dateOf, journalDayLabel } from "@/lib/journal-date";
import { parseISO } from "date-fns";

export function Dashboard({ profile, entries, trial = false, revision }: {
  trial?: boolean;
  revision?: string;
  profile: { id:string; firstDay:number; journalOrigin:string; name: string; birthdate: string; birthdayCalendar?: BirthdayCalendar; atlasDisplay: DateDisplay; hasBirthday?: boolean; avatar: string | null } | null;
  entries: { id: string; dayNumber: number; summary: string; content: string; tags: string[] }[] | null;
}) {
  const base = trial ? "/trial" : "";
  return (
    <main className="today-page">
      <header className="today-heading">
        <h1>此刻</h1>
        {profile && <Link href={base+"/settings"} className="owner-link" aria-label={`打开 ${profile.name} 的个人设置`}><Avatar name={profile.name} photo={profile.avatar} /><span>{profile.name} 的日记本</span></Link>}
        <MomentInfo />
      </header>
      <section className="today-cover">
        <div className="today-text">
          <p className="day-label">{trial && !profile?.hasBirthday ? "这本日记的" : "今天，是在地球漂泊的"}</p>
          {profile ? <DayNumber display={profile.atlasDisplay} trial={trial && !profile.hasBirthday} birthdate={profile.birthdate} birthdayCalendar={profile.birthdayCalendar} /> : <h2>第 <strong>…</strong> 天</h2>}
          {profile && <WriteLink profile={profile} />}
        </div>
        <EarthClock />
      </section>
      {profile && revision && <NotebookLinks profile={profile} revision={revision}/>}
      <section className="recent-section" aria-labelledby="recent-thoughts">
        <div className="section-heading"><h2 id="recent-thoughts">最近写下的</h2><Link href={base+"/timeline"}>查看时间轴 <ArrowUpRight /></Link></div>
        {entries === null ? <p className="empty-recent" role="status">正在读取日记…</p> : entries.length ? entries.map(entry => {
          const date = profile && dateOf(profile.birthdate, entry.dayNumber);
          const moment = momentOf(entry.tags);
          return <div className="entry-line" key={entry.id}>
            <Link href={`${base}/journal/${entry.id}`}>
              <span className="entry-day">{date && profile && <time dateTime={date}>{displayDay(parseISO(date),profile.atlasDisplay,"yyyy.MM.dd")}</time>}
                <small>{journalDayLabel(entry.dayNumber)}</small></span>
              <span className="entry-preview">{moment && <i data-tone={moment} title={moments[moment]} aria-label={moments[moment]}/>}
                {(entry.summary || entry.content).trim().slice(0,180)}</span>
            </Link>
            <CopyEntryButton content={entry.content} />
          </div>;
        }) : <p className="empty-recent">第一篇日记会出现在这里。<Link href={base+"/journal/new"}>写下第一篇 <ArrowUpRight /></Link></p>}
      </section>
    </main>
  );
}
