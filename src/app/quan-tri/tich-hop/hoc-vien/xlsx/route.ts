import type { NextRequest } from "next/server";
import { requireRole } from "@/lib/auth";
import { rosterWorkbook } from "@/lib/partner/roster-xlsx";
import { UUID } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";
import { LEARNER_ROLES, type LearnerRow } from "../../shared";

/** Active learners in the shape of the exam registration file. The parents' consent column stays empty: it must be collected, not assumed. */
export async function GET(req: NextRequest) {
  await requireRole(LEARNER_ROLES);
  const org = req.nextUrl.searchParams.get("org") ?? "";
  if (!UUID.test(org)) return new Response("BAD_PARAM", { status: 400 });
  const supabase = await createUserClient();
  const q = req.nextUrl.searchParams.get("q")?.trim().slice(0, 80) ?? "";
  const rows: LearnerRow[] = [];
  for (let offset = 0; offset < 10_000; offset += 1000) {
    const { data, error } = await supabase.rpc("app_learners", { p_org: org, p_q: q, p_limit: 1000, p_offset: offset });
    if (error) return new Response(error.message, { status: 400 });
    const page = (data as { rows: LearnerRow[] }).rows;
    rows.push(...page);
    if (page.length < 1000) break;
  }
  const active = rows.filter((r) => r.status === "ACTIVE");
  await supabase.rpc("vthrive_log_data_access", { p_subject_type: "school_learners", p_subject_id: org, p_subject_ref: null, p_action: "EXPORT", p_purpose: `Excel, ${active.length}` });
  return new Response(await rosterWorkbook(active.map((r) => [r.full_name, r.email, r.phone, r.date_of_birth?.split("-").reverse().join("/"), "", r.guardian_name, r.guardian_phone].map((x) => x ?? ""))), {
    headers: { "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "content-disposition": 'attachment; filename="danh-sach-dang-ky-thi.xlsx"', "cache-control": "no-store" },
  });
}
