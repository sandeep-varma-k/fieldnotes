"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { ApproveToggle } from "./approve-toggle";
import { HotTakeToggle } from "./hot-take-toggle";

export type ScheduledItem = { draftId: string; slotId: string | null; preview: string; meta: string; when: string; hotTake: boolean; locked: boolean };
type Action = (fd: FormData) => Promise<void>;

/** Drag a post onto another to swap their times; Up and Down buttons do the same for touch and keyboard. */
export function ScheduledList({ items, toggleApproval, toggleHotTake, swap }: { items: ScheduledItem[]; toggleApproval: Action; toggleHotTake: Action; swap: Action }) {
  const [dragging, setDragging] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const doSwap = (a: string, b: string) => {
    const fd = new FormData();
    fd.set("a", a); fd.set("b", b);
    setError(null);
    start(async () => { try { await swap(fd); } catch (e) { setError(e instanceof Error ? e.message : "Could not move"); } });
  };

  return (
    <div aria-busy={pending}>
      {error && <p role="alert">{error}</p>}
      {items.map((d, i) => {
        const movable = !!d.slotId && !d.locked;
        const prev = items[i - 1], next = items[i + 1];
        return (
          <article
            key={d.draftId}
            draggable={movable}
            onDragStart={() => d.slotId && setDragging(d.slotId)}
            onDragOver={(e) => movable && dragging && e.preventDefault()}
            onDrop={(e) => { e.preventDefault(); if (dragging && d.slotId && dragging !== d.slotId) doSwap(dragging, d.slotId); setDragging(null); }}
            onDragEnd={() => setDragging(null)}
            style={{ borderBottom: "1px solid #ddd", padding: "0.75rem 0", cursor: movable ? "grab" : "default", opacity: dragging === d.slotId ? 0.5 : 1 }}
          >
            <small>{d.meta} · <strong>{d.when}</strong></small>
            <p><Link href={`/drafts/${d.draftId}`}>{d.preview}</Link></p>
            <div style={{ display: "flex", gap: "1rem", alignItems: "center", flexWrap: "wrap" }}>
              <ApproveToggle id={d.draftId} checked action={toggleApproval} disabled={d.locked} />
              <HotTakeToggle id={d.draftId} checked={d.hotTake} action={toggleHotTake} />
              <button type="button" disabled={!movable || !prev?.slotId || prev.locked || pending} onClick={() => doSwap(d.slotId!, prev!.slotId!)}>Move up</button>
              <button type="button" disabled={!movable || !next?.slotId || next.locked || pending} onClick={() => doSwap(d.slotId!, next!.slotId!)}>Move down</button>
            </div>
          </article>
        );
      })}
    </div>
  );
}
