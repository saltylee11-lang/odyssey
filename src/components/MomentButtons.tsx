import { moments, type Moment } from "@/lib/moments";

export function MomentButtons({ value, onChange, disabled }: {
  value?: Moment; onChange: (value?: Moment) => void; disabled?: boolean;
}) {
  return <span className="moment-buttons" role="group" aria-label="标记时刻">
    {(Object.keys(moments) as Moment[]).map(moment =>
      <button key={moment} type="button" disabled={disabled} data-tone={moment} aria-pressed={value === moment}
        onClick={() => onChange(value === moment ? undefined : moment)}>{moments[moment]}</button>
    )}
  </span>;
}

export function MomentLabel({ value }: { value?: Moment }) {
  return value ? <span className="moment-label">{moments[value]}</span> : null;
}
