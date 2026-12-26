import Link from "next/link";
import type { MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { hasAnyRole, requireRole, STAFF_ROLES } from "@/lib/auth";
import { vnTime } from "@/lib/ops/dates";
import { rpcError } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";
import { ActionForm } from "../action-form";
import { ops } from "../ops";

type Row = { id: string; title: string; version: string; population: string | null; status: string; at: string; experts: number; rounds: number };

export default async function StandardSettings() {
  const user = await requireRole(STAFF_ROLES);
  const [{ t, locale }, supabase] = await Promise.all([getT(), createUserClient()]);
  const { data, error } = await supabase.rpc("app_std_page", { p_id: null });
  if (error) return <p className="card text-slate-700">{rpcError(t, error)}</p>;
  const { rows } = data as { rows: Row[] };
  return (
    <div className="space-y-5 text-sm">
      <div><h1 className="text-2xl font-bold">{t("lv.nav.std")}</h1><p className="mt-1 text-slate-600">{t("lv.stdLead")}</p></div>
      {hasAnyRole(user, ["PSYCHOMETRIC_LEAD", "EXAM_BOARD"]) && (
        <details className="card"><summary className="cursor-pointer font-semibold">{t("lv.new")}</summary>
          <ActionForm action={ops.bind(null, "stdCreate")} submit={t("lv.new")} className="mt-2 space-y-3">
            <label className="block">{t("lv.stdTitle")}<input name="title" required minLength={5} maxLength={200} className="input mt-1" /></label>
            <div className="grid gap-3 sm:grid-cols-2"><label className="block">{t("lv.stdPop")}<input name="population" maxLength={200} className="input mt-1" /></label><label className="block">{t("lv.stdVersion")}<input name="version" maxLength={20} defaultValue="1.0" className="input mt-1" /></label></div>
            <label className="block">{t("lv.notes")}<textarea name="notes" maxLength={4000} className="input mt-1" /></label>
          </ActionForm>
        </details>
      )}
      <section className="card space-y-3">
        {!rows.length && <p className="text-slate-500">{t("wk.none")}</p>}
        {rows.map((r) => (
          <p key={r.id} className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 first:border-0 first:pt-0">
            <span className="badge">{t(`lv.status.${r.status}` as MessageKey)}</span><Link className="font-semibold text-[var(--brand)] underline" href={`/quan-tri/chuan-bac/${r.id}`}>{r.title}</Link>
            <span className="text-slate-500">{[r.population, t("lv.version", { n: r.version }), t("lv.expertsN", { n: r.experts }), t("lv.roundsN", { n: r.rounds }), vnTime(locale, r.at)].filter(Boolean).join(" · ")}</span>
          </p>
        ))}
      </section>
    </div>
  );
}
