import type { NextRequest } from "next/server";
import { requireRole } from "@/lib/auth";
import { addDays, vnToday } from "@/lib/booking/types";
import { csvResponse, toCsv } from "@/lib/csv";
import { createUserClient } from "@/lib/supabase/server";

type Entry = { at: string; area: string; action: string; object: string; object_id: string | null; note: string | null; actor_name: string | null };
const MAX = 20_000;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** The activity log as shown on the page, all pages of it (up to 20,000 lines). */
export async function GET(req: NextRequest) {
  await requireRole(["PRODUCT_OWNER", "TECH_LEAD", "DPO"]);
  const p = req.nextUrl.searchParams;
  const to = DAY.test(p.get("to") ?? "") ? p.get("to")! : vnToday();
  const from = DAY.test(p.get("from") ?? "") ? p.get("from")! : addDays(to, -7);
  const supabase = await createUserClient();
  const rows: Entry[] = [];
  let before: string | null = null;
  while (rows.length < MAX) {
    const res: { data: unknown; error: { message: string } | null } = await supabase.rpc("app_audit_log", {
      p_from: from, p_to: to, p_query: p.get("q")?.trim().slice(0, 100) || null, p_area: p.get("area") || null, p_before: before,
    });
    if (res.error) return new Response(res.error.message, { status: 400 });
    const page: Entry[] = (res.data as { rows: Entry[] }).rows;
    rows.push(...page);
    if (page.length < 200 || page[page.length - 1].at === before) break;
    before = page[page.length - 1].at;
  }
  await supabase.rpc("vthrive_log_data_access", { p_subject_type: "audit_log", p_subject_id: null, p_subject_ref: `${from}..${to}`, p_action: "EXPORT", p_purpose: `CSV, ${rows.length}` });
  return csvResponse(`AIVAC-nhat-ky-${from}-${to}.csv`, toCsv(
    ["Thời gian (UTC)", "Người thực hiện", "Loại", "Việc", "Đối tượng", "Mã đối tượng", "Chi tiết"],
    rows.map((r) => [r.at, r.actor_name ?? "Hệ thống", r.area, r.action, r.object, r.object_id, r.note]),
  ));
}
