import "server-only";
import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { publicClient } from "@/lib/supabase/public";
import { createUserClient } from "@/lib/supabase/server";

export type PublicCredential = {
  found: boolean; rate_limited?: boolean; message?: string;
  credential_code?: string; credential_type?: string; holder_name?: string; holder_year_of_birth?: number | null;
  framework_label?: string; framework_code?: string; framework_stage?: string; standard_level_code?: string;
  awarded_title?: string; issued_at?: string; expires_at?: string | null; status?: string; status_label?: string;
  is_pilot?: boolean; is_usa_ii_credit?: boolean; issuing_authority?: string; notice?: string;
};

export type MyCredential = {
  credential_code: string; verification_token: string; awarded_title: string; level: string | number;
  issued_at: string; expires_at: string | null; status: string; is_pilot: boolean; holder_name: string;
  framework_label?: string | null;
};

/** Per-visitor key for the DB's lookup rate limit: a hash of the IP, never the IP itself. */
async function clientHint() {
  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";
  return createHash("sha256").update(`vthrive:${ip}`).digest("hex").slice(0, 24);
}

export async function verifyCredential(code: string, locale: "vi" | "en"): Promise<PublicCredential> {
  const { data, error } = await publicClient().rpc("vthrive_verify_credential_public", {
    p_code: code, p_client_hint: await clientHint(), p_locale: locale === "en" ? "en-US" : "vi-VN",
  });
  if (error) return { found: false, message: error.message };
  return data as PublicCredential;
}

export async function myCredentials(): Promise<MyCredential[] | "not_ready"> {
  const supabase = await createUserClient();
  const { data, error } = await supabase.rpc("app_my_credentials");
  if (error) return /does not exist|could not find/i.test(error.message) ? "not_ready" : [];
  return (data as MyCredential[] | null) ?? [];
}

export async function siteOrigin() {
  const h = await headers();
  return `${h.get("x-forwarded-proto") ?? "https"}://${h.get("x-forwarded-host") ?? h.get("host")}`;
}
