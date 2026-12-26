import type { MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { requireRole } from "@/lib/auth";
import { csvResponse, toCsv } from "@/lib/csv";
import { createUserClient } from "@/lib/supabase/server";
import { dayVn, whenVn } from "@/lib/when";
import { SECURITY_VIEW, type Access } from "../../shared";

/** The staff list with every role, one line per role. */
export async function GET() {
  await requireRole(SECURITY_VIEW);
  const [{ t, locale }, supabase] = await Promise.all([getT(), createUserClient()]);
  const { data, error } = await supabase.rpc("app_access_overview");
  if (error) return new Response(error.message, { status: 403 });
  const rows = (data as Access).people.flatMap((p) => p.roles.map((r) => [p.email, p.name, t(`adm.role.${r.code}` as MessageKey), r.label ?? t("sx.acAll"), dayVn(r.since, locale), r.until ? dayVn(r.until, locale) : "", p.mfa ? t("sx.yes") : t("sx.no"), whenVn(p.last_sign_in, locale)]));
  return csvResponse("nhan-su-va-quyen.csv", toCsv([t("auth.email"), t("sx.who"), t("sx.acRole"), t("sx.acScope"), t("sx.acSince"), t("sx.acUntil"), t("sx.mfaTab"), t("sx.lastSignIn")], rows));
}
