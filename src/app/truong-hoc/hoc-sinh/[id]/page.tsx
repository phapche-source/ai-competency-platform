import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/app/quan-tri/action-form";
import { TwoStep } from "@/app/quan-tri/two-step";
import { getT } from "@/i18n/server";
import { vnTime } from "@/lib/ops/dates";
import type { Profile } from "@/lib/ops/school";
import { UUID } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";
import { ProfileTable } from "../../profile-table";
import { PupilForm } from "../../pupil-form";
import { school } from "../../school";

type Data = {
  pupil: NonNullable<Parameters<typeof PupilForm>[0]["p"]>; admin: boolean; profile: Profile;
  stage: { code: string; name_vi: string; name: string; min_level: string; max_level: string; age: number };
  work: { task_id: string; title: string; support: 0 | 1 | 2 | 3; final: Record<string, string>; at: string }[];
  reports: { id: string; message: string; status: "PROPOSED" | "APPROVED" | "REVOKED"; mine: boolean; by: string; at: string; token: string | null; expires_at: string | null; opened_at: string | null }[];
};

export default async function Pupil({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const [{ t, locale }, supabase] = await Promise.all([getT(), createUserClient()]);
  const { data } = await supabase.rpc("app_school_pupil", { p_id: id });
  if (!data) notFound();
  const d = data as Data;
  return (
    <div className="space-y-5">
      <Link href="/truong-hoc/hoc-sinh" className="text-[var(--brand)] underline">{t("wk.back")}</Link>
      <section className="card space-y-1">
        <h2 className="text-lg font-bold">{d.pupil.full_name}</h2>
        <p>{t("sc.grade")} {d.pupil.grade}{d.pupil.class_name && ` · ${d.pupil.class_name}`} · {t("sc.age", { n: d.stage.age })} · {t("sc.stage")} <b>{d.stage.code}</b> {locale === "vi" ? d.stage.name_vi : d.stage.name}, {t("sc.range", { a: d.stage.min_level, b: d.stage.max_level })}</p>
        {d.pupil.age_note && <p className="text-slate-600">{d.pupil.age_note}</p>}
        <details><summary className="cursor-pointer text-[var(--brand)] underline">{t("sc.edit")}</summary><PupilForm p={d.pupil} /></details>
      </section>
      <section className="card space-y-2"><h2 className="text-base font-semibold">{t("sc.profile")}</h2><ProfileTable rows={d.profile} /></section>
      <section className="card space-y-2">
        <h2 className="text-base font-semibold">{t("sc.works")}</h2>
        {!d.work.length && <p className="text-slate-500">{t("wk.none")}</p>}
        {d.work.map((w) => <p key={w.task_id}><Link className="text-[var(--brand)] underline" href={`/truong-hoc/nhiem-vu/${w.task_id}`}>{w.title}</Link> · {Object.entries(w.final).map(([k, v]) => `${k}: ${v === "L0" ? t("sc.lv.L0") : v}`).join(", ")} · {t(`sc.sl.s${w.support}`)}</p>)}
      </section>
      <section className="card space-y-3">
        <h2 className="text-base font-semibold">{t("sc.report")}</h2>
        {d.reports.map((r) => (
          <article key={r.id} className="space-y-1 border-t border-slate-100 pt-3">
            <p><span className="badge">{t(`sc.rs.${r.status}`)}</span> {t("wk.by", { name: r.by, at: vnTime(locale, r.at) })}{r.opened_at && ` · ${t("sc.seen")} ${vnTime(locale, r.opened_at)}`}</p>
            <p className="whitespace-pre-line">{r.message}</p>
            {r.token && <><p>{t("sc.link", { at: vnTime(locale, r.expires_at) })}: <Link prefetch={false} className="break-all text-[var(--brand)] underline" href={`/bao-cao-hoc-sinh/${r.token}`}>/bao-cao-hoc-sinh/{r.token}</Link></p><p className="text-xs text-slate-500">{t("sc.linkHint")}</p></>}
            {d.admin && r.status === "PROPOSED" && <TwoStep id={r.id} mine={r.mine} action={school.bind(null, "reportDecide")} acceptLabel={t("sc.approve")} />}
            {d.admin && r.status === "APPROVED" && <ActionForm action={school.bind(null, "reportDecide")} ghost submit={t("sc.revoke")}><input type="hidden" name="id" value={r.id} /></ActionForm>}
          </article>
        ))}
        <ActionForm action={school.bind(null, "reportPrepare")} submit={t("sc.prepare")} ghost>
          <input type="hidden" name="id" value={id} />
          <textarea name="message" required minLength={20} maxLength={5000} className="input min-h-24" aria-label={t("sc.message")} placeholder={t("sc.message")} />
        </ActionForm>
      </section>
    </div>
  );
}
