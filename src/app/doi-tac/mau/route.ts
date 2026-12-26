import { requirePartner } from "@/lib/partner/me";
import { rosterResponse } from "@/lib/partner/roster-xlsx";

export async function GET() {
  await requirePartner();
  return rosterResponse();
}
