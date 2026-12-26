import { getSessionUser, hasAnyRole } from "@/lib/auth";
import { RULE_VIEW } from "@/lib/ops/levels";
import { UUID } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";

/** The whole decision record as one file, for an auditor. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getSessionUser();
  if (!user || !hasAnyRole(user, RULE_VIEW) || !UUID.test(id)) return new Response("Not found", { status: 404 });
  const { data, error } = await (await createUserClient()).rpc("app_decision_trace", { p_session_id: id });
  if (error || !data) return new Response("Not found", { status: 404 });
  return new Response(JSON.stringify(data, null, 2), {
    headers: { "content-type": "application/json; charset=utf-8", "content-disposition": `attachment; filename="ho-so-${String(data.session.code).replace(/[^\w-]/g, "")}.json"`, "cache-control": "no-store" },
  });
}
