import Link from "next/link";
import { loadFramework } from "@/lib/framework";
import { pickLang } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { StartForm } from "./start-form";

export async function generateMetadata() {
  return { title: `${(await getT()).t("exam.title")}` };
}

export default async function TheoryHome() {
  const [fw, { locale, t }] = await Promise.all([loadFramework(), getT()]);
  const other = locale === "vi" ? "en" : "vi";
  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold">{t("exam.title")}</h1>
        <p className="mt-2 max-w-3xl text-slate-600">{t("exam.intro")}</p>
        <p className="mt-2 text-sm"><Link className="text-[var(--brand)] underline" href="/ket-qua">{t("exam.myResults")}</Link></p>
      </div>
      <StartForm populations={fw.populations.map((p) => ({ code: p.code, main: pickLang(p.name, locale), sub: pickLang(p.name, other) }))} />
    </div>
  );
}
