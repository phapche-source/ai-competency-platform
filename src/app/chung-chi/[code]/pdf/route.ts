import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { certificatePdf } from "@/lib/credential/pdf";
import { myCredentials, siteOrigin } from "@/lib/credential/verify";

export async function GET(_req: Request, { params }: { params: Promise<{ code: string }> }) {
  if (!(await getSessionUser())) return new NextResponse("Unauthorized", { status: 401 });
  const code = decodeURIComponent((await params).code);
  const list = await myCredentials();
  const c = list === "not_ready" ? undefined : list.find((x) => x.credential_code === code);
  if (!c) return new NextResponse("Not found", { status: 404 });
  const url = `${await siteOrigin()}/xac-minh/${c.verification_token || c.credential_code}`;
  const bytes = await certificatePdf(c, url);
  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="VTHRIVE-${c.credential_code}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
