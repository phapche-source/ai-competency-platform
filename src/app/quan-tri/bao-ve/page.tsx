import Link from "next/link";
import { dateLocale } from "@/i18n/config";
import { requireRole } from "@/lib/auth";
import { getT } from "@/i18n/server";
import { createUserClient } from "@/lib/supabase/server";
import { DefenseForm } from "./defense-row";

type Slot = { session_id: string; seq: number; component_type: string; due_at: string; status: string; submitted_at?: string | null };
type Defense = { session_id: string; seq: number; preferred_at: string | null; scheduled_at: string | null; meeting_url: string | null; status: string };
type Sess = { id: string; session_code: string | null; level_code: string | null; test_only: boolean | null };

/** L4/L5 project defenses: exam staff confirm the time the candidate proposed and send the meeting link. */
export default async function Defenses() {
  await requireRole(["EXAM_OPS", "EXAM_BOARD", "PRODUCT_OWNER"]);
  const { t, locale } = await getT();
  const fmt = (s: string | null) => (s ? new Date(s).toLocaleString(dateLocale(locale)) : "—");
  const supabase = await createUserClient();
  const { data: slots, error } = await supabase.from("session_tasks").select("session_id, seq, component_type, due_at, status, submitted_at")
    .like("component_type", "%PROJECT_DEFENSE").order("due_at", { ascending: true }).limit(200);
  const rows = (slots as Slot[] | null) ?? [];
  const ids = [...new Set(rows.map((r) => r.session_id))];
  const [{ data: defs }, { data: sess }] = ids.length
    ? await Promise.all([
        supabase.from("practical_defenses").select("session_id, seq, preferred_at, scheduled_at, meeting_url, status").in("session_id", ids),
        supabase.from("exam_sessions").select("id, session_code, level_code, test_only").in("id", ids),
      ])
    : [{ data: [] }, { data: [] }];
  const defOf = (r: Slot) => (defs as Defense[] | null)?.find((d) => d.session_id === r.session_id && d.seq === r.seq) ?? null;
  const sessOf = (id: string) => (sess as Sess[] | null)?.find((s) => s.id === id) ?? null;
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{t("adm.dfTitle")}</h1>
      <p className="text-sm text-slate-600">{t("adm.dfLead")}</p>
      {error ? <p className="card text-amber-800">{error.message}</p> : !rows.length ? <p className="card text-slate-600">{t("adm.dfEmpty")}</p> : (
        <div className="space-y-3">
          {rows.map((r) => {
            const d = defOf(r);
            const s = sessOf(r.session_id);
            const canEdit = r.status !== "open" || d?.status === "requested" || d?.status === "scheduled";
            return (
              <section key={`${r.session_id}-${r.seq}`} className="card space-y-2 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <b>{s?.session_code ?? r.session_id.slice(0, 8)}</b>
                  <span className="badge">{s?.level_code ?? "?"}</span>
                  {s?.test_only && <span className="badge !bg-amber-100 !text-amber-800">test</span>}
                  <span className="text-xs text-slate-500">{r.component_type}</span>
                  <span className="ml-auto badge">{d ? t(`adm.dfSt.${d.status as "scheduled"}`) : t("adm.dfNone")}</span>
                </div>
                <p className="text-xs text-slate-600">
                  {t("adm.dfProject", { due: fmt(r.due_at), state: r.status === "open" ? t("adm.dfProjOpen") : t("adm.dfProjDone", { at: fmt(r.submitted_at ?? null) }) })}
                  {d?.preferred_at ? ` · ${t("adm.dfPreferred", { at: fmt(d.preferred_at) })}` : ""}
                </p>
                <Link className="text-[var(--brand)] underline" href={`/quan-tri/bao-ve/${r.session_id}/${r.seq}`}>{t("pr.panelOpen")}</Link>
                {canEdit ? <DefenseForm sessionId={r.session_id} seq={r.seq} scheduledAt={d?.scheduled_at ?? null} preferredAt={d?.preferred_at ?? null} meetingUrl={d?.meeting_url ?? null} status={d?.status ?? null} />
                  : <p className="text-xs text-slate-500">{t("adm.dfWait")}</p>}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
