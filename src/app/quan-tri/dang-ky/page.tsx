import Link from "next/link";
import { hasAnyRole, requireRole } from "@/lib/auth";
import { formatExamDate, formatVnd } from "@/lib/booking/types";
import { dateLocale, type MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { rpcError, UUID } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";
import { BookingTools } from "./booking-tools";
import { REG_EDIT, REG_VIEW, type BookingRow } from "./shared";

export async function generateMetadata() {
  return { title: `${(await getT()).t("reg.title")} · V-THRIVE` };
}

const tone: Record<string, string> = {
  CONFIRMED: "!bg-emerald-100 !text-emerald-800", HELD: "!bg-amber-100 !text-amber-800", PAID: "!bg-emerald-100 !text-emerald-800",
};

export default async function Registrations({ searchParams }: { searchParams: Promise<{ q?: string; slot?: string }> }) {
  const user = await requireRole(REG_VIEW);
  const [{ q = "", slot = "" }, { t, locale }, supabase] = await Promise.all([searchParams, getT(), createUserClient()]);
  const query = q.trim().slice(0, 100);
  const slotId = UUID.test(slot) ? slot : null;
  const run = slotId || query.length >= 3;
  const { data, error } = run ? await supabase.rpc("app_booking_search", { p_query: query, p_slot_id: slotId }) : { data: [], error: null };
  const rows = (data as BookingRow[] | null) ?? [];
  const canEdit = hasAnyRole(user, REG_EDIT);
  const at = (iso: string) => new Date(iso).toLocaleString(dateLocale(locale), { timeZone: "Asia/Ho_Chi_Minh", dateStyle: "short", timeStyle: "short" });

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold">{t("reg.title")}</h1>
        <p className="mt-1 text-sm text-slate-600">{t("reg.lead")}</p>
      </div>
      <form className="flex gap-2">
        {slotId && <input type="hidden" name="slot" value={slotId} />}
        <input name="q" type="search" defaultValue={query} minLength={slotId ? undefined : 3} maxLength={100} placeholder={t("reg.ph")} aria-label={t("reg.lead")} className="input" />
        <button className="btn shrink-0">{t("desk.search")}</button>
      </form>
      {slotId && <p className="text-sm text-slate-600">{t("reg.slotFilter")} <Link className="text-[var(--brand)] underline" href="/quan-tri/dang-ky">{t("reg.clear")}</Link></p>}
      {error && <p className="card text-red-700">{rpcError(t, error)}</p>}
      {run && !error && rows.length === 0 && <p className="card text-sm text-slate-600">{t("reg.empty")}</p>}
      {rows.length >= 200 && <p className="text-sm text-amber-700">{t("reg.limit")}</p>}
      <div className="space-y-3">
        {rows.map((b) => (
          <article key={b.id} className="card space-y-2 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono font-semibold">{b.candidate_code}</span>
              <span className="text-slate-500">{b.booking_code}</span>
              <span className={`badge ${tone[b.hold_status] ?? ""}`}>{t(`reg.hold.${b.hold_status}` as MessageKey)}</span>
              <span className={`badge ${tone[b.payment_status] ?? ""}`}>{t(`reg.pay.${b.payment_status}` as MessageKey)}</span>
              {b.checked_in_at && <span className="badge !bg-blue-100 !text-blue-800">{t("reg.checkedIn")}</span>}
              {b.payment_status === "PAID" && b.hold_status === "RELEASED" && !!b.refund_due && <span className="badge !bg-red-100 !text-red-800">{t("reg.refundDue", { fee: formatVnd(b.refund_due) })}</span>}
            </div>
            <p className="break-words font-medium">{b.full_name} · {b.phone ?? "—"} · {b.email}</p>
            <p>{b.framework_code ? `${b.framework_code} · ` : ""}{formatExamDate(b.exam_date, locale)} {b.start_time} · {b.center_name} · {formatVnd(b.amount_vnd)}</p>
            {canEdit && (
              <BookingTools booking={{ id: b.id, paid: b.payment_status === "PAID", program: b.program_code, days: b.working_days, active: ["HELD", "CONFIRMED"].includes(b.hold_status) && !b.checked_in_at }} />
            )}
            {b.events.length > 0 && (
              <details>
                <summary className="cursor-pointer text-slate-600">{t("reg.history", { n: b.events.length })}</summary>
                <ul className="mt-2 space-y-1 border-l-2 border-slate-100 pl-3 text-xs text-slate-600">
                  {b.events.map((e, i) => <li key={i}><span className="tabular-nums">{at(e.at)}</span> · {e.note || e.action}{e.by ? ` · ${e.by}` : ""}</li>)}
                </ul>
              </details>
            )}
          </article>
        ))}
      </div>
    </div>
  );
}
