import Link from "next/link";
import { ActionForm } from "@/app/quan-tri/action-form";
import { Badge, Field, vnDate } from "@/components/fields";
import { ReportPage } from "@/components/report/parts";
import type { MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { getSessionUser, hasAnyRole } from "@/lib/auth";
import { saveRuleAction, snoozeAlertAction } from "@/lib/report/actions";
import type { Alert } from "@/lib/report/types";
import { rpc } from "@/lib/rpc";

/** Where each alert is dealt with. */
const GO: Record<string, string> = {
  LEARN_MATCH: "/quan-tri/hoc-lieu/cau-hoi", RATING_OVERDUE: "/quan-tri/phan-cong", SIGN_WAIT: "/quan-tri/ket-luan", RATING_GAP: "/quan-tri/phan-cong", RATER_DRIFT: "/quan-tri/bao-cao/giam-khao", EMAIL_FAILED: "/quan-tri/dang-ky",
  PAYMENT_WAIT: "/quan-tri/thanh-toan", CONTRACT_EXPIRING: "/quan-tri/don-vi", CENTER_SIGNOFF: "/quan-tri/diem-thi", GUARDIAN_MISSING: "/quan-tri/ho-so-thi-sinh", ITEM_OVEREXPOSED: "/quan-tri/ngan-hang", INCIDENT_OPEN: "/quan-tri/giam-sat", SESSION_WARNINGS: "/quan-tri/bao-cao/an-ninh", PHOTO_OVERDUE: "/quan-tri/luu-tru-anh",
};
const TONE = { CRITICAL: "bad", WARNING: "warn", INFO: "plain" } as const;

export default async function Page() {
  const [{ t }, user, { data, error }] = await Promise.all([getT(), getSessionUser(), rpc<Alert[]>("app_data_alerts")]);
  const canSnooze = hasAnyRole(user, ["PRODUCT_OWNER", "TECH_LEAD", "EXAM_OPS", "EXAM_BOARD"]), canRule = hasAnyRole(user, ["PRODUCT_OWNER", "TECH_LEAD"]);
  return (
    <ReportPage href="/quan-tri/bao-cao/canh-bao" lead={t("rpt.alLead")}>
      {error && <p className="card text-sm text-red-700">{error}</p>}
      {(data ?? []).map((a) => (
        <section key={a.code} className="card space-y-2 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            {a.n > 0 && !a.snoozed_until ? <Badge tone={TONE[a.severity]}>{t(`rpt.sev${a.severity}` as MessageKey)}</Badge> : <Badge tone={a.enabled && !a.n ? "good" : "plain"}>{a.enabled ? (a.n ? t(`rpt.sev${a.severity}` as MessageKey) : t("rpt.alOk")) : t("rpt.alOff")}</Badge>}
            <h2 className="font-semibold">{t(`rpt.a.${a.code}` as MessageKey, { v: a.threshold })}</h2>
            {a.n > 0 && <span className="font-semibold tabular-nums">{t("rpt.alN", { n: a.n })}</span>}
          </div>
          {a.n > 0 && <p className="break-words text-slate-600">{a.samples.join(", ")}{a.n > a.samples.length && a.samples.length === 8 ? "…" : ""}</p>}
          {a.snoozed_until && <p className="text-slate-500">{t("rpt.alSnoozed", { d: vnDate(a.snoozed_until), n: a.snooze_note ?? "" })}</p>}
          <div className="flex flex-wrap items-start gap-3">
            {a.n > 0 && <Link className="btn-ghost" href={GO[a.code] ?? "/quan-tri"}>{t("rpt.alGo")}</Link>}
            {a.n > 0 && canSnooze && <details><summary className="btn-ghost cursor-pointer">{t("rpt.alSnooze")}</summary><ActionForm action={snoozeAlertAction} submit={t("rpt.alSnooze")} className="mt-3 space-y-3"><input type="hidden" name="code" value={a.code} /><Field name="days" type="number" min={1} max={30} defaultValue={3} label={t("rpt.alDays")} /><Field name="note" required label={t("rpt.alWhy")} /></ActionForm></details>}
            {canRule && <details><summary className="cursor-pointer py-2 text-slate-500">{t("rpt.alSet")}</summary><ActionForm action={saveRuleAction} submit={t("rpt.alSave")} ghost className="mt-3 space-y-3"><input type="hidden" name="code" value={a.code} /><Field name="threshold" required inputMode="decimal" defaultValue={a.threshold} label={t("rpt.alRule")} /><label className="flex items-center gap-2"><input type="checkbox" name="enabled" defaultChecked={a.enabled} />{t("rpt.alOn")}</label></ActionForm></details>}
          </div>
        </section>
      ))}
    </ReportPage>
  );
}
