"use client";

import { useEffect, useState } from "react";

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

/** Registers the service worker once. Renders nothing. */
export function RegisterServiceWorker() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch((e) => console.error("Service worker registration failed", e));
  }, []);
  return null;
}

/**
 * Install button. Chrome, Edge and Android fire beforeinstallprompt, so we offer a real button.
 * iOS Safari has no such API, so it gets instructions instead. Hidden once installed.
 */
export function InstallApp() {
  const [evt, setEvt] = useState<InstallEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [ios, setIos] = useState(false);

  useEffect(() => {
    setInstalled(window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true);
    setIos(/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));
    const onPrompt = (e: Event) => { e.preventDefault(); setEvt(e as InstallEvent); };
    const onInstalled = () => { setInstalled(true); setEvt(null); };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (installed) return <p className="muted"><small>Installed. You're running Fieldnotes as an app.</small></p>;
  if (evt) {
    return (
      <button type="button" className="btn btn--primary" onClick={async () => { await evt.prompt(); await evt.userChoice; setEvt(null); }}>
        Install app
      </button>
    );
  }
  if (ios) return <p className="muted"><small>On iPhone or iPad: tap the Share button in Safari, then Add to Home Screen.</small></p>;
  return <p className="muted"><small>Use your browser's menu (Install app, or Add to Home Screen) to install Fieldnotes.</small></p>;
}
