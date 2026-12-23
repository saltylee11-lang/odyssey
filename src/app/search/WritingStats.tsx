'use client';
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { addDays, addMonths, addWeeks, addYears, differenceInCalendarDays, differenceInCalendarMonths, differenceInCalendarYears, format, parseISO, startOfMonth, startOfWeek, startOfYear } from 'date-fns';
import { calendarLabel } from '@/lib/calendar/display';
import type { DateDisplay } from '@/lib/calendar/lunar';
import { useLocalDay } from '@/hooks/useLocalDay';
import styles from './atlas.module.css';

const daily = { advance: addDays, distance: differenceInCalendarDays, format: 'M月d日', average: '日均' };
function recentDecade(date: Date, today: Date) {
  const blocksBack = Math.floor(differenceInCalendarYears(today, date) / 10);
  return addYears(startOfYear(today), -9 - blocksBack * 10);
}
const periods = {
  week: { label: '周', start: (date: Date) => startOfWeek(date, { weekStartsOn: 1 }), move: addWeeks, unit: daily },
  month: { label: '月', start: (date: Date) => startOfMonth(date), move: addMonths, unit: daily },
  year: { label: '年', start: (date: Date) => startOfYear(date), move: addYears,
    unit: { advance: addMonths, distance: differenceInCalendarMonths, format: 'M月', average: '月均' } },
  decade: { label: '十年', start: recentDecade, move: (date: Date, step: number) => addYears(date, step * 10),
    unit: { advance: addYears, distance: differenceInCalendarYears, format: 'yyyy年', average: '年均' } },
} as const;
type Period = keyof typeof periods;

function periodRange(period: Period, start: Date, last: Date) {
  switch (period) {
    case 'decade': return format(start, 'yyyy') + '–' + format(last, 'yyyy年');
    case 'year': return format(start, 'yyyy年');
    case 'month': return format(start, 'yyyy年M月');
    case 'week': return format(start, 'yyyy.MM.dd') + ' — ' + format(last, start.getFullYear() === last.getFullYear() ? 'MM.dd' : 'yyyy.MM.dd');
  }
}

export function WritingStats({ days, display, notice }: { display: DateDisplay; days?: Record<string, number>; notice?: ReactNode }) {
  const today = useLocalDay();
  const [period, setPeriod] = useState<Period>('week');
  const [anchor, setAnchor] = useState('');
  const [point, setPoint] = useState<number | null>(null);
  const graph = useRef<HTMLDivElement>(null);
  const [width,setWidth] = useState(600);
  const ready = !!days && !!today;
  useLayoutEffect(()=>{
    const element = graph.current;
    if (!element) return;
    const observer = new ResizeObserver(([size])=>setWidth(Math.max(40,size.contentRect.width)));
    observer.observe(element);
    return ()=>observer.disconnect();
  },[ready]);
  const heading = <h3 id="nautical-miles">海里</h3>;
  if (!today || !days) return <section className={styles.stats} aria-labelledby="nautical-miles">
    <div className={styles.statsHeader}>{heading}</div>{notice}
  </section>;
  const date = parseISO(anchor || today);
  const { start: startOfPeriod, move, unit } = periods[period];
  const start = startOfPeriod(date, parseISO(today));
  const next = move(start, 1), last = addDays(next, -1);
  const length = unit.distance(next, start);
  const buckets = Array.from({length}, () => 0);
  const firstKey = format(start, 'yyyy-MM-dd'), nextKey = format(next, 'yyyy-MM-dd');
  for (const [key, count] of Object.entries(days)) {
    const day = key.length === 10 ? key : format(new Date(key), "yyyy-MM-dd");
    if (day < firstKey || day >= nextKey || (period === 'decade' && day > today)) continue;
    buckets[unit.distance(parseISO(day), start)] += count;
  }
  const future = (i: number) => format(unit.advance(start, i), 'yyyy-MM-dd') > today && !buckets[i];
  const total = buckets.reduce((a,b) => a+b, 0);
  const elapsed = buckets.filter((_,i) => !future(i)).length;
  const avg = total / Math.max(1, elapsed), max = Math.max(1,...buckets);
  const x = (i:number) => 10 + i * (width-20) / (length - 1), y = (n:number) => 125 - n / max * 103;
  function label(i: number) {
    const from = unit.advance(start, i), to = addDays(unit.advance(from, 1), -1);
    return calendarLabel(from, to, display, format(from, unit.format), true);
  }
  const range = periodRange(period, start, last);
  const navigationUnit = period === 'decade' ? '个十年' : periods[period].label;
  function jump(value: string) { setAnchor(value); setPoint(null); }
  return <section className={styles.stats} aria-labelledby="nautical-miles"><div className={styles.statsHeader}>{heading}
    <div className={styles.periods}>{(Object.keys(periods) as Period[]).map(p=><button key={p} aria-pressed={period===p} onClick={()=>{
      if (p === 'decade' && period !== p) setAnchor('');
      setPeriod(p); setPoint(null);
    }}>{periods[p].label}</button>)}</div></div>
    {notice}
    <div className={styles.statsRange}><button aria-label={'上一'+navigationUnit} onClick={()=>jump(format(move(start,-1),'yyyy-MM-dd'))}>‹</button>
      <span>{calendarLabel(start, last, display, range)}</span><button aria-label={'下一'+navigationUnit} disabled={nextKey>today} onClick={()=>jump(nextKey)}>›</button>
      {anchor && nextKey <= today && <button onClick={()=>jump('')}>{period === 'decade' ? '回到最近十年' : '回到本'+periods[period].label}</button>}</div>
    <div className={styles.statsNumbers}><span>{notice ? "已读字数" : "总字数"} <strong>{total.toLocaleString('zh-CN')}</strong></span>
      <span>{unit.average} {avg.toLocaleString('zh-CN',{maximumFractionDigits:1})} 字</span></div>
    <div ref={graph} className={styles.graph} tabIndex={0} role="slider" aria-label="字数走势，左右键查看" aria-valuemin={1} aria-valuemax={length} aria-valuenow={(point??0)+1}
      aria-valuetext={label(point??0)+'，'+(future(point??0)?'尚未到来':buckets[point??0]+' 字')}
      onKeyDown={e=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){e.preventDefault();setPoint(e.key==='Home'?0:e.key==='End'?length-1:Math.min(length-1,Math.max(0,(point??0)+(e.key==='ArrowLeft'?-1:1))));}}}
      onPointerMove={e=>{const r=e.currentTarget.getBoundingClientRect();setPoint(Math.max(0,Math.min(length-1,Math.round((e.clientX-r.left-10)/(r.width-20)*(length-1)))));}}>
      <svg viewBox={'0 0 '+width+' 140'} preserveAspectRatio="none" aria-hidden="true">
        <path d={'M10 125H'+(width-10)} stroke="var(--line)"/><path d={'M10 '+y(avg)+'H'+(width-10)} stroke="var(--inactive)" strokeDasharray="4 6"/>
        <polyline fill="none" stroke="var(--link)" strokeWidth="2" vectorEffect="non-scaling-stroke" points={buckets.flatMap((n,i)=>future(i)?[]:[x(i)+','+y(n)]).join(' ')}/>
        {buckets.map((n,i)=>!future(i)&&<circle key={i} cx={x(i)} cy={y(n)} r={point===i?5.5:3.5} fill={point===i?'var(--accent)':'#d7ae6b'} stroke="var(--ink)"/>)}
      </svg>
    </div><div className={styles.graphAxis}>{[0,Math.floor((length-1)/2),length-1].map(i=><span key={i}>{label(i)}</span>)}</div>
    <p className={styles.graphNote}>{point!==null ? label(point)+' · '+(future(point)?'尚未到来':buckets[point]+' 字') : total ? '虚线为本期平均值' : notice ? '仅统计已读取的日记' : '这段时间还没有写下文字'}</p>
  </section>;
}
