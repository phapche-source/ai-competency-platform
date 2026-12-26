import { NextResponse, type NextRequest } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { reply, UUID } from "@/lib/exam/api";
import { createUserClient } from "@/lib/supabase/server";

/** Opens an evidence file: the database checks the right and logs the opening, then the browser gets a one-minute link. */
export async function GET(_: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id) || !(await getSessionUser())) return reply({ error: "NOT_AUTHORIZED" }, 403);
  const supabase = await createUserClient();
  const { data, error } = await supabase.rpc("nacato_evidence_open", { p_id: id });
  if (error || !data) return reply({ error: "NOT_AUTHORIZED" }, 403);
  const link = await supabase.storage.from("nacato-evidence").createSignedUrl(data.path, 60, { download: data.name });
  if (link.error) return reply({ error: "NOT_FOUND" }, 404);
  return NextResponse.redirect(link.data.signedUrl, { headers: { "cache-control": "no-store" } });
}
