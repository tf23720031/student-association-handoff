"use client";

import { usePathname } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { logout } from "@/app/login/actions";

export function AppHeader({ name, role, authenticated }: { name: string; role: string; authenticated: boolean }) {
  const pathname = usePathname();
  const active = (href: string) => pathname === href || pathname.startsWith(`${href}/`);
  return (
    <header className="app-header">
      <Link href="/activities" className="brand-lockup">
        <Image src="/images/winged-cat-heart-logo-deep-rose.png" alt="深粉色抱心飛天貓手繪標誌" width={58} height={58} priority />
        <span className="brand-copy"><strong>NCUE IM</strong><small>STUDENT<br />ASSOCIATION</small></span>
      </Link>
      <nav aria-label="主要導覽">
        <Link href="/dashboard" className={active("/dashboard") ? "is-active" : ""}>活動總覽</Link>
        <Link href="/calendar" className={active("/calendar") ? "is-active" : ""}>共同月曆</Link>
        <Link href="/announcements" className={active("/announcements") ? "is-active" : ""}>公告欄</Link>
        <Link href="/activities" className={active("/activities") ? "is-active" : ""}>本屆工作</Link>
        <Link href="/history" className={active("/history") ? "is-active" : ""}>交接紀錄</Link>
        {authenticated && role === "admin" && <Link href="/members" className={active("/members") ? "is-active" : ""}>成員管理</Link>}
      </nav>
      <div className="account">
        {authenticated ? <>
          <span><b>{name}</b><small>{role === "admin" ? "管理者" : "一般成員"}</small></span>
          <form action={logout}><button className="logout-action" type="submit" aria-label="登出">登出</button></form>
        </> : <Link className="button ghost" href="/login">登入以編輯</Link>}
      </div>
    </header>
  );
}
