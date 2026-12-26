import type { NextRequest } from "next/server";
import type { MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { getSessionUser } from "@/lib/auth";
import { UUID } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";
import { ext, render } from "@/lib/work/render";
import { scan } from "@/lib/work/scan";

const refuse = (status: number, text: string) => new Response(text, { status, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });

/** Shows one submitted file inside the page. Every opening is written to the view log by the database. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ sessionId: string; seq: string; n: string }> }) {
  const { sessionId, seq, n } = await params;
  if (!UUID.test(sessionId) || !/^\d{1,2}$/.test(seq) || !/^\d{1,3}$/.test(n)) return refuse(400, "BAD_REQUEST");
  if (!(await getSessionUser())) return refuse(401, "NOT_AUTHENTICATED");
  const supabase = await createUserClient();
  // Older papers keep all files on the session itself; they are addressed as task 0.
  const { data, error } = await supabase.rpc("app_work_file_open", { p_session_id: sessionId, p_seq: Number(seq) || null, p_index: Number(n) });
  if (error) return refuse(/NO_ROLE|FILE_BLOCKED/.test(error.message) ? 403 : 404, error.message);
  const path = (data as { path: string }).path.replace(/^practical-submissions\//, "");
  const file = await supabase.storage.from("practical-submissions").download(path);
  if (!file.data) return refuse(404, "NOT_FOUND");
  const bytes = await file.data.arrayBuffer();
  // Candidates can reach the storage without our upload page, so what counts is this check, made each time staff open the file.
  const checked = await scan(path, bytes);
  const kept = await supabase.rpc("app_file_record", { p_path: path, p_size: checked.size, p_sha256: checked.sha256, p_verdict: checked.verdict, p_findings: checked.findings });
  if (checked.verdict === "BLOCKED" && !(kept.data as { allowed?: boolean } | null)?.allowed) {
    const { t } = await getT();
    return refuse(403, `${t("pf.held")} ${checked.findings.map((x) => t(`pf.f.${x.code}` as MessageKey)).join(" ")}`);
  }
  // Plain text for the sealed Python frame; never shown as a page.
  if (req.nextUrl.searchParams.has("raw") && ["py", "ipynb", "csv", "txt", "json", "tsv", "md"].includes(ext(path)))
    return new Response(bytes, { headers: { "content-type": "text/plain; charset=utf-8", "content-disposition": "attachment", "x-content-type-options": "nosniff", "cache-control": "private, no-store" } });
  const out = await render(path, bytes);
  return new Response(out.body, {
    headers: {
      "content-type": out.type, "content-disposition": "inline", "x-content-type-options": "nosniff", "cache-control": "private, no-store", "x-frame-options": "SAMEORIGIN",
      "content-security-policy": out.type.startsWith("text/html") ? "default-src 'none'; style-src 'unsafe-inline'; sandbox" : "default-src 'none'; style-src 'unsafe-inline'; object-src 'self'; plugin-types application/pdf",
    },
  });
}
