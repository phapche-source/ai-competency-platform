import { AuthShell } from "@/components/auth-shell";
import { SignedInCard } from "@/components/signed-in-card";
import { getT } from "@/i18n/server";
import { getSessionUser } from "@/lib/auth";
import { safeNext } from "@/lib/origin";
import { LoginForm } from "./login-form";

export async function generateMetadata() {
  return { title: `${(await getT()).t("auth.login")} · AIVAC` };
}

export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string; email?: string; link?: string }> }) {
  const [{ next, email, link }, { t }, user] = await Promise.all([searchParams, getT(), getSessionUser().catch(() => null)]);
  return (
    <AuthShell>
      {user
        ? <SignedInCard email={user.email ?? ""} next={safeNext(next ?? null)} />
        : <LoginForm next={next ?? "/"} email={email ?? ""} notice={link === "expired" ? t("acct.linkExpired") : null} />}
    </AuthShell>
  );
}
