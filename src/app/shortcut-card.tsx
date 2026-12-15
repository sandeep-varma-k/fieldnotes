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
    <div className="shortcut" style={{ border: "1px solid #ddd", borderRadius: 8, padding: "0.75rem", display: "grid", gap: "0.4rem" }}>
      <a href={deep} onClick={onOpen} style={{ fontWeight: 600 }}>{label}</a>
      <small>{hint}</small>
      <div style={{ display: "flex", gap: "1rem", flexWrap: "wrap" }}>
        <a href={web} target="_blank" rel="noreferrer"><small>Open on web</small></a>
        <button type="button" onClick={copy}><small>Copy message</small></button>
      </div>
      {copied && <small role="status">Copied. Open Claude and paste.</small>}
    </div>
  );
}
