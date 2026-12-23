"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import { attachNavLens } from "./navLens";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Brand } from "./Brand";

const items = [
  ["/dashboard", "此刻", "此刻", "M3 13h18M2 17q2-1.5 5 0t5 0 5 0 5 0M6 13a6 6 0 1 1 12 0M12 2v2M4 5l1.5 1.5M20 5l-1.5 1.5"],
  ["/journal/new", "航行日记", "写日记", "m14 6 4 4M5 19l1-5L17 3a2.83 2.83 0 0 1 4 4L10 18l-5 1ZM4 22h16"],
  ["/timeline", "时间轴", "时间轴", "M3 12h6m6 0h6M4 8v8m16-8v8M12 3v6m0 6v6M9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0"],
  ["/search", "航海图", "航海图", "M2 12a10 10 0 1 1 20 0 10 10 0 1 1-20 0Zm15-5-3 7-7 3 3-7Z"],
  ["/celebrations", "庆祝日", "庆祝日", "M7 2v4m10-4v4M3 9h18M5 4h14q2 0 2 2v13q0 2-2 2H5q-2 0-2-2V6q0-2 2-2Zm7 8 .9 2.1L15 15l-2.1.9L12 18l-.9-2.1L9 15l2.1-.9Z"],
  ["/settings", "设置", "设置", "M3 7h4m6 0h8M3 17h8m6 0h4M7 7a3 3 0 1 0 6 0 3 3 0 0 0-6 0m4 10a3 3 0 1 0 6 0 3 3 0 0 0-6 0"],
];

function TabFace({ item: [, label, short, icon] }: { item: string[] }) {
  return <>
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={icon} /></svg>
    <span className="long-label">{label}</span><span className="short-label">{short}</span>
  </>;
}

export function BottomNav() {
  const pathname = usePathname();
  const base = pathname === "/trial" || pathname.startsWith("/trial/") ? "/trial" : "";
  const path = pathname.slice(base.length) || "/dashboard";

  const current = items.findIndex(([href]) => path === href || path.startsWith(href + "/") ||
    (href === "/timeline" && path.startsWith("/journal/") && path !== "/journal/new"));
  const nav = useRef<HTMLElement>(null);
  const hasSelection = current >= 0;
  useEffect(() => {
    if (hasSelection && nav.current) return attachNavLens(nav.current);
  }, [hasSelection]);
  if (path === "/") return null;

  return <header className="app-bar">
    <div className="app-signature">
      <Link href={base+"/dashboard"} className="nav-brand" aria-label="Odyssey · 返回此刻"><Brand /></Link>
      {base && <Link className="local-badge" href="/trial/settings" aria-label="本机试用设置"><span>本机</span>试用</Link>}
    </div>
    <nav ref={nav} aria-label="日记本导航"
      style={{ "--tabs": items.length, "--selected": current } as CSSProperties}>
      {items.map((item, index) => (
        <Link key={item[0]} href={base + item[0]} draggable={false}
          aria-current={index === current ? (path === item[0] ? "page" : "location") : undefined}>
          <TabFace item={item} />
        </Link>
      ))}
      {hasSelection && <span className="nav-lens" aria-hidden="true">
        <span className="nav-optics">
          <span className="nav-glass">
            <span className="nav-reflection">
              {items.map(item => <span key={item[0]}><TabFace item={item} /></span>)}
            </span>
          </span>
        </span>
        <svg className="nav-filter" aria-hidden="true" width="0" height="0">
          <defs>
            <filter id="nav-refraction" x="0%" y="0%" width="100%" height="100%" colorInterpolationFilters="sRGB">
              <feImage preserveAspectRatio="none" result="curve" />
              <feDisplacementMap in="SourceGraphic" in2="curve" xChannelSelector="R" yChannelSelector="G" scale="10" />
            </filter>
          </defs>
        </svg>
      </span>}
    </nav>
  </header>;
}
