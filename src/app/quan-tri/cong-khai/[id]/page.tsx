import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/app/quan-tri/action-form";
import { Area, Field, FRAMEWORKS, Pick, vnDate } from "@/components/fields";
import { Md } from "@/components/learn/md";
import type { MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { requireRole } from "@/lib/auth";
import { rpc } from "@/lib/rpc";
import { UUID } from "@/lib/rpc-error";
import { publishDocAction, restoreDocAction, retireDocAction, saveDocAction } from "@/lib/site/actions";
import { publicHref, SITE_EDITORS, type DocFull } from "@/lib/site/docs";
import { DocState } from "../state";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await requireRole(SITE_EDITORS);
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const [{ t }, { data: d }] = await Promise.all([getT(), rpc<DocFull>("app_site_doc", { p_id: id })]);
  if (!d) notFound();
  const key = <input type="hidden" name="id" value={d.id} />;
  return (
    <div className="space-y-5">
      <Link href="/quan-tri/cong-khai" className="text-sm text-[var(--brand)]">← {t("pub.aTitle")}</Link>
      <div className="flex flex-wrap items-center gap-2"><h1 className="text-2xl font-bold">{d.title_vi}</h1><DocState d={d} /></div>
      <p className="text-sm text-slate-600">{t(`pub.k${d.kind}` as MessageKey)}{d.state === "LIVE" && <> · <Link className="text-[var(--brand)] underline" href={publicHref(d)}>{t("pub.aOpen")}</Link></>}</p>
      <section className="card"><ActionForm key={`${d.live_version}-${d.title_vi}-${d.body_vi.length}`} action={saveDocAction} submit={t("pub.aSave")} className="grid gap-4 sm:grid-cols-2">
        {key}
        <Pick name="framework_code" label={t("rpt.framework")} empty={t("pub.all")} options={FRAMEWORKS} defaultValue={d.framework_code ?? ""} /><Field name="sort" type="number" label={t("pub.aSort")} defaultValue={d.sort} />
        <Field name="title_vi" required label={t("pub.aTitleVi")} defaultValue={d.title_vi} /><Field name="title_en" label={t("pub.aTitleEn")} defaultValue={d.title_en ?? ""} />
        <Area name="body_vi" required rows={18} label={t("pub.aBodyVi")} hint={t("pub.aBodyHint")} defaultValue={d.body_vi} /><Area name="body_en" rows={18} label={t("pub.aBodyEn")} defaultValue={d.body_en ?? ""} />
      </ActionForm></section>
      <details className="card"><summary className="cursor-pointer font-semibold">{t("pub.aPreview")}</summary><div className="mt-3"><Md text={d.body_vi} /></div></details>
      {d.publisher && <section className="card space-y-3">
        {d.dirty && (d.can_publish ? <ActionForm action={publishDocAction} submit={t("pub.aPublish")}>{key}<Field name="note" label={t("pub.aPublishNote")} /></ActionForm> : <p className="text-sm text-amber-800">{t("pub.aSelf")}</p>)}
        {d.state === "LIVE" && <ActionForm action={retireDocAction} submit={t("pub.aRetire")} confirm={t("pub.aRetireAsk")} ghost>{key}</ActionForm>}
      </section>}
      {d.versions.length > 0 && <section className="card space-y-2"><h2 className="font-semibold">{t("pub.aVersions")}</h2><ul className="divide-y divide-slate-100 text-sm">{d.versions.map((v) => <li key={v.version} className="flex flex-wrap items-center justify-between gap-2 py-2"><span>{t("pub.version", { v: v.version, d: vnDate(v.at) })} · {v.by}{v.note && ` · ${v.note}`}</span>{(d.dirty || v.version !== d.live_version) && <ActionForm action={restoreDocAction} submit={t("pub.aRestore")} ghost>{key}<input type="hidden" name="version" value={v.version} /></ActionForm>}</li>)}</ul></section>}
    </div>
  );
}
