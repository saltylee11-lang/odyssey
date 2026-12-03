'use client';

import { useId, useState } from 'react';
import { asLunar, asSolar, dayLabel, firstLunarYear, lastLunarYear, lunarMonths, lunarYearLabel, monthLabel, type BirthdayCalendar } from '@/lib/calendar/lunar';
import styles from './birthdayField.module.css';

type Props = {
  value: string; calendar: BirthdayCalendar; today: string; onChange: (value: string) => void;
  onCalendar: (calendar: BirthdayCalendar) => void; locked?: boolean; busy?: boolean; label?: string; purpose?: 'birthday' | 'celebration';
};

export function BirthdayField({ value, calendar, today, onChange, onCalendar, locked, busy, label = '出生日期', purpose = 'birthday' }: Props) {
  const id = useId();
  return <fieldset className={styles.field} disabled={busy}>
    <legend>{label}</legend>
    <div className={styles.switcher} role="group" aria-label={purpose === 'birthday' ? '生日历法' : '庆祝日历法'}>
      {(['solar','lunar'] as const).map(type => <button key={type} type="button" aria-pressed={calendar === type}
        onClick={() => onCalendar(type)}>{type === 'lunar' ? '农历' : '公历'}</button>)}
    </div>
    {calendar === 'solar' ? <input id={id} aria-label={label} type="date" autoComplete={purpose === 'birthday' ? 'bday' : 'off'} required
      min="0001-01-01" max={today} value={value} disabled={locked} onChange={e => onChange(e.target.value)} /> :
      <LunarFields value={value} today={today} locked={locked} onChange={onChange} purpose={purpose} />}
  </fieldset>;
}

function LunarFields({ value, today, onChange, locked, purpose }: Pick<Props, 'value' | 'today' | 'onChange' | 'locked' | 'purpose'>) {
  const [choice, setChoice] = useState(() => asLunar(value) ?? {year: 0, month: 0, day: 0});
  const current = asLunar(today);
  const lastYear = current?.year ?? Math.min(lastLunarYear, Number(today.slice(0,4)));
  function monthsFor(year: number) {
    return lunarMonths(year).filter(m => m.start <= Date.parse(today));
  }
  function maxDay(year: number, month: number) {
    const m = monthsFor(year).find(m => m.month === month);
    return m ? Math.min(m.days, Math.floor((Date.parse(today) - m.start) / 86_400_000) + 1) : 0;
  }
  function choose(change: Partial<typeof choice>) {
    const next = { ...choice, ...change };
    if (!monthsFor(next.year).some(m => m.month === next.month)) next.month = 0;
    if (next.day > maxDay(next.year, next.month)) next.day = 0;
    setChoice(next);
    onChange(asSolar(next));
  }
  return <>
    <div className={styles.lunarFields}>
      <select required aria-label="农历年份" disabled={locked} value={choice.year || ''} onChange={e=>choose({year:Number(e.target.value)})}>
        <option value="" disabled>年份</option>{Array.from({length:lastYear-firstLunarYear+1},(_,i)=>lastYear-i).map(y=><option key={y} value={y}>{lunarYearLabel(y)}（{y}）</option>)}
      </select>
      <select required aria-label="农历月份" disabled={locked || !choice.year} value={choice.month || ''} onChange={e=>choose({month:Number(e.target.value)})}>
        <option value="" disabled>月份</option>{monthsFor(choice.year).map(m=><option key={m.month} value={m.month}>{monthLabel(m.month)}</option>)}
      </select>
      <select required aria-label="农历日期" disabled={locked || !choice.month} value={choice.day || ''} onChange={e=>choose({day:Number(e.target.value)})}>
        <option value="" disabled>日期</option>{Array.from({length:maxDay(choice.year,choice.month)},(_,i)=>i+1).map(d=><option key={d} value={d}>{dayLabel(d)}</option>)}
      </select>
    </div>
    {value && asLunar(value) && <small className={styles.hint}>对应公历 {value}</small>}
    {choice.month < 0 && <small className={styles.hint}>{purpose === 'birthday' ? '当年没有这个闰月时，在同名月份庆生。' : '按年重复时，遇到没有这个闰月的年份，在同名月份纪念。'}</small>}
    {value && !asLunar(value) && <small className={styles.hint}>农历可选年份为 {firstLunarYear} 至 {lastYear} 年。</small>}
  </>;
}
