"use client";
import { ActionForm } from "@/app/quan-tri/action-form";
import { Area, Badge, Field, FRAMEWORKS, Pick, Ticks } from "@/components/fields";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/config";
import { importPackageAction, saveItemAction, saveLessonAction, saveModuleAction, savePathAction, statusAction } from "@/lib/learn/admin-actions";
import { DOMAINS, LEVELS, type QuizItem, type Status } from "@/lib/learn/types";

export type AdminLesson = { id: string; module_id: string; position: number; title_vi: string; title_en: string | null; body_vi: string | null; body_en: string | null; video_url: string | null; package_id: string | null; minutes: number | null; status: Status; mine: boolean };
export type AdminModule = { id: string; module_code: string; title_vi: string; title_en: string | null; domain_codes: string[]; population_codes: string[]; level_codes: string[]; competency_codes: string[]; outcomes: string[] | null; practice_activities: string[] | null; est_hours: number | null; sources: string | null; licence: string | null; review_date: string | null; status: Status };
export type AdminPath = { id: string; code: string; name_vi: string; name_en: string | null; description_vi: string | null; description_en: string | null; framework_code: string; level_code: string | null; module_ids: string[]; status: Status; mine: boolean | null; enrolled: number };
export type AdminItem = Omit<QuizItem, "domain" | "answer" | "key"> & { code: string | null; purpose: string; domain_code: string; level_code: string | null; module_id: string | null; module: string | null; frameworks: string[]; answer_key: string; status: Status; mine: boolean };
type Option = { value: string; label: string };

export function StatusBadge({ s }: { s: Status }) {
  const { t } = useT();
  return <Badge tone={s === "PUBLISHED" ? "good" : s === "DRAFT" ? "warn" : "plain"}>{t(`ln.st${s}`)}</Badge>;
}

/** Publish, take back or retire one thing; the author sees that somebody else has to publish it. */
export function StatusButtons({ kind, id, status, mine }: { kind: string; id: string; status: Status; mine?: boolean | null }) {
  const { t } = useT();
  const go = (to: Status, label: string) => <ActionForm action={statusAction} ghost={to !== "PUBLISHED"} submit={label}><input type="hidden" name="kind" value={kind} /><input type="hidden" name="ids" value={id} /><input type="hidden" name="status" value={to} /></ActionForm>;
  return (
    <div className="flex flex-wrap items-center gap-2">
      {status !== "PUBLISHED" && (mine ? <span className="text-sm text-slate-500">{t("ln.mine")}</span> : go("PUBLISHED", t("ln.publish")))}
      {status === "PUBLISHED" && go("DRAFT", t("ln.unpublish"))}
      {status !== "RETIRED" && go("RETIRED", t("ln.retire"))}
    </div>
  );
}

export function ModuleForm({ m }: { m?: AdminModule }) {
  const { t } = useT();
  return (
    <ActionForm action={saveModuleAction} submit={t("ln.save")} className="mt-3 grid gap-4 sm:grid-cols-2">
      <input type="hidden" name="id" value={m?.id ?? ""} />
      {!m && <Field className="sm:col-span-2" name="code" required maxLength={40} label={t("ln.mCode")} />}
      <Field name="title_vi" required label={t("ln.mTitleVi")} defaultValue={m?.title_vi} />
      <Field name="title_en" label={t("ln.mTitleEn")} defaultValue={m?.title_en ?? ""} />
      <Ticks name="domains" label={t("ln.mDomains")} options={DOMAINS} checked={m?.domain_codes} />
      <Ticks name="frameworks" label={t("ln.mFrameworks")} options={FRAMEWORKS} checked={m?.population_codes} />
      <Ticks name="levels" label={t("ln.mLevels")} options={LEVELS} checked={m?.level_codes} />
      <Field name="competencies" label={t("ln.mComp")} defaultValue={m?.competency_codes?.join(", ")} />
      <Area name="outcomes" label={t("ln.mOutcomes")} defaultValue={m?.outcomes?.join("\n")} />
      <Area name="activities" label={t("ln.mActivities")} defaultValue={m?.practice_activities?.join("\n")} />
      <Field name="hours" type="number" step="0.5" min={0.5} label={t("ln.mHours")} defaultValue={m?.est_hours ?? ""} />
      <Field name="review_date" type="date" label={t("ln.mReview")} defaultValue={m?.review_date ?? ""} />
      <Field name="sources" label={t("ln.mSources")} defaultValue={m?.sources ?? ""} />
      <Field name="licence" label={t("ln.mLicence")} defaultValue={m?.licence ?? ""} />
    </ActionForm>
  );
}

export function LessonForm({ module, l, packages }: { module: string; l?: AdminLesson; packages: Option[] }) {
  const { t } = useT();
  return (
    <ActionForm action={saveLessonAction} submit={t("ln.save")} className="mt-3 grid gap-4 sm:grid-cols-2">
      <input type="hidden" name="id" value={l?.id ?? ""} /><input type="hidden" name="module_id" value={module} />
      <Field name="title_vi" required label={`${t("ln.lsTitle")} (vi)`} defaultValue={l?.title_vi} />
      <Field name="title_en" label={`${t("ln.lsTitle")} (en)`} defaultValue={l?.title_en ?? ""} />
      <Area name="body_vi" rows={12} label={t("ln.lsBodyVi")} hint={t("ln.lsHint")} defaultValue={l?.body_vi ?? ""} />
      <Area name="body_en" rows={12} label={t("ln.lsBodyEn")} defaultValue={l?.body_en ?? ""} />
      <Field name="video_url" type="url" maxLength={500} label={t("ln.lsVideo")} defaultValue={l?.video_url ?? ""} />
      <Pick name="package_id" label={t("ln.lsPkg")} empty={t("ln.none")} options={packages} defaultValue={l?.package_id ?? ""} />
      <Field name="minutes" type="number" min={1} label={t("ln.lsMinutes")} defaultValue={l?.minutes ?? ""} />
      <Field name="position" type="number" min={1} label={t("ln.lsPos")} defaultValue={l?.position ?? ""} />
    </ActionForm>
  );
}

export function PathForm({ p, modules }: { p?: AdminPath; modules: Option[] }) {
  const { t } = useT();
  // Chosen modules come first, in their order, so saving again keeps the sequence.
  const ordered = [...modules].sort((a, b) => { const i = (x: Option) => { const n = p?.module_ids.indexOf(x.value) ?? -1; return n < 0 ? 999 : n; }; return i(a) - i(b); });
  return (
    <ActionForm action={savePathAction} submit={t("ln.save")} className="mt-3 grid gap-4 sm:grid-cols-2">
      <input type="hidden" name="id" value={p?.id ?? ""} />
      {!p && <Field className="sm:col-span-2" name="code" required maxLength={40} label={t("ln.mCode")} />}
      <Field name="name_vi" required label={`${t("ln.paName")} (vi)`} defaultValue={p?.name_vi} />
      <Field name="name_en" label={`${t("ln.paName")} (en)`} defaultValue={p?.name_en ?? ""} />
      <Area name="description_vi" label={`${t("ln.paDesc")} (vi)`} defaultValue={p?.description_vi ?? ""} />
      <Area name="description_en" label={`${t("ln.paDesc")} (en)`} defaultValue={p?.description_en ?? ""} />
      <Pick name="framework_code" label={t("ln.group")} options={FRAMEWORKS} defaultValue={p?.framework_code} />
      <Pick name="level_code" label={t("ln.mLevels")} empty={t("ln.none")} options={LEVELS} defaultValue={p?.level_code ?? ""} />
      <Ticks className="sm:col-span-2" name="module_ids" label={t("ln.paMods")} options={ordered} checked={p?.module_ids} />
    </ActionForm>
  );
}

export function ItemForm({ i, modules }: { i?: AdminItem; modules: Option[] }) {
  const { t } = useT();
  const o = (k: string) => i?.options.find((x) => x.key === k);
  return (
    <ActionForm action={saveItemAction} submit={t("ln.save")} className="mt-3 grid gap-4 sm:grid-cols-2">
      <input type="hidden" name="id" value={i?.id ?? ""} />
      <Pick name="purpose" label={t("ln.itPurpose")} options={["PRACTICE", "DIAGNOSTIC", "SAMPLE"].map((x) => ({ value: x, label: t(`ln.i${x}` as MessageKey) }))} defaultValue={i?.purpose} />
      <Pick name="domain_code" label={t("ln.mDomains")} options={DOMAINS} defaultValue={i?.domain_code} />
      <Pick name="level_code" label={t("ln.mLevels")} empty={t("ln.none")} options={LEVELS} defaultValue={i?.level_code ?? ""} />
      <Pick name="module_id" label={t("ln.itModule")} empty={t("ln.none")} options={modules} defaultValue={i?.module_id ?? ""} />
      <Ticks className="sm:col-span-2" name="frameworks" label={t("ln.mFrameworks")} options={FRAMEWORKS} checked={i?.frameworks ?? FRAMEWORKS.map((f) => f.value)} />
      <Area name="stem_vi" required label={`${t("ln.itStem")} (vi)`} hint={t("ln.itNote")} defaultValue={i?.stem_vi} />
      <Area name="stem_en" label={`${t("ln.itStem")} (en)`} defaultValue={i?.stem_en ?? ""} />
      {["A", "B", "C", "D"].map((k) => <div key={k} className="contents"><Field name={`vi_${k}`} required={k < "C"} maxLength={500} label={`${t("ln.itOption", { k })} (vi)`} defaultValue={o(k)?.vi} /><Field name={`en_${k}`} maxLength={500} label={`${t("ln.itOption", { k })} (en)`} defaultValue={o(k)?.en} /></div>)}
      <Pick className="sm:col-span-2" name="answer_key" label={t("ln.itKey")} options={["A", "B", "C", "D"].map((x) => ({ value: x, label: x }))} defaultValue={i?.answer_key} />
      <Area name="explain_vi" label={`${t("ln.itExplain")} (vi)`} defaultValue={i?.explain_vi ?? ""} />
      <Area name="explain_en" label={`${t("ln.itExplain")} (en)`} defaultValue={i?.explain_en ?? ""} />
    </ActionForm>
  );
}

export function PackageUpload() {
  const { t } = useT();
  return (
    <ActionForm action={importPackageAction} submit={t("ln.pkUpload")} className="mt-3 grid gap-4 sm:grid-cols-2">
      <Field name="title" label={t("ln.pkName")} />
      <Field name="file" type="file" accept=".zip" required label={t("ln.pkFile")} />
    </ActionForm>
  );
}
