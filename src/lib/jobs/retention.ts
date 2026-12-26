import "server-only";
import { publicClient } from "@/lib/supabase/public";

export async function runRetention() {
  const { data, error } = await publicClient().rpc("app_retention_job", { p_secret: process.env.EMAIL_WORKER_SECRET ?? "" });
  if (error) throw new Error(error.message);
  return data as { off?: boolean; runs?: { done: number; held: number }[] };
}
