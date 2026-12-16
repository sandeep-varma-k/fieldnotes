"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Wordmark } from "./logo";

const ICONS: Record<string, ReactNode> = {
  home: <path d="M4 11.5 12 5l8 6.5V19a1 1 0 0 1-1 1h-4v-5H9v5H5a1 1 0 0 1-1-1z" />,
  entries: <><path d="M6 4h12v16H6z" /><path d="M9 9h6M9 13h6M9 17h3" /></>,
  drafts: <><path d="M4 20h4L19 9l-4-4L4 16z" /><path d="m13.5 6.5 4 4" /></>,
  digest: <><path d="M5 5h14v14H5z" /><path d="M8 9h8M8 12h8M8 15h5" /></>,
  sources: <><path d="M5 19a1 1 0 1 0 0 .01" /><path d="M5 12a7 7 0 0 1 7 7M5 5a14 14 0 0 1 14 14" /></>,
  aliases: <><circle cx="9" cy="9" r="3" /><path d="M3.5 19a5.5 5.5 0 0 1 11 0M16 6.5a3 3 0 0 1 0 5.5M18 19a5 5 0 0 0-2.5-4.3" /></>,
  settings: <><circle cx="12" cy="12" r="3" /><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1" /></>,
  invites: <><path d="M4 7h16v11H4z" /><path d="m4 8 8 6 8-6" /></>,
  more: <><circle cx="6" cy="12" r="1.2" /><circle cx="12" cy="12" r="1.2" /><circle cx="18" cy="12" r="1.2" /></>,
};
const Icon = ({ name }: { name: string }) => (
  <svg className="nav__icon" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">{ICONS[name]}</svg>
);

type Item = { href: string; label: string; icon: string };
const MAIN: Item[] = [
  { href: "/", label: "Home", icon: "home" },
  { href: "/drafts", label: "Drafts", icon: "drafts" },
  { href: "/digest", label: "Digest", icon: "digest" },
  { href: "/entries", label: "Entries", icon: "entries" },
];
const MORE: Item[] = [
  { href: "/sources", label: "Sources", icon: "sources" },
  { href: "/aliases", label: "Aliases", icon: "aliases" },
  { href: "/invites", label: "Invites", icon: "invites" },
  { href: "/settings", label: "Settings", icon: "settings" },
];

/**
 * Below 48rem: a top brand bar and a thumb-reach bottom tab bar (four tabs plus More).
 * From 48rem: a fixed sidebar with every page. Hidden on /login.
 */
export function Nav() {
  const pathname = usePathname();
  const [more, setMore] = useState(false);

  useEffect(() => setMore(false), [pathname]);
  useEffect(() => {
    if (!more) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setMore(false); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [more]);

  if (pathname === "/login") return null;
  const isCurrent = (href: string) => (href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/"));
  const moreCurrent = MORE.some((i) => isCurrent(i.href));

  const link = (i: Item) => (
    <Link key={i.href} href={i.href} className="nav__link" aria-current={isCurrent(i.href) ? "page" : undefined}>
      <Icon name={i.icon} />
      <span>{i.label}</span>
    </Link>
  );

  return (
    <>
      <header className="appbar"><Link href="/" aria-label="Fieldnotes home"><Wordmark size={28} /></Link></header>

      <nav className="appnav" aria-label="Main">
        <Link href="/" className="appnav__brand" aria-label="Fieldnotes home"><Wordmark size={36} tagline /></Link>
        <div className="appnav__items">
          {MAIN.map(link)}
          <div className="appnav__wide-only">{MORE.map(link)}</div>
          <button type="button" className="nav__link nav__more-btn" aria-expanded={more} aria-controls="more-menu" aria-current={moreCurrent && !more ? "page" : undefined} onClick={() => setMore((v) => !v)}>
            <Icon name="more" />
            <span>More</span>
          </button>
        </div>
      </nav>

      {more && <button type="button" className="sheet-backdrop" aria-label="Close menu" onClick={() => setMore(false)} />}
      <div id="more-menu" className="sheet" hidden={!more}>{MORE.map(link)}</div>
    </>
  );
}
