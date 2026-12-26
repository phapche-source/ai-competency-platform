import { ActionForm } from "@/app/quan-tri/action-form";
import { SafetyCases, SafetyReport } from "@/components/safety-cases";
import { getT } from "@/i18n/server";
import { vnTime } from "@/lib/ops/dates";
import { mySchool } from "../data";
import { school } from "../school";

export default async function SchoolSafety() {
  const [s, { t, locale }] = await Promise.all([mySchool(), getT()]);
  if (!s) return null;
  const v = s.safety;
  return (
    <div className="space-y-5">
      <p className="text-slate-600">{t("sc.sfLead")}</p><p className="rounded-lg bg-red-50 px-4 py-3 font-medium text-red-800">{t("sc.emergency")}</p>
      <SafetyReport pupils={s.pupils.map((p) => ({ id: p.id, name: `${p.name} (${p.code})` }))} />
      {s.cases.length > 0 && <SafetyCases rows={s.cases} manage={false} />}
      <section className="card space-y-3">
        <h2 className="text-base font-semibold">{t("sc.contact")} <span className={`badge ${s.ready ? "" : "!bg-amber-100 !text-amber-800"}`}>{t(s.ready ? "sc.ready" : "sc.missing")}</span></h2>
        {v && <p className="text-slate-500">{t("sc.reviewed", { at: vnTime(locale, v.reviewed_at) })}</p>}
        {s.admin ? (
          <ActionForm action={school.bind(null, "safetySave")} submit={t("sc.confirm")}>
            <div className="grid gap-3 sm:grid-cols-3">
              <label>{t("sc.cName")}<input name="name" required minLength={3} maxLength={200} defaultValue={v?.contact_name ?? s.official_contact?.name ?? ""} className="input mt-1" /></label>
              <label>{t("sc.cPhone")}<input name="phone" type="tel" required defaultValue={v?.contact_phone ?? s.official_contact?.phone ?? ""} className="input mt-1" /></label>
              <label>{t("sc.cEmail")}<input name="email" type="email" defaultValue={v?.contact_email ?? s.official_contact?.email ?? ""} className="input mt-1" /></label>
            </div>
            <label className="block">{t("sc.procedure")}<textarea name="procedure" required minLength={50} maxLength={20000} defaultValue={v?.procedure} className="input mt-1 min-h-40" /></label>
          </ActionForm>
        ) : <>{v && <><p><b>{v.contact_name}</b> · {v.contact_phone}{v.contact_email && ` · ${v.contact_email}`}</p><p className="whitespace-pre-line">{v.procedure}</p></>}<p className="text-slate-500">{t("sc.adminOnly")}</p></>}
      </section>
    </div>
  );
}
