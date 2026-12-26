import { hasAnyRole, requireRole } from "@/lib/auth";
import type { MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import type { UploadPolicy } from "@/lib/exam/practical";
import { vnTime } from "@/lib/ops/dates";
import { rpcError } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";
import { ActionForm } from "../action-form";
import { Modal } from "../modal";
import { ops } from "../ops";
import { checkFilesAction } from "./actions";

type Row = { path: string; code: string; seq: number | null; verdict: "BLOCKED" | "FLAGGED" | "CLEAN"; findings: { code: string; detail?: string }[]; changed: boolean | null; released_at: string | null; release_reason: string | null; released_by: string | null; at: string };
type Board = { policy: UploadPolicy; unchecked: string[]; checked: number; overdue: number; rows: Row[] };

export default async function Files() {
  const user = await requireRole(["EXAM_OPS", "EXAM_BOARD", "TECH_LEAD", "PRODUCT_OWNER"]);
  const [{ t, locale }, supabase] = await Promise.all([getT(), createUserClient()]);
  const { data, error } = await supabase.rpc("app_file_board");
  if (error) return <p className="card text-red-700">{rpcError(t, error)}</p>;
  const d = data as Board;
  return (
    <div className="space-y-5 text-sm">
      <div><h1 className="text-2xl font-bold">{t("pr.navFiles")}</h1><p className="mt-1 text-slate-600">{t("pr.filesLead")}</p><p className="mt-1 text-slate-600">{t(process.env.CLAMAV_HOST ? "pr.virusOn" : "pr.virus")}</p></div>
      <section className="card space-y-2">
        <p>{t("pr.checked", { n: d.checked })} · <b>{t("pr.unchecked", { n: d.unchecked.length })}</b>{d.overdue > 0 && <span className="text-amber-800"> · {t("pr.overdue", { n: d.overdue })}</span>}</p>
        {d.unchecked.length > 0 && hasAnyRole(user, ["EXAM_OPS", "EXAM_BOARD"]) && <ActionForm action={checkFilesAction} submit={t("pr.check")} ghost />}
      </section>
      <section className="card space-y-3">
        <h2 className="text-base font-semibold">{t("pr.held")}</h2>
        {!d.rows.length && <p className="text-slate-500">{t("wk.none")}</p>}
        {d.rows.map((r) => (
          <article key={r.path} className="space-y-1 border-t border-slate-100 pt-3 first:border-0 first:pt-0">
            <p><span className={`badge ${r.verdict === "BLOCKED" ? "!bg-red-100 !text-red-800" : "!bg-amber-100 !text-amber-800"}`}>{t(`pr.v.${r.verdict}`)}</span> <b className="break-all">{r.path.split("/").pop()?.replace(/^\d+-/, "")}</b> · {r.code}{r.seq ? ` · ${t("pr.task", { n: r.seq })}` : ""} · {vnTime(locale, r.at)}</p>
            <p>{r.findings.map((x) => t(`pf.f.${x.code}` as MessageKey)).join(" ")}{r.changed && <b className="text-red-700"> {t("pr.changed")}</b>}</p>
            {r.released_at ? <p className="text-slate-600">{t("pr.released", { why: r.release_reason ?? "", who: r.released_by ?? "" })}</p>
              : r.verdict === "BLOCKED" && hasAnyRole(user, ["EXAM_BOARD", "TECH_LEAD"]) && (
                <Modal label={t("pr.release")} title={t("pr.release")} danger>
                  <ActionForm action={ops.bind(null, "fileRelease")} submit={t("pr.release")}>
                    <input type="hidden" name="path" value={r.path} />
                    <textarea name="reason" required minLength={10} maxLength={1000} className="input min-h-20" aria-label={t("pr.releaseWhy")} placeholder={t("pr.releaseWhy")} />
                  </ActionForm>
                </Modal>
              )}
          </article>
        ))}
      </section>
      <section className="card space-y-3">
        <h2 className="text-base font-semibold">{t("pr.policy")}</h2>
        {hasAnyRole(user, ["EXAM_BOARD", "PRODUCT_OWNER"]) ? (
          <ActionForm action={ops.bind(null, "uploadPolicy")} submit={t("wk.save")}>
            <label className="block">{t("pr.maxMb")}<input name="mb" type="number" min={1} max={20} required defaultValue={d.policy.max_mb} className="input mt-1 max-w-32" /></label>
            <label className="block">{t("pr.exts")}<input name="exts" required defaultValue={d.policy.exts.join(", ")} className="input mt-1" /></label>
            <label className="block">{t("pr.keep")}<input name="months" type="number" min={1} max={120} required defaultValue={d.policy.retention_months} className="input mt-1 max-w-32" /></label>
          </ActionForm>
        ) : <p>{t("pf.hint", { exts: d.policy.exts.join(", "), mb: d.policy.max_mb })}</p>}
      </section>
    </div>
  );
}
