import { requireRole } from "@/lib/auth";
import { rosterTemplate } from "@/lib/partner/roster-xlsx";
import { PARTNER_ROLES } from "../shared";

export async function GET() {
  await requireRole(PARTNER_ROLES);
  return new Response(await rosterTemplate(), {
    headers: {
      "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "content-disposition": 'attachment; filename="mau-danh-sach-thi-sinh.xlsx"',
    },
  });
}
