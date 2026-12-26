import { hasAnyRole, requireRole } from "@/lib/auth";
import { getT } from "@/i18n/server";
import { vnTime } from "@/lib/ops/dates";
import { rpcError } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";
import { ActionForm } from "../action-form";
import { ops } from "../ops";
import { TwoStep } from "../two-step";

type Found = { session_id: string; code: string; level: string; name: string; seq: number; submitted_at: string; block: string | null };
type Row = { id: string; code: string; level: string; name: string; seq: number; reason: string; hours: number; status: "PROPOSED" | "APPROVED" | "REJECTED" | "WITHDRAWN"; mine: boolean; at: string; by: string; decided_by: string | null; decided_at: string | null };

export default async function Resubmissions({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const user = await requireRole(["EXAM_OPS", "EXAM_BOARD", "PRODUCT_OWNER"]);
  const q = ((await searchParams).q ?? "").trim().slice(0, 100);
  const [{ t, locale }, supabase] = await Promise.all([getT(), createUserClient()]);
  const { data, error } = await supabase.rpc("app_resubmit_page", { p_query: q || null });
  if (error) return <p className="card text-red-700">{rpcError(t, error)}</p>;
  const { found, rows } = data as { found: Found[] | null; rows: Row[] };
  const board = hasAnyRole(user, ["EXAM_BOARD"]), may = board || hasAnyRole(user, ["EXAM_OPS"]);
  return (
    <div className="space-y-5 text-sm">
      <div><h1 className="text-2xl font-bold">{t("pr.navRedo")}</h1><p className="mt-1 text-slate-600">{t("pr.redoLead")}</p></div>
      {may && (
        <section className="card space-y-3">
          <form className="flex gap-2"><input name="q" type="search" minLength={3} defaultValue={q} className="input" aria-label={t("pr.find")} placeholder={t("pr.find")} /><button className="btn-ghost shrink-0">{t("pr.findBtn")}</button></form>
          {found && !found.length && <p className="text-slate-500">{t("wk.none")}</p>}
          {found?.map((x) => (
            <article key={`${x.session_id}-${x.seq}`} className="space-y-2 border-t border-slate-100 pt-3">
              <p><b>{x.name}</b> · {x.code} · {x.level} · {t("pr.task", { n: x.seq })} · {t("pr.submitted", { at: vnTime(locale, x.submitted_at) })}</p>
              {x.block ? <p className="text-slate-500">{rpcError(t, { message: x.block })}</p> : (
                <details><summary className="cursor-pointer text-[var(--brand)] underline">{t("pr.propose")}</summary>
                  <ActionForm action={ops.bind(null, "redoPropose")} submit={t("pr.propose")} className="mt-2 space-y-3">
                    <input type="hidden" name="session" value={x.session_id} /><input type="hidden" name="seq" value={x.seq} />
                    <label className="block">{t("pr.hours")}<input name="hours" type="number" min={1} max={168} required defaultValue={2} className="input mt-1 max-w-32" /></label>
                    <label className="block">{t("pr.why")}<textarea name="reason" required minLength={10} maxLength={2000} className="input mt-1 min-h-20" /></label>
                  </ActionForm>
                </details>
              )}
            </article>
          ))}
        </section>
      )}
      <section className="card space-y-3">
        {!rows.length && <p className="text-slate-500">{t("wk.none")}</p>}
        {rows.map((r) => (
          <article key={r.id} className="space-y-1 border-t border-slate-100 pt-3 first:border-0 first:pt-0">
            <p><span className="badge">{t(`pr.st.${r.status}`)}</span> <b>{r.name}</b> · {r.code} · {r.level} · {t("pr.task", { n: r.seq })} · {t("pr.hours")}: {r.hours}</p>
            <p className="whitespace-pre-line">{r.reason}</p>
            <p className="text-xs text-slate-500">{t("wk.by", { name: r.by, at: vnTime(locale, r.at) })}{r.decided_by && ` · ${t("wk.by", { name: r.decided_by, at: vnTime(locale, r.decided_at) })}`}</p>
            {r.status === "PROPOSED" && (r.mine || board) && <TwoStep id={r.id} mine={r.mine} action={ops.bind(null, "redoDecide")} />}
          </article>
        ))}
      </section>
    </div>
  );
}
