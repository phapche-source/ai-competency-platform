import Link from "next/link";
import { getT } from "@/i18n/server";
import { requireRole } from "@/lib/auth";
import { rpcError, UUID } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";
import { dayVn, whenVn } from "@/lib/when";
import { Badge, PageHead, Table } from "../../ui";
import { LEARNER_ROLES, type LearnerRow, type Org, type SyncRun } from "../shared";
import { SyncForm } from "./sync-form";

const PAGE = 50;

export default async function Page({ searchParams }: { searchParams: Promise<{ org?: string; q?: string; p?: string }> }) {
  await requireRole(LEARNER_ROLES);
  const [sp, { t, locale }, supabase] = await Promise.all([searchParams, getT(), createUserClient()]);
  const org = UUID.test(sp.org ?? "") ? sp.org! : null;
  const q = (sp.q ?? "").trim().slice(0, 80);
  const page = Math.max(1, Math.trunc(Number(sp.p)) || 1);
  const { data, error } = await supabase.rpc("app_learners", { p_org: org, p_q: q, p_limit: PAGE, p_offset: (page - 1) * PAGE });
  if (error) return <p className="card text-red-700">{rpcError(t, error)}</p>;
  const d = data as { orgs: Org[]; total: number; rows: LearnerRow[]; runs: SyncRun[] };
  const link = (p: number) => `?${new URLSearchParams({ org: org ?? "", q, p: String(p) })}`;
  return (
    <div className="space-y-6">
      <PageHead title={t("ig.lnTitle")} lead={t("ig.lnLead")} />
      <form className="card grid items-end gap-3 text-sm sm:grid-cols-[1fr_1fr_auto]">
        <label>{t("ig.org")}<select name="org" defaultValue={org ?? ""} required className="input mt-1"><option value="" disabled>{t("ops.orgPick")}</option>{d.orgs.map((o) => <option key={o.id} value={o.id}>{o.name} ({o.learners})</option>)}</select></label>
        <label>{t("ig.lnSearch")}<input name="q" type="search" defaultValue={q} className="input mt-1" /></label>
        <button className="btn justify-center">{t("desk.search")}</button>
      </form>
      {org && (<>
        <section className="card space-y-3 text-sm"><h2 className="font-semibold">{t("ig.syncTitle")}</h2><SyncForm key={org} org={org} /></section>
        <div className="flex flex-wrap items-center gap-3 text-sm"><b>{t("ig.lnCount", { n: d.total })}</b>{d.total > 0 && <a className="btn-ghost" href={`/quan-tri/tich-hop/hoc-vien/xlsx?${new URLSearchParams({ org, q })}`}>{t("ig.lnRoster")}</a>}</div>
        <Table empty={!d.rows.length && t("sx.none")} head={[t("ig.lnId"), t("ig.lnName"), t("ig.lnClass"), t("ig.lnBirth"), t("ig.lnGuardian"), t("sx.status")]}>
          {d.rows.map((l) => <tr key={l.external_id}><td className="font-mono text-xs">{l.external_id}</td><td>{l.full_name}<div className="text-xs text-slate-500">{[l.email, l.phone].filter(Boolean).join(" · ")}</div></td><td>{[l.class_name, l.grade].filter(Boolean).join(" · ")}</td><td className="whitespace-nowrap">{l.date_of_birth ? dayVn(l.date_of_birth, locale) : "–"}</td><td className="text-xs">{l.guardian_name}<div>{l.guardian_phone}</div></td><td>{l.status === "ACTIVE" ? <Badge tone="green">{t("ig.lnOn")}</Badge> : <Badge>{t("ig.lnOff")}</Badge>}</td></tr>)}
        </Table>
        {d.total > PAGE && <div className="flex gap-4 text-sm">{page > 1 && <Link className="underline" href={link(page - 1)}>{t("common.prev")}</Link>}{page * PAGE < d.total && <Link className="underline" href={link(page + 1)}>{t("common.next")}</Link>}</div>}
        <h2 className="text-lg font-semibold">{t("ig.runTitle")}</h2>
        <Table empty={!d.runs.length && t("ig.runNone")} head={[t("lg.when"), t("ig.runSource"), t("ig.runResult"), t("lg.who")]}>
          {d.runs.map((r) => <tr key={r.id} className="text-sm"><td className="whitespace-nowrap">{whenVn(r.at, locale)}</td><td>{r.source}</td><td>{t("ig.syncSum", { a: r.added, c: r.changed, u: r.unchanged, d: r.deactivated })}{r.errors > 0 && <div className="text-red-700">{t("ig.syncErrors", { n: r.errors })}</div>}</td><td className="text-xs">{r.by}</td></tr>)}
        </Table>
      </>)}
    </div>
  );
}
