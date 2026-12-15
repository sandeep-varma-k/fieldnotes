"use client";

export function ApproveToggle({ id, checked, action, disabled }: { id: string; checked: boolean; action: (fd: FormData) => Promise<void>; disabled?: boolean }) {
  return (
    <form action={action}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="to" value={checked ? "unapprove" : "approve"} />
      <label className="check">
        <input type="checkbox" defaultChecked={checked} disabled={disabled} onChange={(e) => e.currentTarget.form?.requestSubmit()} /> Approve
      </label>
    </form>
  );
}
