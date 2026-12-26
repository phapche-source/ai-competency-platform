import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { addDays, vnToday } from "@/lib/booking/types";
import { dateLocale } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { rpcError } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";
import { ScheduleBoard, ShiftForm } from "./board";
import { SCHEDULE_ROLES, type Schedule } from "./shared";

export async function generateMetadata() {
  return { title: `${(await getT()).t("sch.title")} · V-THRIVE` };
}

const shiftMonth = (ym: string, n: number) => {
  const [y, m] = ym.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
};

export default async function SchedulePage({ searchParams }: { searchParams: Promise<{ m?: string; c?: string }> }) {
  await requireRole(SCHEDULE_ROLES);
  const [{ m = "", c = "" }, { t, locale }, supabase] = await Promise.all([searchParams, getT(), createUserClient()]);
  const month = /^20\d{2}-(0[1-9]|1[0-2])$/.test(m) ? m : vnToday().slice(0, 7);
  const first = `${month}-01`;
  const last = addDays(`${shiftMonth(month, 1)}-01`, -1);
  const { data, error } = await supabase.rpc("app_schedule_month", { p_from: first, p_to: last, p_center_id: null });
  if (error) return <p className="card text-red-700">{rpcError(t, error)}</p>;
  const { centers, slots, closures } = data as Schedule;
  const center = centers.find((x) => x.code === c) ?? centers.find((x) => x.is_active) ?? centers[0];
  if (!center) return <p className="card text-slate-600">{t("sch.none")}</p>;
  const link = (ym: string, code = center.code) => `/quan-tri/ca-thi?m=${ym}&c=${code}`;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold">{t("sch.title")}</h1>
        <p className="mt-1 text-sm text-slate-600">{t("sch.lead")}</p>
      </div>
      <nav className="flex flex-wrap gap-2 text-sm">
        {centers.map((x) => (
          <Link key={x.id} href={link(month, x.code)} aria-current={x.id === center.id ? "page" : undefined}
            className={`rounded-lg border px-3 py-1.5 ${x.id === center.id ? "border-[var(--brand)] bg-white font-semibold text-[var(--brand)]" : "border-slate-200 text-slate-600"}`}>{x.name}</Link>
        ))}
      </nav>
      <div className="flex flex-wrap items-center gap-2">
        <Link className="btn-ghost !px-3" href={link(shiftMonth(month, -1))} aria-label={t("sch.prev")}>←</Link>
        <h2 className="min-w-40 text-center text-lg font-semibold capitalize">{new Date(`${first}T00:00:00Z`).toLocaleDateString(dateLocale(locale), { month: "long", year: "numeric", timeZone: "UTC" })}</h2>
        <Link className="btn-ghost !px-3" href={link(shiftMonth(month, 1))} aria-label={t("sch.next")}>→</Link>
        {month !== vnToday().slice(0, 7) && <Link className="text-sm text-[var(--brand)] underline" href={link(vnToday().slice(0, 7))}>{t("sch.today")}</Link>}
      </div>
      {/* The key resets the open panel when the month or venue changes. */}
      <ScheduleBoard key={`${month}-${center.id}`} month={month} today={vnToday()} center={center}
        slots={slots.filter((s) => s.center_id === center.id)} closures={closures.filter((x) => x.center_id === center.id)} />
      <section className="card space-y-3">
        <div>
          <h2 className="font-semibold">{t("sch.shifts")} · {center.name}</h2>
          <p className="text-sm text-slate-600">{t("sch.shiftsLead")}</p>
        </div>
        {center.shifts.map((s) => <ShiftForm key={`${center.id}-${s.shift_key}`} centerId={center.id} shift={s} />)}
      </section>
    </div>
  );
}
