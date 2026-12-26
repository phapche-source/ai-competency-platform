import Link from "next/link";
import { notFound } from "next/navigation";
import { CHECKIN_ROLES, hasAnyRole, requireRole } from "@/lib/auth";
import { formatExamDate } from "@/lib/booking/types";
import { dateLocale } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { rpcError, UUID } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";
import type { Support } from "@/app/ho-so/ho-tro/shared";
import { supportText } from "../../giam-sat/shared";
import { REPORT_KEYS, VENUE_VIEW, type Board, type Report } from "../shared";
import { CloseForm, FormsForm, PeopleTable, ReopenForm, SeatTools, SettingsForm, StaffForm } from "./forms";

export async function generateMetadata() {
  return { title: `${(await getT()).t("eo.title")} · V-THRIVE` };
}

export default async function SlotPage({ params }: { params: Promise<{ slotId: string }> }) {
  const [user, { slotId }, { t, locale }, supabase] = await Promise.all([requireRole(VENUE_VIEW), params, getT(), createUserClient()]);
  if (!UUID.test(slotId)) notFound();
  const [{ data, error }, supports] = await Promise.all([supabase.rpc("app_slot_board", { p_slot: slotId }), supabase.rpc("app_slot_supports", { p_slot: slotId })]);
  if (error) return <p className="card text-red-700">{rpcError(t, error)}</p>;
  const b = data as Board;
  // Approved support requests go before the free note written on the booking.
  for (const p of b.people) p.support_note = [supportText(t, (supports.data as Record<string, Support> | null)?.[p.id]), p.support_note].filter(Boolean).join(", ") || null;
  const s = b.slot;
  const closed = !!b.settings?.closed_at;
  const edit = b.can_edit && !closed;
  const report = (closed && b.settings?.close_report) || b.report;
  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <Link href={`/quan-tri/dieu-hanh?d=${s.date}`} className="text-sm text-[var(--brand)] print:hidden">← {t("eo.back")}</Link>
        <h1 className="text-2xl font-bold">{s.start} – {s.end} · {formatExamDate(s.date, locale)}</h1>
        <p className="text-sm text-slate-600">{s.center}{s.room ? ` · ${s.room}` : ""} · <span className="font-mono text-xs">{s.code}</span></p>
        <div className="flex flex-wrap gap-2 text-sm print:hidden">
          {b.can_edit && <Link className="btn-ghost" href={`/quan-tri/ca-thi?m=${s.date.slice(0, 7)}`}>{t("eo.editSlot")}</Link>}
          {hasAnyRole(user, CHECKIN_ROLES) && <Link className="btn-ghost" href={`/quan-tri/check-in?d=${s.date}`}>{t("ci.nav")}</Link>}
          <Link className="btn-ghost" href="/quan-tri/giam-sat/truc-tiep">{t("eo.watch")}</Link>
          {hasAnyRole(user, CHECKIN_ROLES) && <Link className="btn-ghost" href={`/quan-tri/dieu-hanh/${s.id}/ho-so`}>{t("ew.dsTitle")}</Link>}
        </div>
      </div>
      <PeopleTable b={b} edit={edit} />
      {edit && <SeatTools b={b} />}
      <StaffForm b={b} edit={edit} />
      {edit && <SettingsForm b={b} />}
      {edit && b.forms && <FormsForm b={b} />}
      <section className="card space-y-4">
        <div>
          <h2 className="font-semibold">{t("eo.closeTitle")}</h2>
          {closed ? <p className="text-sm text-emerald-800">{t("eo.closed", { name: b.settings!.closed_by ?? "", at: new Date(b.settings!.closed_at!).toLocaleString(dateLocale(locale), { timeZone: "Asia/Ho_Chi_Minh" }) })} {b.settings!.close_note}</p>
            : <p className="text-sm text-slate-600">{t("eo.closeLead")}</p>}
        </div>
        <ReportGrid r={report} t={t} />
        {edit && <CloseForm slot={s.id} />}
        {closed && hasAnyRole(user, ["PRODUCT_OWNER", "EXAM_BOARD"]) && <ReopenForm slot={s.id} />}
      </section>
    </div>
  );
}

function ReportGrid({ r, t }: { r: Report; t: Awaited<ReturnType<typeof getT>>["t"] }) {
  return (
    <>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
        {REPORT_KEYS.map((k) => (
          <div key={k} className="rounded-lg bg-slate-50 px-3 py-2"><dt className="text-xs text-slate-600">{t(`eo.rep.${k}`)}</dt><dd className="text-lg font-semibold tabular-nums">{r[k]}</dd></div>
        ))}
      </dl>
      {r.checked_in > 0 && <p className="text-sm text-slate-600">{r.checked_in_not_started.length ? t("eo.repNoStart", { list: r.checked_in_not_started.join(", ") }) : t("eo.repMatch")}</p>}
      {r.forms.length > 0 && <p className="text-sm text-slate-600">{t("eo.formTitle")}: {r.forms.map((f) => `${f.code} (${f.papers})`).join(", ")}</p>}
    </>
  );
}
