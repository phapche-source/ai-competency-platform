import { getSessionUser } from "@/lib/auth";
import { siteOrigin } from "@/lib/credential/verify";
import { examCall } from "@/lib/exam/theory";
import { digitalCertificatePdf, type DigitalCredential } from "@/lib/nls/pdf";

export async function GET(_req: Request, { params }: { params: Promise<{ code: string }> }) {
  if (!(await getSessionUser())) return new Response("Unauthorized", { status: 401 });
  const code = decodeURIComponent((await params).code);
  if (!/^[A-Z0-9-]{8,40}$/.test(code)) return new Response("Not found", { status: 404 });
  const c = await examCall<DigitalCredential | null>("ap_my_credential", { p_code: code });
  if (!c || c.status !== "VALID") return new Response("Not found", { status: 404 });
  const bytes = await digitalCertificatePdf(c, `${await siteOrigin()}/xac-minh/${c.code}`);
  return new Response(Buffer.from(bytes), {
    headers: { "content-type": "application/pdf", "content-disposition": `attachment; filename="${c.code}.pdf"`, "cache-control": "private, no-store" },
  });
}
