import { ActionForm } from "@/app/quan-tri/action-form";
import { getT } from "@/i18n/server";
import { school } from "./school";

export async function PupilForm({ p }: { p?: { id: string; pupil_code: string; full_name: string; date_of_birth: string; grade: number; class_name: string | null; guardian_consent: boolean; age_note: string | null; is_active: boolean } }) {
  const { t } = await getT();
  return (
    <ActionForm action={school.bind(null, "pupilSave")} submit={t("wk.save")} className="mt-3 space-y-3">
      {p && <input type="hidden" name="id" value={p.id} />}
      <div className="grid gap-3 sm:grid-cols-3">
        <label>{t("sc.code")}<input name="code" required maxLength={40} defaultValue={p?.pupil_code} className="input mt-1" /></label>
        <label className="sm:col-span-2">{t("sc.name")}<input name="name" required minLength={2} maxLength={200} defaultValue={p?.full_name} className="input mt-1" /></label>
        <label>{t("sc.dob")}<input name="dob" type="date" required defaultValue={p?.date_of_birth} className="input mt-1" /></label>
        <label>{t("sc.grade")}<input name="grade" type="number" min={1} max={12} required defaultValue={p?.grade} className="input mt-1" /></label>
        <label>{t("sc.className")}<input name="class" maxLength={40} defaultValue={p?.class_name ?? ""} className="input mt-1" /></label>
      </div>
      <label className="block">{t("sc.ageNote")}<input name="ageNote" maxLength={1000} defaultValue={p?.age_note ?? ""} className="input mt-1" /></label>
      <label className="flex gap-2"><input type="checkbox" name="consent" value="1" defaultChecked={p?.guardian_consent} />{t("sc.consent")}</label>
      {p && <label className="flex gap-2"><input type="checkbox" name="inactive" value="1" defaultChecked={!p.is_active} />{t("sc.inactive")}</label>}
    </ActionForm>
  );
}
