"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

const LINKS = [
  { href: "/", label: "Home" },
  { href: "/entries", label: "Entries" },
  { href: "/drafts", label: "Drafts" },
  { href: "/digest", label: "Digest" },
  { href: "/sources", label: "Sources" },
  { href: "/aliases", label: "Aliases" },
  { href: "/invites", label: "Invites" },
  { href: "/settings", label: "Settings" },
];

export function Nav() {
  const pathname = usePathname();
  const ref = useRef<HTMLElement>(null);
  // The nav scrolls sideways on narrow screens; keep the current page in view.
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>("[aria-current=page]")?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [pathname]);
  return (
    <nav ref={ref} className="nav" aria-label="Main">
      {LINKS.map((l) => {
        const current = l.href === "/" ? pathname === "/" : pathname === l.href || pathname.startsWith(l.href + "/");
        return (
          <Link key={l.href} href={l.href} className="nav__link" aria-current={current ? "page" : undefined}>
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}
