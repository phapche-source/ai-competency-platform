"use client";
/** Ticks or clears every row checkbox that belongs to a form. */
export function SelectAll({ form, label }: { form: string; label: string }) {
  return (
    <label className="flex items-center gap-2"><input type="checkbox" onChange={(e) => document.querySelectorAll<HTMLInputElement>(`input[type=checkbox][name=ids][form="${form}"]`).forEach((x) => { x.checked = e.target.checked; })} />{label}</label>
  );
}
