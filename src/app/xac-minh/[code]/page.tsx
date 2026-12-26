import { dateLocale } from "@/i18n/config";
import Link from "next/link";
import { getT } from "@/i18n/server";
import { verifyCredential } from "@/lib/credential/verify";
import { DigitalVerify, findDigitalCredential } from "@/app/nang-luc-so/verify-card";

export async function generateMetadata() {
  return { title: `${(await getT()).t("cred.verifyTitle")}`, robots: { index: false } };
}

export default async function VerifyCode({ params }: { params: Promise<{ code: string }> }) {
  const code = decodeURIComponent((await params).code).slice(0, 80);
  const { t, locale } = await getT();
  const digital = await findDigitalCredential(code);
  if (digital) return <DigitalVerify c={digital} />;
  const r = await verifyCredential(code, locale);
  const date = (d?: string | null) => (d ? new Date(d).toLocaleDateString(dateLocale(locale), { timeZone: "Asia/Ho_Chi_Minh" }) : "—");
  const active = r.found && /^active$/i.test(r.status ?? "");
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <h1 className="text-2xl font-bold">{t("cred.verifyTitle")}</h1>
      {!r.found ? (
        <div className="card border-red-200">
          <p className="font-semibold text-red-700">{t("cred.invalid")}</p>
          <p className="mt-1 text-sm text-slate-600">{r.message}</p>
        </div>
      ) : (
        <div className={`card space-y-3 ${active ? "border-emerald-300" : "border-amber-300"}`}>
          <p className={`text-lg font-semibold ${active ? "text-emerald-700" : "text-amber-700"}`}>{active ? `✓ ${t("cred.valid")}` : r.status_label}</p>
          {r.is_pilot && <p className="badge !bg-amber-100 !text-amber-800">{t("cred.pilot")}</p>}
          <dl className="grid grid-cols-[140px_1fr] gap-y-1 text-sm">
            <dt className="text-slate-500">{t("cred.code")}</dt><dd className="font-mono">{r.credential_code}</dd>
            <dt className="text-slate-500">{t("cred.holder")}</dt><dd>{r.holder_name}</dd>
            {r.holder_year_of_birth ? <><dt className="text-slate-500">{t("cred.yob")}</dt><dd>{r.holder_year_of_birth}</dd></> : null}
            <dt className="text-slate-500">{t("cred.level")}</dt><dd>{r.standard_level_code} · {r.awarded_title}</dd>
            <dt className="text-slate-500">{t("cred.framework")}</dt><dd>{r.framework_label ?? r.framework_code}</dd>
            <dt className="text-slate-500">{t("cred.issued")}</dt><dd>{date(r.issued_at)}</dd>
            <dt className="text-slate-500">{t("cred.expires")}</dt><dd>{date(r.expires_at)}</dd>
            <dt className="text-slate-500">{t("cred.status")}</dt><dd>{r.status_label}</dd>
            <dt className="text-slate-500">{t("cred.issuer")}</dt><dd>{r.issuing_authority}</dd>
          </dl>
          {r.notice && <p className="text-xs text-slate-500">{r.notice}</p>}
          <p className="text-xs text-slate-400">{t("cred.privacy")}</p>
        </div>
      )}
      <Link href="/xac-minh" className="btn-ghost">{t("cred.check")}</Link>
    </div>
  );
}
