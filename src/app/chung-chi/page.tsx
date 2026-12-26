import { dateLocale } from "@/i18n/config";
import Link from "next/link";
import { getT } from "@/i18n/server";
import { myCredentials } from "@/lib/credential/verify";

export async function generateMetadata() {
  return { title: `${(await getT()).t("cred.mine")} · V-THRIVE` };
}

export default async function MyCredentialsPage() {
  const { t, locale } = await getT();
  const list = await myCredentials();
  const date = (d?: string | null) => (d ? new Date(d).toLocaleDateString(dateLocale(locale), { timeZone: "Asia/Ho_Chi_Minh" }) : "—");
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{t("cred.mine")}</h1>
      {list === "not_ready" ? <p className="card text-amber-800">{t("cred.notReady")}</p>
        : !list.length ? <p className="card text-slate-600">{t("cred.mineNone")}</p>
        : list.map((c) => (
          <div key={c.credential_code} className="card flex flex-wrap items-center gap-4">
            <div>
              <p className="font-semibold">{c.level} · {c.awarded_title} {c.is_pilot && <span className="badge !bg-amber-100 !text-amber-800">{t("cred.pilot")}</span>}</p>
              <p className="text-sm text-slate-500">{c.credential_code} · {t("cred.issued")} {date(c.issued_at)} · {t("cred.expires")} {date(c.expires_at)}</p>
            </div>
            <div className="ml-auto flex gap-2">
              <Link className="btn-ghost" href={`/xac-minh/${c.verification_token || c.credential_code}`}>{t("cred.share")}</Link>
              <a className="btn" href={`/chung-chi/${encodeURIComponent(c.credential_code)}/pdf`}>{t("cred.download")}</a>
            </div>
          </div>
        ))}
    </div>
  );
}
