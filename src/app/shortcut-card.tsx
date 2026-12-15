"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Fallback order: the claude:// link, then https://claude.ai/new?q=, then copy the message.
 * All three are real controls, so it works without JavaScript; the script only automates
 * step 1 to 2 when the claude:// link visibly did nothing. Best-effort and untested on iPhone.
 */
export function ShortcutCard({ label, hint, message, deep, web }: { label: string; hint: string; message: string; deep: string; web: string }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const cancel = () => { if (timer.current) { clearTimeout(timer.current); timer.current = null; } };
    const onHide = () => { if (document.visibilityState === "hidden") cancel(); };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("blur", cancel);
    window.addEventListener("pagehide", cancel);
    return () => { cancel(); document.removeEventListener("visibilitychange", onHide); window.removeEventListener("blur", cancel); window.removeEventListener("pagehide", cancel); };
  }, []);

  const onOpen = () => {
    // If the app did not take focus shortly after, try the web link.
    timer.current = setTimeout(() => { window.open(web, "_blank", "noopener"); }, 1500);
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      setTimeout(() => setCopied(false), 4000);
    } catch {
      setCopied(false);
      window.prompt("Copy this message, then open Claude and paste it:", message);
    }
  };

  return (
    <div className="shortcut card card--shortcut">
      <div className="card__title"><a href={deep} onClick={onOpen}>{label}</a></div>
      <small className="muted">{hint}</small>
      <div className="row">
        <a href={web} target="_blank" rel="noreferrer" className="btn btn--sm">Open on web</a>
        <button type="button" className="btn--sm" onClick={copy}>Copy message</button>
      </div>
      {copied && <small role="status" className="msg msg--ok">Copied. Open Claude and paste.</small>}
    </div>
  );
}
