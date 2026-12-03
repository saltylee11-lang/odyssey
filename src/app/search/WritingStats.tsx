'use client';
import { useLayoutEffect, useRef, useState } from 'react';
import { addDays, addMonths, addWeeks, addYears, differenceInCalendarDays, format, getDaysInMonth, parseISO, startOfMonth, startOfWeek, startOfYear } from 'date-fns';
import { calendarLabel } from '@/lib/calendar/display';
import type { DateDisplay } from '@/lib/calendar/lunar';
import { useLocalDay } from '@/hooks/useLocalDay';
import styles from './atlas.module.css';

const periods = { week: '周', month: '月', year: '年' } as const;
type Period = keyof typeof periods;
const monday = { weekStartsOn: 1 } as const;
export function WritingStats({ days, display }: { display: DateDisplay; days: Record<string, number> }) {
  const today = useLocalDay();
  const [period, setPeriod] = useState<Period>('week');
  const [anchor, setAnchor] = useState('');
  const [point, setPoint] = useState<number | null>(null);
  const graph = useRef<HTMLDivElement>(null);
  const [width,setWidth] = useState(600);
  useLayoutEffect(()=>{
    const element = graph.current;
    if (!element) return;
    const observer = new ResizeObserver(([size])=>setWidth(Math.max(40,size.contentRect.width)));
    observer.observe(element);
    return ()=>observer.disconnect();
  },[today]);
  if (!today) return null;
  const date = parseISO(anchor || today);
  const start = period === 'year' ? startOfYear(date) : period === 'month' ? startOfMonth(date) : startOfWeek(date, monday);
  const move = period === 'year' ? addYears : period === 'month' ? addMonths : addWeeks;
  const next = move(start, 1), last = addDays(next, -1);
  const length = period === 'year' ? 12 : period === 'month' ? getDaysInMonth(start) : 7;
  const buckets = Array.from({length}, () => 0);
  const firstKey = format(start, 'yyyy-MM-dd'), nextKey = format(next, 'yyyy-MM-dd');
  for (const [key, count] of Object.entries(days)) {
    const day = key.length === 10 ? key : format(new Date(key), "yyyy-MM-dd");
    if (day >= firstKey && day < nextKey) buckets[period === 'year' ? Number(day.slice(5,7)) - 1 : differenceInCalendarDays(parseISO(day), start)] += count;
  }
  const future = (i: number) => format((period === 'year' ? addMonths : addDays)(start, i), 'yyyy-MM-dd') > today && !buckets[i];
  const total = buckets.reduce((a,b) => a+b, 0);
  const elapsed = buckets.filter((_,i) => !future(i)).length;
  const avg = total / Math.max(1, elapsed), max = Math.max(1,...buckets);
  const x = (i:number) => 10 + i * (width-20) / (length - 1), y = (n:number) => 125 - n / max * 103;
  function label(i: number) {
    const from = (period === 'year' ? addMonths : addDays)(start, i);
    const to = period === 'year' ? addDays(addMonths(from, 1), -1) : from;
    return calendarLabel(from, to, display, period === 'year' ? (i+1)+'月' : format(from, 'M月d日'), true);
  }
  const range = period === 'year' ? format(start,'yyyy年') : period === 'month' ? format(start,'yyyy年M月') : format(start,'yyyy.MM.dd')+' — '+format(last, start.getFullYear() === last.getFullYear() ? 'MM.dd' : 'yyyy.MM.dd');
  function jump(value: string) { setAnchor(value); setPoint(null); }
  return <section className={styles.stats} aria-labelledby="nautical-miles"><div className={styles.statsHeader}><h3 id="nautical-miles">海里</h3>
    <div className={styles.periods}>{(Object.keys(periods) as Period[]).map(p=><button key={p} aria-pressed={period===p} onClick={()=>{setPeriod(p); setPoint(null);}}>{periods[p]}</button>)}</div></div>
    <div className={styles.statsRange}><button aria-label={'上一'+periods[period]} onClick={()=>jump(format(move(start,-1),'yyyy-MM-dd'))}>‹</button>
      <span>{calendarLabel(start, last, display, range)}</span><button aria-label={'下一'+periods[period]} disabled={nextKey>today} onClick={()=>jump(nextKey)}>›</button>
      {anchor && <button onClick={()=>jump('')}>回到本{periods[period]}</button>}</div>
    <div className={styles.statsNumbers}><span>总字数 <strong>{total.toLocaleString('zh-CN')}</strong></span>
      <span>{period==='year'?'月均':'日均'} {avg.toLocaleString('zh-CN',{maximumFractionDigits:1})} 字</span></div>
    <div ref={graph} className={styles.graph} tabIndex={0} role="slider" aria-label="字数走势，左右键查看" aria-valuemin={1} aria-valuemax={length} aria-valuenow={(point??0)+1}
      aria-valuetext={label(point??0)+'，'+(future(point??0)?'尚未到来':buckets[point??0]+' 字')}
      onKeyDown={e=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){e.preventDefault();setPoint(e.key==='Home'?0:e.key==='End'?length-1:Math.min(length-1,Math.max(0,(point??0)+(e.key==='ArrowLeft'?-1:1))));}}}
      onPointerMove={e=>{const r=e.currentTarget.getBoundingClientRect();setPoint(Math.max(0,Math.min(length-1,Math.round((e.clientX-r.left-10)/(r.width-20)*(length-1)))));}}>
      <svg viewBox={'0 0 '+width+' 140'} preserveAspectRatio="none" aria-hidden="true">
        <path d={'M10 125H'+(width-10)} stroke="#cbd6cd"/><path d={'M10 '+y(avg)+'H'+(width-10)} stroke="#9fae9e" strokeDasharray="4 6"/>
        <polyline fill="none" stroke="#36706e" strokeWidth="2" vectorEffect="non-scaling-stroke" points={buckets.flatMap((n,i)=>future(i)?[]:[x(i)+','+y(n)]).join(' ')}/>
        {buckets.map((n,i)=>!future(i)&&<circle key={i} cx={x(i)} cy={y(n)} r={point===i?5.5:3.5} fill={point===i?'#935922':'#d7ae6b'} stroke="#345551"/>)}
      </svg>
    </div><div className={styles.graphAxis}>{[0,Math.floor((length-1)/2),length-1].map(i=><span key={i}>{label(i)}</span>)}</div>
    <p className={styles.graphNote}>{point!==null ? label(point)+' · '+(future(point)?'尚未到来':buckets[point]+' 字') : total ? '虚线为本期平均值' : '这段时间还没有写下文字'}</p>
  </section>;
}
