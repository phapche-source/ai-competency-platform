import { NextResponse, type NextRequest } from "next/server";
import { CHECKIN_ROLES, requireRole, STAFF_ROLES } from "@/lib/auth";
import { confirmedOn } from "@/lib/booking/roster";
import { commitmentPdf } from "@/lib/legal/commitment-pdf";
import { requestOrigin } from "@/lib/origin";

/**
 * Personal-data commitment forms to print and sign.
 * ?blank=1 one empty form · ?d=YYYY-MM-DD[&center=HN] the whole day · &code=TS-… one candidate.
 */
export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const blank = p.get("blank") === "1";
  await requireRole(blank ? STAFF_ROLES : CHECKIN_ROLES);
  let rows = null;
  let name = "mau-trong";
  if (!blank) {
    const d = p.get("d") ?? "", center = p.get("center") ?? "", code = p.get("code") ?? "";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return new NextResponse("Bad date", { status: 400 });
    rows = (await confirmedOn(d, code)).filter((b) => (!center || b.center_code === center) && (!code || b.candidate_code === code));
    if (rows.length === 0) return NextResponse.redirect(`${await requestOrigin()}/quan-tri?ck=0&d=${d}`);
    name = code ? rows[0].candidate_code : [d, center.replace(/[^A-Za-z0-9-]/g, "")].filter(Boolean).join("-");
  }
  return new NextResponse(Buffer.from(await commitmentPdf(rows)), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="cam-ket-du-lieu-${name}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
