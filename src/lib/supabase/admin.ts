import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { env } from "@/lib/env";

let cached: SupabaseClient | null = null;

/**
 * Service-role client. Server-only: never import from a Client Component.
 * Every caller must check the user's role first (see requireRole in lib/auth).
 */
export function adminClient(): SupabaseClient {
  if (!cached) {
    cached = createClient(env.supabaseUrl(), env.serviceRoleKey(), {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return cached;
}
