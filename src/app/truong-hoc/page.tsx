import Link from "next/link";
import { ActionForm } from "@/app/quan-tri/action-form";
import { getT } from "@/i18n/server";
import { vnDate } from "@/lib/ops/dates";
import { mySchool } from "./data";
import { school } from "./school";

export default async function Tasks() {
  const [s, { t, locale }] = await Promise.all([mySchool(), getT()]);
  if (!s) return null;
  return (
    <div className="space-y-5">
      <p className="max-w-3xl text-slate-600">{t("sc.lead")}</p>
      {!s.ready ? <p className="card text-amber-800">{t("sc.notReady")} <Link className="underline" href="/truong-hoc/an-toan">{t("sc.nav.safety")}</Link></p> : (
        <details className="card"><summary className="cursor-pointer font-semibold">{t("sc.newTask")}</summary>
          <ActionForm action={school.bind(null, "taskCreate")} submit={t("sc.give")} className="mt-3 space-y-3">
            <label className="block">{t("sc.tTitle")}<input name="title" required minLength={5} maxLength={200} className="input mt-1" /></label>
            <label className="block">{t("sc.tText")}<textarea name="text" required minLength={20} maxLength={20000} className="input mt-1 min-h-28" /></label>
            <fieldset className="space-y-1"><legend>{t("sc.domains")}</legend>{s.domains.map((d) => <label key={d.code} className="flex gap-2"><input type="checkbox" name="domains" value={d.code} />{d.code} {locale === "vi" ? d.name.vi : d.name.en}</label>)}</fieldset>
            <div className="grid gap-3 sm:grid-cols-4">
              <label>{t("sc.from")}<input name="from" type="number" min={1} max={12} required defaultValue={1} className="input mt-1" /></label>
              <label>{t("sc.to")}<input name="to" type="number" min={1} max={12} required defaultValue={12} className="input mt-1" /></label>
              <label>{t("sc.cls")}<input name="class" maxLength={40} className="input mt-1" /></label>
              <label>{t("sc.due")}<input name="due" type="date" className="input mt-1" /></label>
            </div>
            <label className="block">{t("sc.sup")}<select name="sup" className="input mt-1">{(["LED", "SUPERVISED", "INDEPENDENT"] as const).map((x) => <option key={x} value={x}>{t(`sc.s.${x}`)}</option>)}</select></label>
            <label className="block">{t("sc.ai")}<textarea name="ai" required minLength={10} maxLength={2000} className="input mt-1 min-h-16" /></label>
            <label className="flex gap-2"><input type="checkbox" name="group" value="1" />{t("sc.group")}</label>
            <p className="text-slate-500">{t("sc.onlyConsent")}</p>
          </ActionForm>
        </details>
      )}
      {!s.tasks.length && <p className="card text-slate-500">{t("wk.none")}</p>}
      <div className="grid gap-4 md:grid-cols-2">
        {s.tasks.map((x) => (
          <Link key={x.id} href={`/truong-hoc/nhiem-vu/${x.id}`} className={`card lift block space-y-1 ${x.status === "CLOSED" ? "opacity-60" : ""}`}>
            <b className="text-base text-[var(--navy)]">{x.title}</b>{x.status === "CLOSED" && <span className="badge ml-2">{t("sc.closed")}</span>}
            <span className="block text-slate-500">{x.domains.join(", ")} · {t("sc.grade")} {x.grade_from}-{x.grade_to}{x.due_on && ` · ${t("sc.due")} ${vnDate(locale, x.due_on)}`}</span>
            <span className="block">{t("sc.teacher", { n: x.teacher })} · {t("sc.progress", { a: x.final, b: x.total })}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
