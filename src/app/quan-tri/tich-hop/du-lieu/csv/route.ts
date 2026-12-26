import type { NextRequest } from "next/server";
import { requireRole } from "@/lib/auth";
import { csvResponse, toCsv } from "@/lib/csv";
import { DATASET_COLUMNS } from "@/lib/integration/datasets";
import { UUID } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";
import { API_VIEW, DATASETS } from "../../shared";

/** One dataset as CSV with fixed English column codes. The database writes each export to the activity log. `mau=1` gives the header only. */
export async function GET(req: NextRequest) {
  await requireRole(API_VIEW);
  const p = req.nextUrl.searchParams;
  const set = DATASETS.find((d) => d === p.get("bo"));
  if (!set) return new Response("BAD_DATASET", { status: 400 });
  const cols = DATASET_COLUMNS[set];
  if (p.get("mau")) return csvResponse(`${set}-mau.csv`, toCsv([...cols], []));
  const org = p.get("org") ?? "";
  const { data, error } = await (await createUserClient()).rpc("app_dataset_export", { p_dataset: set, p_org: UUID.test(org) ? org : null, p_from: p.get("from") || null, p_to: p.get("to") || null });
  if (error) return new Response(error.message, { status: 400 });
  return csvResponse(`AIVAC-${set}-${p.get("from")}-${p.get("to")}.csv`, toCsv([...cols], (data as Record<string, unknown>[]).map((r) => cols.map((c) => r[c]))));
}
