import Link from "next/link";
import { redirect } from "next/navigation";
import { ActionForm } from "@/app/quan-tri/action-form";
import { getSessionUser } from "@/lib/auth";
import { getT } from "@/i18n/server";
import { examCall } from "@/lib/exam/theory";
import type { Home } from "@/lib/nls/types";
import { mockVneidAction } from "../actions";

export async function generateMetadata() {
  return { title: (await getT()).t("nl.vneid"), robots: { index: false } };
}

/** Stand-in for the VNeID sign-in while there is no permission to connect. It never asks for a number or a password. */
export default async function VneidTrial() {
  const { t } = await getT();
  if (!(await getSessionUser())) redirect("/dang-nhap?next=/nang-luc-so/vneid");
  const { vneid } = await examCall<Home>("ap_home", {});
  if (vneid.mode !== "MOCK") redirect("/nang-luc-so");
  return (
    <div className="mx-auto max-w-lg space-y-4">
      <p className="rounded-lg bg-amber-100 px-4 py-3 text-center text-sm font-semibold text-amber-900">{t("nl.vneidBanner")}</p>
      <div className="card space-y-4">
        <h1 className="text-xl font-bold">{t("nl.vneidTitle")}</h1>
        <p className="text-sm text-slate-600">{t("nl.vneidExplain")}</p>
        <ActionForm action={mockVneidAction} submit={t("nl.vneidDo")} />
        <Link href="/nang-luc-so" className="text-sm text-[var(--brand)] underline">{t("nl.back")}</Link>
      </div>
    </div>
  );
}
