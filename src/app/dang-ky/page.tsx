import { AuthShell } from "@/components/auth-shell";
import { SignedInCard } from "@/components/signed-in-card";
import { getT } from "@/i18n/server";
import { getSessionUser } from "@/lib/auth";
import { safeNext } from "@/lib/origin";
import { SignUpForm } from "./sign-up-form";

export async function generateMetadata() {
  return { title: `${(await getT()).t("auth.signupTitle")} · AIVAC` };
}

export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const [{ next }, user] = await Promise.all([searchParams, getSessionUser().catch(() => null)]);
  return <AuthShell>{user ? <SignedInCard email={user.email ?? ""} next={safeNext(next ?? null)} /> : <SignUpForm />}</AuthShell>;
}
