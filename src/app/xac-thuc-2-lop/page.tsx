import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth-shell";
import { Messages } from "@/i18n/sections";
import { getT } from "@/i18n/server";
import { getSessionUser } from "@/lib/auth";
import { safeNext } from "@/lib/origin";
import { CodeForm } from "./code-form";

export async function generateMetadata() {
  return { title: `${(await getT()).t("mfa.askTitle")} · AIVAC` };
}

export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const [{ next }, user] = await Promise.all([searchParams, getSessionUser()]);
  const to = safeNext(next) || "/";
  if (!user) redirect(`/dang-nhap?next=${encodeURIComponent(to)}`);
  if (user.mfa !== "challenge") redirect(to);
  return <Messages sections={["mfa"]}><AuthShell><CodeForm next={to} /></AuthShell></Messages>;
}
