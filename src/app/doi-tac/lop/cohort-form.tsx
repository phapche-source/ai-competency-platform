"use client";
import { ActionForm } from "@/app/quan-tri/action-form";
import { Field, FRAMEWORKS, Pick } from "@/components/fields";
import { useT } from "@/i18n/client";
import { saveCohortAction } from "@/lib/partner/actions";
import type { Campus } from "@/lib/partner/types";

export type Cohort = { id: string; code: string; name: string; framework_code: string | null; school_year: string | null; campus_id?: string | null; campus?: string | null; is_active: boolean; members: number; note?: string | null };

export function CohortForm({ campuses, c }: { campuses: Campus[]; c?: Cohort }) {
  const { t } = useT();
  return (
    <ActionForm action={saveCohortAction} submit={t("pt.save")} className="mt-3 grid gap-4 sm:grid-cols-2">
      <input type="hidden" name="id" value={c?.id ?? ""} />
      <Field name="code" required maxLength={40} label={t("pt.clCode")} defaultValue={c?.code} />
      <Field name="name" required maxLength={150} label={t("pt.clName")} defaultValue={c?.name} />
      <Pick name="framework_code" label={t("pt.framework")} empty={t("pt.choose")} options={FRAMEWORKS} defaultValue={c?.framework_code ?? ""} />
      <Field name="school_year" maxLength={20} placeholder="2026-2027" label={t("pt.clYear")} defaultValue={c?.school_year ?? ""} />
      {campuses.length > 0 && <Pick name="campus_id" label={t("pt.clCampus")} empty={t("pt.choose")} options={campuses.map((x) => ({ value: x.id, label: x.name }))} defaultValue={c?.campus_id ?? ""} />}
    </ActionForm>
  );
}
