"use client";
import { useState, useTransition } from "react";
import { useT } from "@/i18n/client";
import { ActionForm } from "../action-form";
import { Modal } from "../modal";
import { boardConfirmAction, boardRequestAction } from "./actions";

type Action = "REVOKE" | "SUSPEND" | "REINSTATE" | "CORRECT";
const ALLOWED: Record<string, Action[]> = { active: ["CORRECT", "SUSPEND", "REVOKE"], suspended: ["REINSTATE", "CORRECT", "REVOKE"] };

export function CredentialActions({ id, code, holder, year, status }: { id: string; code: string; holder: string; year: number | null; status: string }) {
  const { t } = useT();
  return (
    <div className="flex flex-wrap gap-x-3 gap-y-1">
      {(ALLOWED[status] ?? []).map((a) => (
        <Modal key={a} label={t(`bd.act.${a}`)} title={`${t(`bd.act.${a}`)} · ${code}`} danger={a === "REVOKE"}>
          <p className="text-slate-600">{holder}{year ? ` · ${year}` : ""}</p>
          <ActionForm action={boardRequestAction} submit={t("bd.send")}>
            <input type="hidden" name="action" value={a} />
            <input type="hidden" name="target" value={id} />
            {a === "CORRECT" && (
              <div className="grid gap-3 sm:grid-cols-2">
                <label>{t("bd.newName")}<input name="holder_name" maxLength={120} defaultValue={holder} className="input mt-1" /></label>
                <label>{t("bd.newYear")}<input name="holder_year" inputMode="numeric" pattern="\d{4}" maxLength={4} defaultValue={year ?? ""} className="input mt-1" /></label>
              </div>
            )}
            <textarea name="reason" required minLength={10} maxLength={2000} className="input min-h-24" placeholder={t("bd.why")} aria-label={t("bd.why")} />
          </ActionForm>
        </Modal>
      ))}
    </div>
  );
}

export function ConfirmButtons({ id, mine }: { id: string; mine: boolean }) {
  const { t } = useT();
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const run = (accept: boolean) => start(async () => setErr((await boardConfirmAction(id, accept).catch(() => ({ error: t("common.error") }))).error ?? null));
  return (
    <div className="space-y-1">
      {mine && <p className="text-xs text-slate-500">{t("bd.mine")}</p>}
      <div className="flex gap-2">
        {!mine && <button className="btn !px-3 !py-1 text-xs" disabled={pending} onClick={() => run(true)}>{t("bd.accept")}</button>}
        <button className="btn-ghost !px-3 !py-1 text-xs" disabled={pending} onClick={() => run(false)}>{t(mine ? "bd.withdraw" : "bd.reject")}</button>
      </div>
      {err && <p className="text-xs text-red-700">{err}</p>}
    </div>
  );
}
