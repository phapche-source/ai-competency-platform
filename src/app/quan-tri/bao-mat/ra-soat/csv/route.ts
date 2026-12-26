import type { NextRequest } from "next/server";
import type { MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { requireRole } from "@/lib/auth";
import { csvResponse, toCsv } from "@/lib/csv";
import { UUID } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";
import { whenVn } from "@/lib/when";
import { SECURITY_VIEW } from "../../shared";

type Item = { email: string; name: string | null; role: string; scope: string | null; decision: string | null; note: string | null; decided_at: string | null; decided_by: string | null };

/** The minutes of one access review. */
export async function GET(req: NextRequest) {
  await requireRole(SECURITY_VIEW);
  const id = req.nextUrl.searchParams.get("id") ?? "";
  if (!UUID.test(id)) return new Response("Bad request", { status: 400 });
  const [{ t, locale }, supabase] = await Promise.all([getT(), createUserClient()]);
  const { data, error } = await supabase.rpc("app_access_reviews", { p_id: id });
  if (error) return new Response(error.message, { status: 403 });
  const rows = (data as { items: Item[] }).items.map((i) => [i.email, i.name, t(`adm.role.${i.role}` as MessageKey), i.scope, t(i.decision === "KEEP" ? "sx.rvKeep" : i.decision === "REVOKE" ? "sx.rvRevoke" : "sx.rvPending"), i.note, i.decided_by, whenVn(i.decided_at, locale)]);
  return csvResponse("bien-ban-ra-soat-quyen.csv", toCsv([t("auth.email"), t("sx.who"), t("sx.acRole"), t("sx.acScope"), t("sx.rvDecision"), t("sx.note"), t("sx.rvBy"), t("sx.date")], rows));
}
