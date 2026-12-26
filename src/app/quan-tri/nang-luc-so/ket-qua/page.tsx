import Link from "next/link";
import { hasAnyRole, requireRole } from "@/lib/auth";
import { dateLocale, type MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { examCall } from "@/lib/exam/theory";
import { nlsError } from "@/lib/nls/api";
import { ActionForm } from "../../action-form";
import { issueAction, revokeAction, signAction } from "../actions";
import { RESULT_VIEW, type ResultRow } from "../shared";

export default async function Results({ searchParams }: { searchParams: Promise<{ ct?: string }> }) {
  const user = await requireRole(RESULT_VIEW);
  const [{ ct }, { t, locale }] = await Promise.all([searchParams, getT()]);
  let rows: ResultRow[];
  try { rows = await examCall("ap_results_board", { p_program: ct || null }); } catch (e) { return <p className="card text-red-700">{await nlsError(e)}</p>; }
  const board = hasAnyRole(user, ["EXAM_BOARD"]);
  const canIssue = hasAnyRole(user, ["EXAM_BOARD", "PRODUCT_OWNER"]);
  const canReview = hasAnyRole(user, ["EXAM_OPS", "EXAM_BOARD", "PRODUCT_OWNER"]);
  const day = (d: string) => new Date(d).toLocaleDateString(dateLocale(locale), { timeZone: "Asia/Ho_Chi_Minh" });
  return (
    <div className="space-y-4 text-sm">
      <p className="text-slate-600">{t("nlm.rsLead")}</p>
      {!rows.length && <p className="card text-slate-500">{t("nlm.empty")}</p>}
      {rows.map((r) => (
        <section key={r.id} className="card space-y-3">
          <div className="flex flex-wrap items-center gap-2"><b className="min-w-0 flex-1 basis-52 text-base">{r.name ?? "—"}</b><span className="font-mono text-xs">{r.code}</span><span className="badge">{r.program}</span><span className="badge">{t(`nl.kind.${r.kind}` as MessageKey)}</span><span className="badge">{t(`nl.state.${r.state}` as MessageKey)}</span></div>
          <p className="text-slate-600">{[r.event, r.branch, day(r.at)].filter(Boolean).join(" · ")}</p>
          {r.result?.complete && r.state === "DONE" && (
            <p><b>{r.result.level ?? t("nlm.noLevel")}</b> · {t("nl.theory")} {r.result.theory}/{r.result.theory_max}{r.result.practical != null ? ` · ${t("nl.practical")} ${r.result.practical}/${r.result.practical_max}` : ""}
              {r.result.gates.map((g) => <span key={g.code} className={g.pass ? "text-emerald-800" : "text-red-700"}> · {g.code} {g.percent == null ? "—" : Math.round(g.percent)}/{g.min} {g.pass ? "✓" : "✗"}</span>)}</p>
          )}
          {r.kind !== "DIAGNOSTIC" && <p className="text-slate-600">{t("nlm.warn", { n: r.warnings })}, {t("nlm.photos", { n: r.photos, f: r.photos_flagged })}{canReview && <> · <Link className="text-[var(--brand)] underline" href={`/quan-tri/nang-luc-so/ket-qua/${r.id}`}>{t("nlm.supervision")}</Link></>}</p>}
          {r.kind === "CERTIFICATION" && r.state === "DONE" && (
            <div className="flex flex-wrap items-start gap-3">
              <span className="badge self-center">{t("nlm.signedN", { n: r.signed })}</span>
              {board && (r.signed_me ? <span className="self-center text-emerald-800">{t("nlm.signedMe")}</span> : <ActionForm action={signAction} submit={t("nlm.sign")} confirm={t("nlm.signAsk")}><input type="hidden" name="id" value={r.id} /></ActionForm>)}
              {r.credential ? <span className="self-center font-mono">{r.credential.code}{r.credential.status === "REVOKED" ? ` (${t("nl.revoked")})` : ""}</span>
                : canIssue && r.signed >= 2 && r.result?.level && <ActionForm action={issueAction} submit={t("nlm.issue")}><input type="hidden" name="id" value={r.id} /></ActionForm>}
              {board && r.credential?.status === "VALID" && <details><summary className="cursor-pointer py-2 text-red-700">{t("nlm.revoke")}</summary><ActionForm action={revokeAction} submit={t("nlm.revoke")} ghost confirm={`${t("nlm.revoke")}?`}><input type="hidden" name="code" value={r.credential.code} /><input name="reason" required minLength={5} className="input" placeholder={t("nlm.revokeWhy")} aria-label={t("nlm.revokeWhy")} /></ActionForm></details>}
            </div>
          )}
        </section>
      ))}
    </div>
  );
}
