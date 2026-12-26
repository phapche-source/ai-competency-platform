import Link from "next/link";
import { examErrorText, getT } from "@/i18n/server";
import { assignLevel, practicalOptions, practicalSchedule, type PracticalOptions } from "@/lib/exam/practical";
import { checkinIdentity } from "@/lib/candidate/profile";
import { ScheduleCard } from "./schedule";
import { PracticalStartForm } from "./start-form";
import { myPracticalResults } from "@/lib/exam/results";
import { PracticalResult } from "./practical-result";

export async function generateMetadata() {
  return { title: `${(await getT()).t("prac.title")}` };
}

export default async function PracticalHome() {
  const { t } = await getT();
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
  const level = eligible ? assignLevel(opts) : null;
  const id = await checkinIdentity();
  const schedule = await practicalSchedule().catch(() => null);
  const past = await myPracticalResults().catch(() => []);
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">{t("prac.title")}</h1>
        <p className="mt-2 max-w-3xl text-slate-600">{t("prac.lead")}</p>
      </div>
      {past?.map((r) => <PracticalResult key={r.session_id} r={r} />)}
      {schedule?.eligible && <ScheduleCard s={schedule} />}
      {opts.practical ? (
        <section className="card space-y-3">
          <p>{t(opts.practical.open ? "ops.pracOpen" : "ops.pracUsed", { level: opts.practical.level })}</p>
          <Link className="btn w-fit" href={opts.practical.open ? `/thuc-hanh/${opts.practical.session_id}` : "/dang-ky-thi"}>
            {t(opts.practical.open ? "ops.pracContinue" : "ops.pracBookAgain")}
          </Link>
        </section>
      ) : eligible ? (
        <>
          <p className="rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{t("prac.yourM", { m: opts.M ?? "—", level: opts.max_level ?? "—" })}</p>
          {!id.complete && <p className="card text-amber-800">{t("prac.needProfile")} <Link className="font-semibold underline" href="/ho-so">{t("profile.nav")}</Link></p>}
          {level ? <PracticalStartForm proposed={level} levels={opts.selectable_levels.map((code) => {
              return { code, tasks: opts.tasks.filter((x) => x.level_code === code).length, minutes: opts.minutes?.[code] ?? null };
            })} />
            : <p className="card text-slate-600">{t("prac.noTasks")}</p>}
        </>
      ) : (
        <p className="card text-slate-600">{t("prac.noTheory")} <Link className="text-[var(--brand)] underline" href="/thi">{t("nav.theory")}</Link></p>
      )}
    </div>
  );
}
