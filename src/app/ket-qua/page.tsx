import Link from "next/link";
import { pickLang } from "@/i18n/config";
import { examErrorText, getT } from "@/i18n/server";
import { myTheoryResults } from "@/lib/exam/theory";
import { loadFramework } from "@/lib/framework";
import { ResultCard } from "./result-card";
import { myPracticalResults } from "@/lib/exam/results";
import { LevelProfiles } from "./level-profiles";
import { PracticalResult } from "@/app/thuc-hanh/practical-result";

export async function generateMetadata() {
  return { title: `${(await getT()).t("result.mine")} · V-THRIVE` };
}

export default async function MyResults() {
  const [fw, { locale, t }] = await Promise.all([loadFramework(), getT()]);
  const domains = fw.domains.map((d) => ({ code: d.code, name: pickLang(d.name, locale) }));
  let results;
  try {
    results = await myTheoryResults();
  } catch (e) {
    return <p className="card text-red-700">{await examErrorText(e, "result.loadError")}</p>;
  }
  const practical = await myPracticalResults().catch(() => []);
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-2xl font-bold">{t("result.mine")}</h1>
        <Link href="/phuc-khao" className="text-sm text-[var(--brand)] underline">{t("cx.ap.link")}</Link>
      </div>
      {practical?.map((r) => <PracticalResult key={r.session_id} r={r} />)}
      <LevelProfiles names={Object.fromEntries(domains.map((d) => [d.code, d.name]))} codes={Object.fromEntries((practical ?? []).map((r) => [r.session_id, r.session_code ?? ""]))} />
      {!results?.length ? (
        <p className="card text-slate-600">{t("result.none")} <Link href="/thi" className="text-[var(--brand)] underline">{t("result.startNow")}</Link></p>
      ) : results.map((r) => <ResultCard key={r.session_id} r={r} domains={domains} />)}
    </div>
  );
}
