import Link from "next/link";
import { hasAnyRole, requireRole, STAFF_ROLES } from "@/lib/auth";
import type { MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { readRpc } from "@/lib/admin-rpc";
import { ActionForm } from "../action-form";
import { Hidden } from "../fields";
import { createForm } from "./actions";
import { BP_EDITORS, type FormRow } from "./shared";

type Bp = { id: string; code: string; f: string | null; title: string; version: string; total: number; minutes: number; status: string; live: boolean; forms: number; used: boolean; by: string | null; approver: string | null };

export default async function Blueprints({ searchParams }: { searchParams: Promise<{ all?: string }> }) {
  const user = await requireRole(STAFF_ROLES);
  const [{ all }, { t }] = await Promise.all([searchParams, getT()]);
  const seesForms = hasAnyRole(user, [...BP_EDITORS, "EXAM_OPS", "CHIEF_RATER", "EXAM_BOARD", "TECH_LEAD", "SECURITY_REVIEWER"]);
  const [{ data, error }, forms] = await Promise.all([readRpc<Bp[]>("app_bp_list", { p_all: all === "1" }), seesForms ? readRpc<FormRow[]>("app_form_list") : null]);
  if (error !== undefined) return <p className="card text-red-700">{error}</p>;
  const canEdit = hasAnyRole(user, BP_EDITORS);
  return (
    <div className="space-y-5">
      <div className="max-w-3xl"><h1 className="text-2xl font-bold">{t("acad.bp.title")}</h1><p className="mt-1 text-sm text-slate-600">{t("acad.bp.lead")}</p></div>
      {data.map((b) => (
        <section key={b.id} className={`card space-y-3 text-sm ${b.status === "RETIRED" ? "opacity-60" : ""}`}>
          <div className="flex flex-wrap items-center gap-2"><Link className="font-semibold text-[var(--brand)]" href={`/quan-tri/ma-tran/${b.id}`}>{b.code}</Link><span className="badge">{t(`acad.bp.st.${b.status}` as MessageKey)}</span>{b.live && <span className="badge !bg-emerald-100 !text-emerald-800">{t("acad.bp.live")}</span>}<span className="text-xs text-slate-500">{t("acad.bp.meta", { n: b.total, m: b.minutes })}{b.approver && ` · ${t("acad.approvedBy", { who: b.approver })}`}</span></div>
          {forms?.data && (
            <ul className="space-y-1">{forms.data.filter((f) => f.bp_id === b.id).slice(0, 12).map((f) => (
              <li key={f.id}><Link className="underline" href={`/quan-tri/ma-tran/de/${f.id}`}>{f.code}</Link> <span className="text-xs text-slate-500">{f.n}/{b.total} · {t(`adm.formStatus.${f.status}` as MessageKey)}{f.manual && ` · ${t("acad.fm.manual")}`}{f.secured && ` · ${t(`acad.fm.sec.${f.secured}` as MessageKey)}`}</span></li>
            ))}</ul>
          )}
          {canEdit && b.status !== "RETIRED" && <ActionForm action={createForm} submit={t("acad.fm.create")} ghost><Hidden id={b.id} /></ActionForm>}
        </section>
      ))}
      <Link className="text-sm underline" href={all === "1" ? "?" : "?all=1"}>{t(all === "1" ? "acad.bp.onlyCurrent" : "acad.bp.showAll")}</Link>
    </div>
  );
}
