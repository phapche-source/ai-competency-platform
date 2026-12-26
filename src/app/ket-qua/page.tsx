import Link from "next/link";
import { pickLang } from "@/i18n/config";
import { examErrorText, getT } from "@/i18n/server";
import { myTheoryResults } from "@/lib/exam/theory";
import { loadFramework } from "@/lib/framework";
import { ResultCard } from "./result-card";
import { myCases, myPracticalResults } from "@/lib/exam/results";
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
  const [practical, cases] = await Promise.all([myPracticalResults().catch(() => []), myCases()]);
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">{t("result.mine")}</h1>
      {cases.length > 0 && <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">{t(cases.some((c) => !c.decision) ? "cs.banner" : "cs.bannerDone")} <Link href="/ket-qua/xem-xet" className="font-medium underline">{t("cs.open")}</Link></p>}
      {practical?.map((r) => <PracticalResult key={r.session_id} r={r} />)}
      {!results?.length ? (
        <p className="card text-slate-600">{t("result.none")} <Link href="/thi" className="text-[var(--brand)] underline">{t("result.startNow")}</Link></p>
      ) : results.map((r) => <ResultCard key={r.session_id} r={r} domains={domains} />)}
    </div>
  );
}
