"use client";
import { useState } from "react";
import type { MessageKey } from "@/i18n/config";
import { useT } from "@/i18n/client";
import { ActionForm } from "../action-form";
import { bankStatusAction } from "./actions";
import type { BankStatus } from "./shared";

const NEXT: Record<BankStatus, BankStatus[]> = { DRAFT: ["REVIEW", "RETIRED"], REVIEW: ["ACTIVE", "REJECTED", "DRAFT"], ACTIVE: ["RETIRED"], REJECTED: ["DRAFT"], RETIRED: [] };

/** Moves questions or tasks between draft, review and approved. Approving own work is refused by the database and hidden here. */
export function MoveForm({ kind, ids, status, mine, canApprove }: { kind: "item" | "task"; ids: string[]; status: BankStatus; mine: boolean; canApprove: boolean }) {
  const { t } = useT();
  const steps = NEXT[status].filter((s) => (["ACTIVE", "REJECTED", "RETIRED"].includes(s) ? canApprove : true) && !(s === "ACTIVE" && mine));
  const [to, setTo] = useState("");
  if (!steps.length) return null;
  return (
    <ActionForm action={bankStatusAction} submit={t("desk.save")} ghost disabled={!to || !ids.length} className="flex flex-wrap items-center gap-2 text-sm">
      <input type="hidden" name="kind" value={kind} />
      {ids.map((id) => <input key={id} type="hidden" name="id" value={id} />)}
      <select name="to" required aria-label={t("nlm.status")} className="input !w-auto" value={to} onChange={(e) => setTo(e.target.value)}>
        <option value="" disabled>{t("nlm.status")}</option>
        {steps.map((s) => <option key={s} value={s}>{t(`nlm.move.${s}` as MessageKey)}</option>)}
      </select>
      <input name="note" className="input !w-72" placeholder={t(to === "REJECTED" ? "nlm.noteReq" : "nlm.note")} aria-label={t("nlm.note")} required={to === "REJECTED"} />
    </ActionForm>
  );
}

/** Tick boxes for one page of questions in the same state, moved together. */
export function BulkMove({ rows, status, canApprove }: { rows: { id: string; code: string; mine: boolean }[]; status: BankStatus; canApprove: boolean }) {
  const { t } = useT();
  const [on, setOn] = useState<string[]>([]);
  const picked = rows.filter((r) => on.includes(r.id));
  return (
    <div className="space-y-2 rounded-lg bg-slate-50 p-3 text-sm">
      <label className="flex items-center gap-2 font-medium"><input type="checkbox" checked={picked.length === rows.length} onChange={(e) => setOn(e.target.checked ? rows.map((r) => r.id) : [])} />{t("nlm.pickAll")}</label>
      <div className="flex flex-wrap gap-x-4 gap-y-1">{rows.map((r) => (
        <label key={r.id} className="flex items-center gap-1.5 font-mono text-xs"><input type="checkbox" checked={on.includes(r.id)} onChange={(e) => setOn((x) => (e.target.checked ? [...x, r.id] : x.filter((y) => y !== r.id)))} />{r.code}</label>
      ))}</div>
      <p className="text-slate-600">{t("nlm.picked")}: {picked.length}</p>
      <MoveForm kind="item" ids={picked.map((r) => r.id)} status={status} mine={picked.some((r) => r.mine)} canApprove={canApprove} />
    </div>
  );
}
