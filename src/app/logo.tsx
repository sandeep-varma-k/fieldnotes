import cfg from "@/lib/brand.json";

/** Brand mark: an "F" on a rounded tile. Colors come from the active brand's CSS variables. */
export function LogoMark({ size = 32 }: { size?: number }) {
  return (
    <svg className="logo__mark" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <rect width="32" height="32" rx="8" fill="var(--primary)" />
      <path d="M11 24V9h10M11 16h7" fill="none" stroke="var(--on-primary)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Wordmark({ size = 32, tagline = false }: { size?: number; tagline?: boolean }) {
  return (
    <span className="logo">
      <LogoMark size={size} />
      <span className="logo__text">
        <span className="logo__name">{cfg.name}</span>
        {tagline && <span className="logo__tag">{cfg.tagline}</span>}
      </span>
    </span>
  );
}
