import "server-only";
import { headers } from "next/headers";
import type { SupabaseClient } from "@supabase/supabase-js";
import { publicClient } from "@/lib/supabase/public";

/** The account has an authenticator app and this session has not passed the code yet. */
export async function needsSecondStep(supabase: SupabaseClient): Promise<boolean> {
  const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  return data?.nextLevel === "aal2" && data.currentLevel !== "aal2";
}

/** Remembers the browser and address of this session, shown to its owner under Account security. */
export async function noteDevice(supabase: SupabaseClient) {
  const h = await headers();
  const { error } = await supabase.rpc("app_session_touch", {
    p_user_agent: h.get("user-agent"), p_ip: (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip"),
  });
  // Signing in must work even when this note cannot be written.
  if (error) console.error("[session] device not recorded:", error.message);
}

/** "Chrome · Windows" from a user-agent string. */
export function deviceName(ua: string | null): string {
  if (!ua) return "?";
  const browser = /Edg\//.test(ua) ? "Edge" : /OPR\//.test(ua) ? "Opera" : /coc_coc/i.test(ua) ? "Cốc Cốc" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : ua.split(/[ /]/)[0];
  const os = /iPhone/.test(ua) ? "iPhone" : /iPad/.test(ua) ? "iPad" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows" : /Mac OS X/.test(ua) ? "Mac" : /Linux/.test(ua) ? "Linux" : "";
  return [browser, os].filter(Boolean).join(" · ");
}

/** Counts wrong passwords, so a burst against one account opens a security incident. Never blocks the sign-in page. */
export async function noteFailedSignIn(email: string) {
  const secret = process.env.EMAIL_WORKER_SECRET ?? "";
  if (secret.length < 24) return;
  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip");
  await publicClient().rpc("app_signin_failed", { p_secret: secret, p_email: email, p_ip: ip });
}
