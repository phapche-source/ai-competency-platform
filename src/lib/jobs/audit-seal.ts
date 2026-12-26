import "server-only";
import { publicClient } from "@/lib/supabase/public";

export async function sealAuditLog(): Promise<{ sealed: number }> {
  const { data, error } = await publicClient().rpc("app_audit_seal", { p_secret: process.env.EMAIL_WORKER_SECRET ?? "" });
  if (error) throw new Error(error.message);
  return data as { sealed: number };
}
