"use client";
import { useRef } from "react";
import { ActionForm } from "@/app/quan-tri/action-form";
import { Area, FRAMEWORKS, Pick } from "@/components/fields";
import { useT } from "@/i18n/client";
import { saveRplAction } from "@/lib/learn/actions";
import { DOMAINS, LEVELS, type Entry, type RplCase } from "@/lib/learn/types";

export function RplForm({ entries, c }: { entries: Entry[]; c?: RplCase }) {
  const { t } = useT();
  const submit = useRef<HTMLInputElement>(null);
  const has = (d: string, e: string) => c?.evidence.some((x) => x.domain_code === d && x.entry_id === e);
  if (!entries.length) return <p className="text-sm text-slate-600">{t("ln.rplNeedPf")}</p>;
  return (
    <ActionForm action={saveRplAction} className="mt-3 space-y-4">
      <input type="hidden" name="id" value={c?.id ?? ""} /><input ref={submit} type="hidden" name="submit" defaultValue="0" />
      <div className="grid gap-4 sm:grid-cols-2">
        <Pick name="framework_code" label={t("ln.group")} options={FRAMEWORKS} defaultValue={c?.framework_code} />
        <Pick name="level_code" label={t("ln.rplLevel")} options={LEVELS} defaultValue={c?.level_code} />
      </div>
      <Area name="statement" rows={5} maxLength={4000} label={t("ln.rplStatement")} defaultValue={c?.statement ?? ""} />
      <fieldset className="overflow-x-auto text-sm">
        <legend className="font-medium text-slate-700">{t("ln.rplEvidence")}</legend>
        <table className="tbl"><thead><tr><th />{DOMAINS.map((d) => <th key={d.value}>{d.label}</th>)}</tr></thead>
          <tbody>{entries.map((e) => <tr key={e.id}><td>{e.title}</td>{DOMAINS.map((d) => <td key={d.value}><input type="checkbox" name={`ev:${d.value}:${e.id}`} aria-label={`${e.title}, ${d.label}`} defaultChecked={has(d.value, e.id)} /></td>)}</tr>)}</tbody></table>
      </fieldset>
      <div className="flex flex-wrap gap-3">
        <button className="btn-ghost" onClick={() => { submit.current!.value = "0"; }}>{t("ln.rplSave")}</button>
        <button className="btn" onClick={(e) => { submit.current!.value = "1"; if (!window.confirm(t("ln.rplSubmitAsk"))) e.preventDefault(); }}>{t("ln.rplSubmit")}</button>
      </div>
    </ActionForm>
  );
}
