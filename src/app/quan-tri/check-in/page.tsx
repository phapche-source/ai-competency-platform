import { CENTER_ROLES, requireRole } from "@/lib/auth";
import { getT } from "@/i18n/server";
import { createUserClient } from "@/lib/supabase/server";
import { signedRef } from "@/lib/booking/server";
import { formatExamDate, type BookingCard } from "@/lib/booking/types";
import { DeskCard, ScanBox } from "./desk";

export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string; d?: string }> }) {
  await requireRole(["EXAM_OPS", "PRODUCT_OWNER", "EXAM_BOARD", ...CENTER_ROLES]);
  const { q = "", d = "" } = await searchParams;
  const [{ t, locale }, supabase] = await Promise.all([getT(), createUserClient()]);
  // QR text is VTHRIVE|<candidate code>|<booking code>.
  const query = q.startsWith("VTHRIVE|") ? q.split("|")[1] : q;
  const { data, error } = await supabase.rpc("app_checkin_search", { p_query: query, p_date: d || null });
  const rows = ((data as BookingCard[] | null) ?? []).slice(0, query ? 20 : 60);
  const withPhotos = await Promise.all(rows.map(async (b) => ({
    b, portrait: await signedRef(b.portrait_ref), front: await signedRef(b.cccd_front_ref),
  })));

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold">{t("ci.title")}</h1>
        <p className="text-sm text-slate-600">{t("ci.lead")}</p>
      </div>
      <ScanBox q={q} d={d} />
      {error && <p className="text-sm text-red-600">{error.message}</p>}
      <p className="text-sm text-slate-500">{t("ci.count", { n: rows.length, date: formatExamDate(d || new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" }), locale) })}</p>
      <div className="space-y-4">
        {withPhotos.map(({ b, portrait, front }) => (
          <DeskCard key={b.id} b={b} portrait={portrait} front={front} expanded={rows.length === 1} />
        ))}
      </div>
    </div>
  );
}
