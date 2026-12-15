import Link from "next/link";
import { examErrorText, getT } from "@/i18n/server";
import { practicalOptions, type PracticalOptions } from "@/lib/exam/practical";
import { PracticalStartForm } from "./start-form";

export async function generateMetadata() {
  return { title: `${(await getT()).t("prac.title")}` };
}

export default async function PracticalHome() {
  const { t, locale } = await getT();
  let opts: PracticalOptions;
  try {
    opts = await practicalOptions();
  } catch (e) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-bold">{t("prac.title")}</h1>
        <p className="card text-amber-800">{await examErrorText(e, "exam.errOpen")}</p>
      </div>
    );
  }
  const eligible = opts.selectable_levels?.length > 0;
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">{t("prac.title")}</h1>
        <p className="mt-2 max-w-3xl text-slate-600">{t("prac.lead")}</p>
      </div>
      {eligible ? (
        <>
          <p className="rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{t("prac.yourM", { m: opts.M ?? "—", level: opts.max_level ?? "—" })}</p>
          <PracticalStartForm levels={opts.selectable_levels}
            tasks={opts.tasks.map((x) => ({ id: x.task_id, level: x.level_code, code: x.task_code, title: locale === "en" ? x.title_en || x.title_vi : x.title_vi || x.title_en, duration: x.duration_text }))} />
        </>
      ) : (
        <p className="card text-slate-600">{t("prac.noTheory")} <Link className="text-[var(--brand)] underline" href="/thi">{t("nav.theory")}</Link></p>
      )}
    </div>
  );
}
