import "server-only";
import { publicClient } from "@/lib/supabase/public";

/** Closes exams whose time ran out while the candidate was away, so they are scored without a new visit. */
export async function closeExpiredSessions(): Promise<{ theory: number; practical: number; failed: number }> {
  const secret = process.env.EMAIL_WORKER_SECRET ?? "";
  if (secret.length < 24) return { theory: 0, practical: 0, failed: 0 };
  const { data, error } = await publicClient().rpc("app_close_expired_sessions", { p_secret: secret, p_limit: 50 });
  if (error) throw new Error(error.message);
  return data as { theory: number; practical: number; failed: number };
}
