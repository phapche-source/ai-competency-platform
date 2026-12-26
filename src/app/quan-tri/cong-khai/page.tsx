import Link from "next/link";
import { ActionForm } from "@/app/quan-tri/action-form";
import { Area, Badge, Field, FRAMEWORKS, Pick, vnDate } from "@/components/fields";
import type { MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { requireRole } from "@/lib/auth";
import { rpc } from "@/lib/rpc";
import { createDocAction } from "@/lib/site/actions";
import { DOC_KINDS, SITE_EDITORS, type DocRow } from "@/lib/site/docs";
import { DocState } from "./state";

export default async function Page() {
  await requireRole(SITE_EDITORS);
  const [{ t }, { data, error }] = await Promise.all([getT(), rpc<DocRow[]>("app_site_docs")]);
  return (
    <div className="space-y-5">
      <div><h1 className="text-2xl font-bold">{t("pub.aTitle")}</h1><p className="mt-1 text-sm text-slate-600">{t("pub.aLead")}</p></div>
      {error && <p className="card text-sm text-red-700">{error}</p>}
      <details className="card"><summary className="cursor-pointer font-semibold">{t("pub.aNew")}</summary>
        <ActionForm action={createDocAction} submit={t("pub.aSave")} className="mt-4 grid gap-4 sm:grid-cols-2">
          <Pick name="kind" label={t("pub.aKind")} options={DOC_KINDS.map((k) => ({ value: k, label: t(`pub.k${k}` as MessageKey) }))} defaultValue="FAQ" />
          <Pick name="framework_code" label={t("rpt.framework")} empty={t("pub.all")} options={FRAMEWORKS} />
          <Field name="slug" required pattern="[a-z0-9\-]{2,80}" label={t("pub.aSlug")} hint={t("pub.aSlugHint")} /><Field name="title_vi" required label={t("pub.aTitleVi")} />
          <Area className="sm:col-span-2" name="body_vi" required rows={6} label={t("pub.aBodyVi")} hint={t("pub.aBodyHint")} />
        </ActionForm></details>
      {DOC_KINDS.map((k) => { const rows = (data ?? []).filter((d) => d.kind === k); return rows.length > 0 && (
        <section key={k} className="card space-y-2"><h2 className="font-semibold">{t(`pub.k${k}` as MessageKey)}</h2>
          <ul className="divide-y divide-slate-100">{rows.map((d) => <li key={d.id} className="flex flex-wrap items-center gap-2 py-2 text-sm"><Link className="font-medium text-[var(--brand)] hover:underline" href={`/quan-tri/cong-khai/${d.id}`}>{d.title_vi}</Link><DocState d={d} />{!d.has_en && <Badge tone="warn">{t("pub.aNoEn")}</Badge>}{d.updated_by && <span className="text-xs text-slate-500">{t("pub.aBy", { u: d.updated_by, d: vnDate(d.updated_at) })}</span>}</li>)}</ul></section>); })}
      <p className="text-sm text-slate-600">{t("pub.aSamples")} <Link className="text-[var(--brand)] underline" href="/quan-tri/hoc-lieu/cau-hoi?purpose=SAMPLE">{t("ln.admNav")}</Link></p>
    </div>
  );
}
