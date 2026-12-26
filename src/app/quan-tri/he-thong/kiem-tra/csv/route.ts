import { requireRole } from "@/lib/auth";
import { vnToday } from "@/lib/booking/types";
import { csvResponse, toCsv } from "@/lib/csv";
import { createUserClient } from "@/lib/supabase/server";
import { CHECK_ROLES, type Gap } from "../../shared";

export async function GET() {
  await requireRole(CHECK_ROLES);
  const { data, error } = await (await createUserClient()).rpc("vthrive_requirement_gap_list");
  if (error) return new Response(error.message, { status: 400 });
  const cols = ["requirement_code", "requirement_title", "requirement_detail", "v12_section", "module_or_table", "screen_path", "status", "evidence_ref", "notes", "updated_at"] as const;
  return csvResponse(`AIVAC-so-khoang-trong-${vnToday()}.csv`, toCsv([...cols], (data as { rows: Gap[] }).rows.map((g) => cols.map((c) => g[c]))));
}
