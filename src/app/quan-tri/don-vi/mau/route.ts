import { requireRole } from "@/lib/auth";
import { rosterResponse } from "@/lib/partner/roster-xlsx";
import { PARTNER_ROLES } from "../shared";

export async function GET() {
  await requireRole(PARTNER_ROLES);
  return rosterResponse();
}
