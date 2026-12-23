"use client";

import { useState, useSyncExternalStore, type CSSProperties } from "react";
import { defaults, snapshot, serverSnapshot, subscribe, setAppearance, type Appearance } from "@/lib/appearance";
import styles from "./appearance.module.css";

const modes = [["light", "日间"], ["dark", "夜间"], ["system", "跟随系统"]] as const;

function ModeIcon({ mode }: { mode: Appearance["mode"] }) {
  return <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true" fill="none"
    stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
    {mode === "light" ? <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4 19 5"/>
    </> : mode === "dark" ? <path d="M20.6 14A9 9 0 0 1 10 3.4 9 9 0 1 0 20.6 14Z"/> : <>
      <circle cx="12" cy="12" r="9" /><path d="M12 3a9 9 0 0 1 0 18Z" fill="currentColor" stroke="none"/>
    </>}
  </svg>;
}

export function AppearanceSettings() {
  const settings: Appearance = JSON.parse(useSyncExternalStore(subscribe, snapshot, serverSnapshot));
  const [temporary, setTemporary] = useState(false);
  function change(values: Partial<Appearance>) {
    setTemporary(!setAppearance(values));
  }
  return <div className={styles.appearance}>
    <div className={styles.modes} role="group" aria-label="外观">
      {modes.map(([mode, label]) => <button type="button" key={mode} aria-pressed={settings.mode === mode}
        onClick={() => change({ mode })}><ModeIcon mode={mode}/>{label}</button>)}
    </div>
    <label className={styles.range}>
      <span>玻璃透明度</span><span className={styles.value}>{Math.round(settings.transparency)}%</span>
      <input type="range" min="0" max="100" step="any" value={settings.transparency} aria-label="玻璃透明度"
        aria-valuetext={Math.round(settings.transparency) + "%"} style={{"--fill": settings.transparency+"%"} as CSSProperties}
        onChange={e => change({transparency: e.currentTarget.valueAsNumber})} />
    </label>
    <label className={styles.range}>
      <span>字体大小</span><span className={styles.value}>{settings.size}%</span>
      <input type="range" min="90" max="130" step="1" value={settings.size} aria-label="字体大小"
        aria-valuetext={settings.size + "%"} style={{"--fill": (settings.size-90)*2.5+"%"} as CSSProperties}
        onChange={e => change({size: e.currentTarget.valueAsNumber})} />
    </label>
    <button type="button" role="switch" aria-checked={settings.bold} className={styles.toggle}
      onClick={()=>change({bold: !settings.bold})}>加粗文字<span aria-hidden="true"/></button>
    <div className={styles.foot}>
      <span role="status">{temporary ? "浏览器未能保存，仅本页生效" : "外观保存在本机"}</span>
      <button type="button" onClick={()=>change(defaults)}>恢复默认外观</button>
    </div>
  </div>;
}
