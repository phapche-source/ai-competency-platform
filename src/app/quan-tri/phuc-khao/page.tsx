import Link from "next/link";
import { appealAction } from "@/app/phuc-khao/actions";
import { hasAnyRole, requireRole } from "@/lib/auth";
import type { MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { APPEAL_VIEW } from "@/lib/ops/appeals";
import { vnTime } from "@/lib/ops/dates";
import { rpcError } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";
import { ActionForm } from "../action-form";
import type { Appeal } from "./shared";

export default async function AppealDesk() {
  const user = await requireRole(APPEAL_VIEW);
  const [{ t, locale }, supabase] = await Promise.all([getT(), createUserClient()]);
  const { data, error } = await supabase.rpc("app_appeal_console");
  // A rater with no appeal to review gets an empty list, not an error.
  const none = error?.message.includes("NO_ROLE");
  if (error && !none) return <p className="card text-red-700">{rpcError(t, error)}</p>;
  const { appeals, window_days, min_reason } = (none ? { appeals: [], window_days: 15, min_reason: 20 } : data) as { appeals: Appeal[]; window_days: number; min_reason: number };
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold">{t("wk.ap.title")}</h1>
        <p className="mt-1 text-sm text-slate-600">{t("wk.ap.lead")}</p>
      </div>
      {!appeals.length ? <p className="card text-slate-600">{t("wk.none")}</p> : (
        <div className="overflow-x-auto">
          <table className="tbl">
            <thead><tr><th>{t("wk.ap.candidate")}</th><th>{t("wk.ap.exam")}</th><th>{t("wk.ap.sent")}</th><th>{t("wk.ap.reviewer")}</th><th>{t("adm.status")}</th><th /></tr></thead>
            <tbody>{appeals.map((a) => (
              <tr key={a.id}>
                <td>{a.candidate ?? "—"}</td>
                <td>{t(`cx.ap.${a.part}` as MessageKey)} {a.level}<div className="text-xs text-slate-500">{a.code}{a.type === "INTEGRITY" ? ` · ${t("wk.nav.an")}` : ""}</div></td>
                <td>{vnTime(locale, a.submitted_at)}</td>
                <td>{a.reviewer_name ?? "—"}</td>
                <td><span className="badge">{t(`cx.ap.st.${a.status === "SUBMITTED" && a.received_at ? "RECEIVED" : a.status}` as MessageKey)}</span>{a.outcome && <div className="mt-1 text-xs">{t(`cx.ap.out.${a.outcome}` as MessageKey)}</div>}</td>
                <td><Link className="text-[var(--brand)] underline" href={`/quan-tri/phuc-khao/${a.id}`}>{t("wk.open")}</Link></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
      {hasAnyRole(user, ["EXAM_BOARD", "PRODUCT_OWNER"]) && (
        <details className="card text-sm">
          <summary className="cursor-pointer font-semibold">{t("wk.ap.settings")}</summary>
          <ActionForm action={appealAction.bind(null, "settings")} submit={t("wk.save")} className="mt-3 space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <label>{t("wk.ap.window")}<input name="days" type="number" min={1} max={90} required defaultValue={window_days} className="input mt-1" /></label>
              <label>{t("wk.ap.min")}<input name="min" type="number" min={10} max={500} required defaultValue={min_reason} className="input mt-1" /></label>
            </div>
          </ActionForm>
        </details>
      )}
    </div>
  );
}
