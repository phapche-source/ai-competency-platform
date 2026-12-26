import { hasAnyRole, requireRole, STAFF_ROLES } from "@/lib/auth";
import type { MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { readRpc } from "@/lib/admin-rpc";
import { createUserClient } from "@/lib/supabase/server";
import { ActionForm } from "../../action-form";
import { Area, Choice, Field, Hidden } from "../../fields";
import { Modal } from "../../modal";
import { saveStimulus, stepStimulus } from "../actions";

type Stimulus = { id: string; code: string; title: string; kind: string; body: { vi?: string; en?: string }; file_path: string | null; alt_vi: string | null; alt_en: string | null; license: string; source: string | null; status: string; version: number; mine: boolean; by: string | null; items: number };
const KINDS = ["TEXT", "TABLE", "IMAGE", "AUDIO", "VIDEO"];

export default async function Stimuli() {
  const user = await requireRole(STAFF_ROLES);
  const [{ t }, { data, error }, supabase] = await Promise.all([getT(), readRpc<Stimulus[]>("app_stimulus_list"), createUserClient()]);
  if (error !== undefined) return <p className="card text-red-700">{error}</p>;
  const paths = data.flatMap((s) => (s.file_path ? [s.file_path] : []));
  const signed = paths.length ? (await supabase.storage.from("bank-media").createSignedUrls(paths, 3600)).data ?? [] : [];
  const url = (p: string | null) => signed.find((s) => s.path === p)?.signedUrl ?? undefined;
  const canEdit = hasAnyRole(user, ["ITEM_AUTHOR", "PRODUCT_OWNER", "PSYCHOMETRIC_LEAD", "BLUEPRINT_OWNER"]), judge = hasAnyRole(user, ["SME_REVIEWER", "ITEM_REVIEWER", "PRODUCT_OWNER", "PSYCHOMETRIC_LEAD", "ACCESSIBILITY_REVIEWER"]);
  const media = (k: string) => ["IMAGE", "AUDIO", "VIDEO"].includes(k);
  const form = (s?: Stimulus) => (
    <ActionForm action={saveStimulus} submit={t("desk.save")}>
      {s ? <Hidden id={s.id} kind={s.kind} /> : <Choice label={t("acad.src.kind")} name="kind" options={KINDS.map((k) => ({ value: k, label: t(`acad.src.${k}` as MessageKey) }))} />}
      <Field label={t("acad.src.title")} name="title" value={s?.title} required />
      {(!s || !media(s.kind)) && <><Area label={t("acad.src.bodyVi")} name="body_vi" value={s?.body.vi} rows={5} /><Area label={t("acad.src.bodyEn")} name="body_en" value={s?.body.en} rows={3} /></>}
      {(!s || media(s.kind)) && <>
        <label className="block text-sm">{t("acad.src.file")}<input type="file" name="file" className="mt-1 block" accept="image/png,image/jpeg,image/webp,audio/mpeg,audio/mp4,audio/wav,video/mp4" /><span className="text-xs text-slate-500">{t("acad.src.fileHint")}</span></label>
        <Area label={t("acad.src.altVi")} name="alt_vi" value={s?.alt_vi} rows={2} hint={t("acad.src.altHint")} /><Area label={t("acad.src.altEn")} name="alt_en" value={s?.alt_en} rows={2} />
      </>}
      <Field label={t("acad.bk.license")} name="license" value={s?.license} required hint={t("acad.src.licenseHint")} /><Field label={t("acad.ext.source")} name="source" value={s?.source} />
    </ActionForm>
  );
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3"><div className="max-w-3xl"><h1 className="text-2xl font-bold">{t("acad.src.heading")}</h1><p className="mt-1 text-sm text-slate-600">{t("acad.src.lead")}</p></div>{canEdit && <Modal label={t("acad.add")} title={t("acad.src.heading")}>{form()}</Modal>}</div>
      {!data.length && <p className="card text-sm text-slate-600">{t("acad.src.empty")}</p>}
      <div className="grid gap-4 md:grid-cols-2">
        {data.map((s) => (
          <article key={s.id} className={`card space-y-2 text-sm ${s.status === "RETIRED" ? "opacity-50" : ""}`}>
            <p><b>{s.title}</b> <span className="badge">{t(`acad.src.${s.kind}` as MessageKey)}</span> <span className={`badge ${s.status === "APPROVED" ? "!bg-emerald-100 !text-emerald-800" : ""}`}>{t(`acad.st.${s.status}` as MessageKey)}</span></p>
            <p className="text-xs text-slate-500">{s.code} · v{s.version} · {s.by} · {s.license} · {t("acad.src.used", { n: s.items })}</p>
            {s.body.vi && <p className="line-clamp-6 whitespace-pre-line">{s.body.vi}</p>}
            {/* eslint-disable-next-line @next/next/no-img-element -- a short-lived signed address */}
            {s.kind === "IMAGE" && url(s.file_path) && <img src={url(s.file_path)} alt={s.alt_vi ?? ""} className="max-h-60 rounded-lg" />}
            {s.kind === "AUDIO" && url(s.file_path) && <audio controls src={url(s.file_path)} className="w-full" />}
            {s.kind === "VIDEO" && url(s.file_path) && <video controls src={url(s.file_path)} className="max-h-60 w-full" />}
            {s.alt_vi && <p className="text-xs text-slate-600">{s.alt_vi}</p>}
            <div className="flex flex-wrap items-center gap-4">
              {canEdit && s.status !== "RETIRED" && <Modal label={t("acad.edit")} title={s.code}>{form(s)}</Modal>}
              {judge && s.status === "DRAFT" && !s.mine && <ActionForm action={stepStimulus} submit={t("acad.to.APPROVED")} ghost><Hidden id={s.id} to="APPROVED" /></ActionForm>}
              {judge && s.status !== "RETIRED" && <ActionForm action={stepStimulus} submit={t("acad.stopped")} ghost confirm={t("acad.src.stopAsk")}><Hidden id={s.id} to="RETIRED" /></ActionForm>}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
