import type { NextRequest } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { UUID } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";
import { render } from "@/lib/work/render";

const refuse = (status: number, text: string) => new Response(text, { status, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });

/** Shows one submitted file inside the page. Every opening is written to the view log by the database. */
export async function GET(_: NextRequest, { params }: { params: Promise<{ sessionId: string; seq: string; n: string }> }) {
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
  const out = await render(path, await file.data.arrayBuffer());
  return new Response(out.body, {
    headers: {
      "content-type": out.type, "content-disposition": "inline", "x-content-type-options": "nosniff", "cache-control": "private, no-store", "x-frame-options": "SAMEORIGIN",
      "content-security-policy": out.type.startsWith("text/html") ? "default-src 'none'; style-src 'unsafe-inline'; sandbox" : "default-src 'none'; style-src 'unsafe-inline'; object-src 'self'; plugin-types application/pdf",
    },
  });
}
