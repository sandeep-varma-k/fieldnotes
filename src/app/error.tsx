"use client";

import { useEffect } from "react";

export default function ErrorPage({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  return (
    <main className="page">
      <h1>Something went wrong</h1>
      <p role="alert" className="msg msg--error">This page couldn't load. {error.digest ? `Reference: ${error.digest}` : ""}</p>
      <button type="button" className="btn" onClick={() => retry()}>Try again</button>
    </main>
  );
}
