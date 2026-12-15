import Link from "next/link";
import { loadFramework } from "@/lib/framework";
import { pickLang } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { getSessionUser } from "@/lib/auth";
import { myCandidateProfile } from "@/lib/candidate/profile";
import { StartForm } from "./start-form";

export async function generateMetadata() {
  return { title: `${(await getT()).t("exam.title")}` };
}

export default async function TheoryHome() {
  const [fw, { locale, t }] = await Promise.all([loadFramework(), getT()]);
  const other = locale === "vi" ? "en" : "vi";
  const user = await getSessionUser();
  const profile = user ? await myCandidateProfile() : null;
  const needProfile = profile !== "not_ready" && !(profile && profile.has_portrait && profile.has_cccd);
  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold">{t("exam.title")}</h1>
        <p className="mt-2 max-w-3xl text-slate-600">{t("exam.intro")}</p>
        <p className="mt-2 text-sm"><Link className="text-[var(--brand)] underline" href="/ket-qua">{t("exam.myResults")}</Link></p>
      </div>
      {user && needProfile && (
        <p className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800">
          {t("profile.needProfile")} <Link href="/ho-so" className="font-semibold underline">{t("profile.goProfile")}</Link>
        </p>
      )}
      <StartForm populations={fw.populations.map((p) => ({ code: p.code, main: pickLang(p.name, locale), sub: pickLang(p.name, other) }))} />
    </div>
  );
}
