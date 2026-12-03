"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Brand } from "./Brand";

const items = [
  ["/dashboard", "当下"], ["/journal/new", "航海日志"], ["/timeline", "时间轴"],
  ["/search", "航海图"], ["/celebrations", "庆祝日"], ["/settings", "设置"],
];

export function BottomNav() {
  const pathname = usePathname();
  const base = pathname.startsWith("/trial/") ? "/trial" : "";
  const path = base ? pathname.slice(base.length) : pathname;
  if (path === "/") return null;
  return <header className="app-bar">
    <Link href={base+"/dashboard"} className="nav-brand" aria-label="奥德赛首页"><Brand /></Link>
    <nav aria-label="日记本导航">{items.map(([href, label]) => (
      <Link key={href} href={base+href} prefetch={href === "/dashboard" || href === "/timeline" ? true : href === "/search" ? false : undefined} aria-current={path === href ? "page" : path.startsWith(href + "/") ? "location" : undefined}>{label}</Link>
    ))}</nav>
  </header>;
}
