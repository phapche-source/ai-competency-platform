import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { formatExamDate, vnToday } from "@/lib/booking/types";
import { getT } from "@/i18n/server";
import { rpcError } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";
import { VENUE_VIEW, type DaySlot } from "./shared";

export async function generateMetadata() {
  return { title: `${(await getT()).t("eo.title")} · V-THRIVE` };
}

export default async function SessionsOfDay({ searchParams }: { searchParams: Promise<{ d?: string }> }) {
  await requireRole(VENUE_VIEW);
  const [{ d = "" }, { t, locale }, supabase] = await Promise.all([searchParams, getT(), createUserClient()]);
  const date = /^20\d{2}-\d{2}-\d{2}$/.test(d) ? d : vnToday();
  const { data, error } = await supabase.rpc("app_slots_day", { p_date: date });
  const slots = (data as DaySlot[] | null) ?? [];
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold">{t("eo.title")}</h1>
        <p className="mt-1 max-w-3xl text-sm text-slate-600">{t("eo.lead")}</p>
      </div>
      <form method="get" className="flex flex-wrap items-end gap-3 text-sm">
        <label>{t("eo.date")}<input type="date" name="d" defaultValue={date} className="input mt-1" /></label>
        <button className="btn-ghost">{t("eo.view")}</button>
      </form>
      <h2 className="font-semibold">{formatExamDate(date, locale)}</h2>
      {error ? <p className="card text-red-700">{rpcError(t, error)}</p> : !slots.length ? <p className="card text-slate-600">{t("eo.none")}</p> : (
        <ul className="space-y-3">
          {slots.map((s) => (
            <li key={s.id}>
              <Link href={`/quan-tri/dieu-hanh/${s.id}`} className="card flex flex-wrap items-center gap-x-5 gap-y-2 text-sm hover:border-[var(--brand)]">
                <span className="text-base font-semibold tabular-nums">{s.start} – {s.end}</span>
                <span>{s.center}{s.room ? ` · ${s.room}` : ""}</span>
                <span className="text-slate-600">{t("eo.people")} <b>{s.people}</b></span>
                <span className="text-slate-600">{t("eo.seated")} <b>{s.seated}</b></span>
                <span className="text-slate-600">{t("eo.checkedIn")} <b>{s.checked_in}</b></span>
                <span className="text-slate-600">{t("eo.absent")} <b>{s.absent}</b></span>
                <span className="text-slate-600">{t("eo.staffN")} <b>{s.staff}</b></span>
                <span className={`badge ml-auto ${s.closed_at ? "!bg-emerald-100 !text-emerald-800" : ""}`}>{t(s.closed_at ? "eo.closedTag" : "eo.openTag")}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
