import Link from "next/link";
import { notFound } from "next/navigation";
import { hasAnyRole, requireRole } from "@/lib/auth";
import { getT } from "@/i18n/server";
import { vnTime } from "@/lib/ops/dates";
import { PANEL_ROLES } from "@/lib/ops/practical";
import type { Criterion } from "@/lib/ops/shared";
import { rpcError, UUID } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";
import { ActionForm } from "../../../action-form";
import { LevelPicks } from "../../../level-picks";
import { ops } from "../../../ops";
import { WorkFiles } from "../../../work-files";

type Page = {
  code: string; level: string; task_status: string; round: number; result: "PASS" | "FAIL" | null; need: number; on_panel: boolean; criteria: Criterion[];
  task: { title_vi: string; title_en: string; scenario_vi: string | null; scenario_en: string | null } | null;
  work: { text: string | null; files: string[] | null; ai_log: string | null } | null;
  defense: { scheduled_at: string | null; meeting_url: string | null; status: string } | null;
  panel: { user_id: string; name: string; me: boolean; marked_at: string | null; levels: Record<string, string> | null; critical: boolean | null; comment: string | null }[];
  minutes: { round: number; questions: string; conclusion: "PASS" | "FAIL" | "REDO"; note: string; at: string; by: string }[];
  people: { id: string; name: string }[] | null;
};

export default async function DefencePanel({ params }: { params: Promise<{ sessionId: string; seq: string }> }) {
  const user = await requireRole([...PANEL_ROLES, "PRODUCT_OWNER"]);
  const { sessionId, seq } = await params;
  if (!UUID.test(sessionId) || !/^\d{1,2}$/.test(seq)) notFound();
  const [{ t, locale }, supabase] = await Promise.all([getT(), createUserClient()]);
  const { data, error } = await supabase.rpc("app_defense_page", { p_session_id: sessionId, p_seq: Number(seq) });
  if (error) return <p className="card text-red-700">{rpcError(t, error)}</p>;
  const d = data as Page;
  const manage = hasAnyRole(user, ["EXAM_BOARD", "EXAM_OPS"]) && !d.result;
  const me = d.panel.find((x) => x.me);
  const hidden = <><input type="hidden" name="session" value={sessionId} /><input type="hidden" name="seq" value={seq} /></>;
  const en = locale === "en";
  return (
    <div className="space-y-5 text-sm">
      <Link href={hasAnyRole(user, ["EXAM_BOARD", "EXAM_OPS", "PRODUCT_OWNER"]) ? "/quan-tri/bao-ve" : "/quan-tri/cham-thi"} className="text-[var(--brand)] underline">{t("wk.back")}</Link>
      <div>
        <h1 className="text-2xl font-bold">{t("pr.panelTitle")} · {d.code} · {d.level}</h1>
        <p className="mt-1">{en ? d.task?.title_en || d.task?.title_vi : d.task?.title_vi || d.task?.title_en}</p>
        <p className="text-slate-600">{t("pr.meeting")}: {vnTime(locale, d.defense?.scheduled_at)} · {d.defense ? t(`adm.dfSt.${d.defense.status as "scheduled"}`) : t("adm.dfNone")} · {t("pr.round", { n: d.round })}
          {d.defense?.meeting_url && /^https:\/\//.test(d.defense.meeting_url) && <> · <a className="text-[var(--brand)] underline" href={d.defense.meeting_url} target="_blank" rel="noreferrer">{t("prac.dfJoin")}</a></>}</p>
      </div>
      <div className="grid gap-5 xl:grid-cols-2">
        <div className="space-y-5">
          <section className="card space-y-3">
            <h2 className="text-base font-semibold">{t("pr.work")}</h2>
            <details><summary className="cursor-pointer">{t("prac.scenario")}</summary><p className="mt-2 whitespace-pre-line text-slate-700">{en ? d.task?.scenario_en || d.task?.scenario_vi : d.task?.scenario_vi || d.task?.scenario_en}</p></details>
            {d.work ? <><pre className="max-h-96 overflow-auto whitespace-pre-wrap rounded bg-slate-50 p-3">{d.work.text || "—"}</pre>
              <WorkFiles sessionId={sessionId} seq={Number(seq)} files={d.work.files ?? []} mark={user.email ?? ""} />
              {d.work.ai_log && <p className="whitespace-pre-line text-slate-700"><b>{t("adm.rtAiLog")}:</b> {d.work.ai_log}</p>}</> : <p className="text-slate-500">{t("adm.dfProjOpen")}</p>}
          </section>
          {d.minutes.map((m) => (
            <section key={m.round} className="card space-y-2">
              <h2 className="text-base font-semibold">{t("pr.minutes")} · {t("pr.round", { n: m.round })}: {t(`pr.c.${m.conclusion}`)}</h2>
              <p className="whitespace-pre-line"><b>{t("pr.questions")}:</b> {m.questions}</p><p className="whitespace-pre-line"><b>{t("pr.note")}:</b> {m.note}</p>
              <p className="text-xs text-slate-500">{t("wk.by", { name: m.by, at: vnTime(locale, m.at) })}</p>
            </section>
          ))}
        </div>
        <div className="space-y-5">
          <section className="card space-y-3">
            <h2 className="text-base font-semibold">{t("pr.panel")}</h2>
            <p className="text-slate-600">{t("pr.panelNeed", { l: d.level, n: d.need })}</p>
            {d.panel.map((p) => (
              <div key={p.user_id} className="space-y-1 border-t border-slate-100 pt-2">
                <p><b>{p.name}</b> · {t(p.marked_at ? "pr.marked" : "pr.toMark")}{p.critical && <span className="text-red-700"> · {t("pr.critical")}</span>}</p>
                {p.levels && <p>{Object.entries(p.levels).map(([k, v]) => `${k}: ${v}`).join(" · ")}</p>}
                {p.comment && <p className="whitespace-pre-line text-slate-600">{p.comment}</p>}
                {manage && !p.marked_at && <ActionForm action={ops.bind(null, "panelSet")} submit={t("pr.remove")} ghost>{hidden}<input type="hidden" name="user" value={p.user_id} /></ActionForm>}
              </div>
            ))}
            {d.on_panel && !d.result && <p className="text-xs text-slate-500">{t("pr.hidden")}</p>}
            {manage && d.people && (
              <ActionForm action={ops.bind(null, "panelSet")} submit={t("pr.add")} ghost>
                {hidden}<input type="hidden" name="on" value="1" />
                <select name="user" required defaultValue="" className="input" aria-label={t("pr.add")}><option value="" disabled>{t("pr.add")}</option>{d.people.filter((x) => !d.panel.some((p) => p.user_id === x.id)).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
              </ActionForm>
            )}
          </section>
          {me && !me.marked_at && !d.result && d.task_status === "submitted" && (
            <section className="card space-y-3">
              <h2 className="text-base font-semibold">{t("pr.mark")}</h2>
              <ActionForm action={ops.bind(null, "panelMark")} submit={t("pr.mark")}>
                {hidden}<LevelPicks criteria={d.criteria} pick={t("mr.sLevels")} />
                <label className="flex gap-2"><input type="checkbox" name="critical" value="1" />{t("pr.critical")}</label>
                <textarea name="comment" required minLength={10} maxLength={8000} className="input min-h-24" aria-label={t("pr.comment")} placeholder={t("pr.comment")} />
              </ActionForm>
            </section>
          )}
          {!d.result && (d.on_panel || hasAnyRole(user, ["EXAM_OPS"])) && d.panel.length > 0 && d.panel.every((p) => p.marked_at) && (
            <section className="card space-y-3">
              <h2 className="text-base font-semibold">{t("pr.minutes")}</h2>
              <ActionForm action={ops.bind(null, "panelConclude")} submit={t("pr.conclude")}>
                {hidden}
                <label className="block">{t("pr.questions")}<textarea name="questions" required minLength={10} maxLength={20000} className="input mt-1 min-h-32" /></label>
                <label className="block">{t("pr.conclusion")}<select name="conclusion" required defaultValue="" className="input mt-1"><option value="" disabled>—</option>{(["PASS", "FAIL", "REDO"] as const).map((x) => <option key={x} value={x}>{t(`pr.c.${x}`)}</option>)}</select></label>
                <label className="block">{t("pr.note")}<textarea name="note" required minLength={10} maxLength={8000} className="input mt-1 min-h-20" /></label>
              </ActionForm>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
