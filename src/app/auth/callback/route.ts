import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createUserClient } from "@/lib/supabase/server";
import { needsSecondStep, noteDevice } from "@/lib/mfa";
import { requestOrigin, safeNext } from "@/lib/origin";

/**
 * Landing page for links in Supabase emails (confirm signup, reset password).
 * Handles both the PKCE "?code=" link and the "?token_hash=&type=" link, then goes to ?next.
 */
export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const origin = await requestOrigin();
  const next = safeNext(p.get("next")) || "/";
  const supabase = await createUserClient();
  let ok = false;
  if (p.get("code")) {
    ok = !(await supabase.auth.exchangeCodeForSession(p.get("code")!)).error;
  } else if (p.get("token_hash") && p.get("type")) {
    ok = !(await supabase.auth.verifyOtp({ token_hash: p.get("token_hash")!, type: p.get("type") as EmailOtpType })).error;
  }
  if (!ok) return NextResponse.redirect(`${origin}/dang-nhap?link=expired&next=${encodeURIComponent(next)}`);
  await noteDevice(supabase);
  if (await needsSecondStep(supabase)) return NextResponse.redirect(`${origin}/xac-thuc-2-lop?next=${encodeURIComponent(next)}`);
  return NextResponse.redirect(`${origin}${next}${next.includes("?") ? "&" : "?"}welcome=1`);
}
