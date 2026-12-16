import type { Metadata } from "next";

export const metadata: Metadata = { title: "Offline" };

// Served by the service worker when a page can't be reached. Static and public (see proxy.ts).
export default function OfflinePage() {
  return (
    <main className="page">
      <h1>You're offline</h1>
      <p className="muted">Fieldnotes needs a connection to load your entries and drafts. Check your network, then reload.</p>
    </main>
  );
}
