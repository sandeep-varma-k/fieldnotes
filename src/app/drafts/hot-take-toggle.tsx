"use client";

export function HotTakeToggle({ id, checked, action }: { id: string; checked: boolean; action: (fd: FormData) => Promise<void> }) {
  return (
    <form action={action}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="to" value={checked ? "off" : "on"} />
      <label className="check" title="Publishes at the next open slot instead of waiting its turn">
        <input type="checkbox" defaultChecked={checked} onChange={(e) => e.currentTarget.form?.requestSubmit()} /> Hot take
      </label>
    </form>
  );
}
