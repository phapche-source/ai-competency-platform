import { getT } from "@/i18n/server";
import { LoginForm } from "./login-form";

export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string; email?: string; link?: string }> }) {
  const { next, email, link } = await searchParams;
  const { t } = await getT();
  return <LoginForm next={next ?? "/"} email={email ?? ""} notice={link === "expired" ? t("acct.linkExpired") : null} />;
}
