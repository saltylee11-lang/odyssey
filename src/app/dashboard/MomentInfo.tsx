"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./momentInfo.module.css";

export function MomentInfo() {
  const root = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"closed" | "peek" | "pinned">("closed");
  const open = state !== "closed";

  useEffect(() => {
    if (!open) return;
    function outside(e: PointerEvent) {
      if (e.target instanceof Node && !root.current?.contains(e.target)) setState("closed");
    }
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape") setState("closed");
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  return <div ref={root} className={styles.info}
    onPointerEnter={e => { if (e.pointerType === "mouse" && !open) setState("peek"); }}
    onPointerLeave={() => { if (state === "peek" && !root.current?.matches(":focus-within")) setState("closed"); }}>
    <button type="button" className={styles.button} aria-label="关于此刻" aria-expanded={open}
      aria-controls="moment-verse" aria-describedby={open ? "moment-verse" : undefined}
      onFocus={e => { if (e.currentTarget.matches(":focus-visible")) setState("peek"); }}
      onBlur={() => setState("closed")}
      onClick={() => setState(state === "pinned" ? "closed" : "pinned")}>
      <svg viewBox="0 0 24 24" width="22" height="22" fill="none" aria-hidden="true">
        <circle cx="12" cy="12" r="9.35" stroke="currentColor" strokeWidth="1.45" />
        <circle cx="12" cy="7.45" r="1.15" fill="currentColor" />
        <path d="M12 11v5.8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    </button>
    <div id="moment-verse" className={styles.verse} role="tooltip" hidden={!open}>
      <p>你花了138亿年，才抵达此刻。<br />此刻也花了138亿年，才抵达你。</p>
      <p>所以，你与生命中的每一个瞬间，<br />都是天造地设的一对。</p>
    </div>
  </div>;
}
