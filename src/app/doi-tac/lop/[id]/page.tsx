import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/app/quan-tri/action-form";
import { Badge, vnDate } from "@/components/fields";
import { getT } from "@/i18n/server";
import { removeCohortMemberAction, saveCohortAction } from "@/lib/partner/actions";
import { importCohortAction } from "@/lib/partner/cohort-import";
import { requirePartner } from "@/lib/partner/me";
import { rpc } from "@/lib/rpc";
import { UUID } from "@/lib/rpc-error";
import { CohortForm, type Cohort } from "../cohort-form";

type Member = {
  id: string; full_name: string; email: string; phone: string | null; date_of_birth: string | null; parent_consent: boolean; has_account: boolean;
  booking: { code: string | null; exam_date: string; hold_status: string; checked_in: boolean } | null;
};

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const [me, { t }, { data }] = await Promise.all([requirePartner(), getT(), rpc<{ cohort: Cohort; members: Member[] }>("app_partner_cohorts", { p_id: id })]);
  if (!data) notFound();
  const c = data.cohort;
  return (
    <div className="space-y-5">
      <Link href="/doi-tac/lop" className="text-sm text-[var(--brand)]">← {t("pt.clTitle")}</Link>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold">{c.name}</h1>{c.framework_code && <Badge>{c.framework_code}</Badge>}<span className="text-sm text-slate-500">{c.code}</span>
        {me.isAdmin && data.members.length > 0 && <Link href={`/doi-tac/dang-ky?lop=${c.id}`} className="btn ml-auto">{t("pt.clRegister")}</Link>}
      </div>
      <section className="card">
        <h2 className="mb-3 font-semibold">{t("pt.clImport")}</h2>
        <ActionForm action={importCohortAction} submit={t("pt.clImport")} className="space-y-3 text-sm">
          <input type="hidden" name="cohort_id" value={c.id} />
          <input name="file" type="file" accept=".xlsx" required aria-label={t("ops.file")} className="input" />
          <p className="text-xs text-slate-500">{t("ops.templateNote")} <a className="text-[var(--brand)] underline" href="/doi-tac/mau">{t("ops.template")}</a></p>
        </ActionForm>
      </section>
      <section className="card overflow-x-auto">
        <h2 className="mb-3 font-semibold">{t("pt.clMembers", { n: data.members.length })}</h2>
        {data.members.length > 0 && (
          <table className="tbl">
            <thead><tr><th>{t("ops.name")}</th><th>{t("ops.dob")}</th><th>{t("pt.clAccount")}</th><th>{t("pt.clBooking")}</th><th /></tr></thead>
            <tbody>
              {data.members.map((m) => (
                <tr key={m.id}>
                  <td><b>{m.full_name}</b><br /><span className="text-slate-500">{m.email}</span></td><td>{vnDate(m.date_of_birth)}</td>
                  <td><Badge tone={m.has_account ? "good" : "warn"}>{t(m.has_account ? "pt.yes" : "pt.no")}</Badge></td>
                  <td>{m.booking ? <>{vnDate(m.booking.exam_date)}<br /><span className="text-xs text-slate-500">{m.booking.code}</span></> : "—"}</td>
                  <td><ActionForm action={removeCohortMemberAction} ghost submit={t("pt.clRemove")} confirm={t("pt.clRemoveAsk", { name: m.full_name })}><input type="hidden" name="id" value={m.id} /></ActionForm></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
      <details className="card">
        <summary className="cursor-pointer font-semibold">{t("pt.navProfile")}</summary>
        <CohortForm campuses={me.campuses} c={c} />
        <ActionForm action={saveCohortAction} ghost submit={t(c.is_active ? "pt.clArchive" : "pt.clRestore")} className="mt-4">
          <input type="hidden" name="id" value={c.id} /><input type="hidden" name="is_active" value={c.is_active ? "0" : "1"} />
          <input type="hidden" name="code" value={c.code} /><input type="hidden" name="name" value={c.name} /><input type="hidden" name="framework_code" value={c.framework_code ?? ""} />
          <input type="hidden" name="school_year" value={c.school_year ?? ""} /><input type="hidden" name="campus_id" value={c.campus_id ?? ""} />
        </ActionForm>
      </details>
    </div>
  );
}
