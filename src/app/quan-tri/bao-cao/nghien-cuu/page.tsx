import { ActionForm } from "@/app/quan-tri/action-form";
import { Area, Badge, Field, FRAMEWORKS, Pick, vnDate } from "@/components/fields";
import { ReportPage } from "@/components/report/parts";
import type { MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { getSessionUser, hasAnyRole } from "@/lib/auth";
import { decideExportAction, requestExportAction } from "@/lib/report/actions";
import type { ResearchExport } from "@/lib/report/types";
import { rpc } from "@/lib/rpc";

const TONE = { REQUESTED: "warn", APPROVED: "good", REJECTED: "bad" } as const;

export default async function Page() {
  const [{ t }, user, { data, error }] = await Promise.all([getT(), getSessionUser(), rpc<ResearchExport[]>("app_research_exports")]);
  return (
    <ReportPage href="/quan-tri/bao-cao/nghien-cuu" lead={t("rpt.resLead")}>
      <p className="card border-amber-200 bg-amber-50 text-sm text-amber-900">{t("rpt.resConsent")}</p>
      {error && <p className="card text-sm text-red-700">{error}</p>}
      {hasAnyRole(user, ["PRODUCT_OWNER", "PSYCHOMETRIC_LEAD", "EXAM_BOARD"]) && <details className="card"><summary className="cursor-pointer font-semibold">{t("rpt.resNew")}</summary>
        <ActionForm action={requestExportAction} submit={t("rpt.resSend")} className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field name="title" required label={t("rpt.resName")} /><Pick name="framework_code" label={t("rpt.framework")} empty={t("rpt.all")} options={FRAMEWORKS} />
          <Area className="sm:col-span-2" name="purpose" required maxLength={2000} label={t("rpt.resPurpose")} />
          <Field name="date_from" type="date" label={t("rpt.from")} /><Field name="date_to" type="date" label={t("rpt.to")} />
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="include_test" />{t("rpt.trial")}</label>
        </ActionForm></details>}
      {data?.length === 0 && <p className="card text-sm text-slate-500">{t("rpt.none")}</p>}
      {(data ?? []).map((x) => (
        <section key={x.id} className="card space-y-2 text-sm">
          <h2 className="flex flex-wrap items-center gap-2 text-base font-semibold">{x.title} <Badge tone={TONE[x.status]}>{t(`rpt.st${x.status}` as MessageKey)}</Badge>{x.framework_code && <Badge>{x.framework_code}</Badge>}</h2>
          <p className="whitespace-pre-wrap">{x.purpose}</p>
          <p className="text-slate-500">{t("rpt.resBy", { a: x.requested_by ?? "—", d: vnDate(x.requested_at) })}</p>
          {x.decision_note && <p className="text-slate-500">{t("rpt.resDecided", { a: x.decided_by ?? "—", n: x.decision_note })}</p>}
          {x.can_download && <p className="flex flex-wrap items-center gap-3"><a className="btn" href={`/quan-tri/bao-cao/nghien-cuu/tep?id=${x.id}`}>{t("rpt.resDown")}</a><span className="text-slate-500">{t("rpt.resUntil", { d: vnDate(x.expires_at), n: x.downloads })}</span></p>}
          {x.can_decide && <div className="grid gap-4 border-t border-slate-100 pt-3 sm:grid-cols-2">{([["1", "rpt.resOk"], ["0", "rpt.resNo"]] as const).map(([ok, label]) => (
            <ActionForm key={ok} action={decideExportAction} submit={t(label)} ghost={ok === "0"}><input type="hidden" name="id" value={x.id} /><input type="hidden" name="ok" value={ok} /><Field name="note" required label={t("rpt.resNote")} /></ActionForm>))}</div>}
        </section>
      ))}
    </ReportPage>
  );
}
