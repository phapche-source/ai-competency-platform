import Link from "next/link";
import { notFound } from "next/navigation";
import { pickLang } from "@/i18n/config";
import { examErrorText, getT } from "@/i18n/server";
import { myTheoryResults } from "@/lib/exam/theory";
import { loadFramework } from "@/lib/framework";
import { ResultCard } from "@/app/ket-qua/result-card";

export async function generateMetadata() {
  return { title: `${(await getT()).t("result.submittedTitle")} · V-THRIVE` };
}

export default async function SessionResult({ params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await params;
  const [fw, { locale, t }] = await Promise.all([loadFramework(), getT()]);
  let r;
  try {
    r = (await myTheoryResults()).find((x) => x.session_id === sessionId);
  } catch (e) {
    return <p className="card text-red-700">{await examErrorText(e, "result.loadError")}</p>;
  }
  if (!r) notFound();
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">{t("result.submittedTitle")}</h1>
      <ResultCard r={r} detailed domains={fw.domains.map((d) => ({ code: d.code, name: pickLang(d.name, locale) }))} />
      <Link href="/ket-qua" className="btn-ghost">{t("result.all")}</Link>
    </div>
  );
}
