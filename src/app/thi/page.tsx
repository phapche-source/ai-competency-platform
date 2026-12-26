import Link from "next/link";
import { loadFramework } from "@/lib/framework";
import { pickLang } from "@/i18n/config";
import { examErrorText, getT } from "@/i18n/server";
import { getSessionUser } from "@/lib/auth";
import { myCandidateProfile } from "@/lib/candidate/profile";
import { examAccess } from "@/lib/exam/theory";
import { OfficialCard, TrialForm } from "./start-form";

export async function generateMetadata() {
  return { title: `${(await getT()).t("exam.title")}` };
}

export default async function TheoryHome() {
  const [fw, { locale, t }] = await Promise.all([loadFramework(), getT()]);
  const other = locale === "vi" ? "en" : "vi";
  const user = await getSessionUser();
  const [profile, access] = user
    ? await Promise.all([myCandidateProfile(), examAccess().catch(async (e) => ({ error: await examErrorText(e, "exam.errOpen") }))])
    : [null, null];
  const needProfile = profile !== "not_ready" && !(profile && profile.has_portrait && profile.has_cccd);
  const populations = fw.populations.map((p) => ({ code: p.code, main: pickLang(p.name, locale), sub: pickLang(p.name, other) }));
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
      {!user ? <Link className="btn" href="/dang-nhap?next=/thi">{t("nav.login")}</Link>
        : !access || "error" in access ? <p className="card text-red-700">{access?.error}</p> : (
        <>
          <section className="space-y-3">
            <div>
              <h2 className="text-lg font-semibold">{t("gate.officialTitle")}</h2>
              <p className="max-w-3xl text-sm text-slate-600">{t("gate.officialLead")}</p>
            </div>
            {access.official.map((x) => <OfficialCard key={x.booking_code} exam={x} name={populations.find((p) => p.code === x.population)?.main ?? ""} />)}
            {!access.official.length && <Link className="btn-ghost" href="/dang-ky-thi">{t("gate.register")}</Link>}
          </section>
          <section className="space-y-4 border-t border-slate-200 pt-6">
            <div>
              <h2 className="text-lg font-semibold">{t("gate.trialTitle")}</h2>
              <p className="max-w-3xl text-sm text-slate-600">{t("gate.trialLead")}</p>
            </div>
            {access.trials.length
              ? <TrialForm populations={populations} rounds={access.trials} askGuardian={access.minor === true && !access.guardian_ok} />
              : <p className="card text-sm text-slate-600">{t("gate.trialNone")}</p>}
          </section>
        </>
      )}
    </div>
  );
}
