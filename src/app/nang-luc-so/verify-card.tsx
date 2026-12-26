import Link from "next/link";
import { contentLang, dateLocale } from "@/i18n/config";
import { getT } from "@/i18n/server";
import type { Text } from "@/lib/nls/types";
import { publicClient } from "@/lib/supabase/public";

type Found = { found: boolean; code: string; status: "VALID" | "REVOKED"; holder: string; program: Text; level: Text & { band: Text | null }; framework: string; issued_at: string };

/** Codes of the digital-competency programmes start with NH-CN- or GV-CN-. */
export async function findDigitalCredential(code: string): Promise<Found | null> {
  if (!/^(NH|GV)-CN-[0-9A-Z-]{6,40}$/i.test(code)) return null;
  const { data } = await publicClient().rpc("ap_verify", { p_code: code });
  return (data as Found | null)?.found ? (data as Found) : null;
}

export async function DigitalVerify({ c }: { c: Found }) {
  const { t, locale } = await getT();
  const lang = contentLang(locale);
  const ok = c.status === "VALID";
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <h1 className="text-2xl font-bold">{t("nl.verifyTitle")}</h1>
      <div className={`card space-y-3 ${ok ? "border-emerald-300" : "border-red-300"}`}>
        <p className={`text-lg font-semibold ${ok ? "text-emerald-700" : "text-red-700"}`}>{ok ? `✓ ${t("nl.verifyValid")}` : t("nl.revoked")}</p>
        <dl className="grid grid-cols-[140px_1fr] gap-y-1 text-sm">
          <dt className="text-slate-500">{t("nl.verifyCode")}</dt><dd className="font-mono">{c.code}</dd>
          <dt className="text-slate-500">{t("cred.holder")}</dt><dd>{c.holder}</dd>
          <dt className="text-slate-500">{t("nl.program")}</dt><dd>{c.program[lang]}</dd>
          <dt className="text-slate-500">{t("cred.level")}</dt><dd>{c.level.band ? `${c.level.band[lang]} · ` : ""}{c.level[lang]}</dd>
          <dt className="text-slate-500">{t("cred.framework")}</dt><dd>{c.framework}</dd>
          <dt className="text-slate-500">{t("cred.issued")}</dt><dd>{new Date(c.issued_at).toLocaleDateString(dateLocale(locale), { timeZone: "Asia/Ho_Chi_Minh" })}</dd>
          <dt className="text-slate-500">{t("cred.issuer")}</dt><dd>AIVAC Việt Nam</dd>
        </dl>
        <p className="text-xs text-slate-500">{t("nl.notRecognised")}</p>
      </div>
      <Link href="/xac-minh" className="btn-ghost">{t("cred.check")}</Link>
    </div>
  );
}
