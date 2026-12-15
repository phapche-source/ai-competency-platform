import Link from "next/link";
import { createUserClient } from "@/lib/supabase/server";
import { PIPELINE, STAGES } from "@/lib/review/stages";
import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/config";
import { SendDrafts } from "./send-drafts";

export async function generateMetadata() {
  return { title: `${(await getT()).t("adm.rvTitle")} · V-THRIVE` };
}

const PAGE = 50;

export default async function ReviewQueue({ searchParams }: { searchParams: Promise<{ s?: string; f?: string; p?: string }> }) {
  const sp = await searchParams;
  const { t } = await getT();
  const stageName = (s: string) => t(`adm.stage.${s}` as MessageKey);
  const status = sp.s && STAGES.includes(sp.s) ? sp.s : "SME_REVIEW";
  const page = Math.max(1, Number(sp.p) || 1);
  const supabase = await createUserClient();

  // Counts per stage (only rows this user may see under RLS).
  const { data: all } = await supabase.from("items").select("status,population_framework_code").limit(10000);
  const counts = new Map<string, number>();
  for (const r of all ?? []) if (!sp.f || r.population_framework_code === sp.f) counts.set(r.status, (counts.get(r.status) ?? 0) + 1);

  let q = supabase.from("items")
    .select("item_code,population_framework_code,competency_code,target_level,difficulty_class,item_kind,stem,updated_at", { count: "exact" })
    .eq("status", status).order("item_code").range((page - 1) * PAGE, page * PAGE - 1);
  if (sp.f) q = q.eq("population_framework_code", sp.f);
  const { data: rows, count, error } = await q;

  const link = (s: string) => `/quan-tri/duyet-cau?s=${s}${sp.f ? `&f=${sp.f}` : ""}`;
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold">{t("adm.rvTitle")}</h1>
        <p className="mt-1 text-sm text-slate-600">{t("adm.rvLead")}</p>
      </div>

      <div className="flex flex-wrap gap-2">
        {["", "F1", "F2", "F3", "F4", "F5", "F6"].map((f) => (
          <Link key={f || "all"} href={`/quan-tri/duyet-cau?s=${status}${f ? `&f=${f}` : ""}`} className={`badge ${sp.f === f || (!sp.f && !f) ? "!bg-[var(--brand)] !text-white" : ""}`}>{f || t("adm.all")}</Link>
        ))}
      </div>

      <ol className="flex flex-wrap gap-2 text-xs">
        {PIPELINE.map((s, i) => (
          <li key={s}>
            <Link href={link(s)} className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 ${s === status ? "border-[var(--brand)] bg-[var(--brand-soft)]" : "border-slate-200 bg-white"}`}>
              <span className="text-slate-400">{i + 1}.</span> {stageName(s)} <b>{counts.get(s) ?? 0}</b>
            </Link>
          </li>
        ))}
        {(counts.get("REVISION") ?? 0) > 0 && <li><Link href={link("REVISION")} className="inline-flex rounded-lg border border-amber-300 bg-amber-50 px-2 py-1">{t("adm.rvNeedsFix")} <b className="ml-1">{counts.get("REVISION")}</b></Link></li>}
      </ol>

      {error && <p className="card text-red-700">{error.message}</p>}
      {status === "DRAFT" && rows?.length ? <SendDrafts codes={rows.map((r) => r.item_code)} /> : null}

      <div className="card overflow-x-auto p-0">
        <table className="tbl">
          <thead><tr><th>{t("adm.rvCode")}</th><th>F</th><th>{t("adm.competency")}</th><th>{t("adm.level")}</th><th>{t("adm.difficulty")}</th><th>{t("adm.rvContent")}</th></tr></thead>
          <tbody>
            {(rows ?? []).map((r) => (
              <tr key={r.item_code}>
                <td className="whitespace-nowrap"><Link className="text-[var(--brand)] underline" href={`/quan-tri/duyet-cau/${encodeURIComponent(r.item_code)}`}>{r.item_code}</Link></td>
                <td>{r.population_framework_code ?? "—"}</td>
                <td>{r.competency_code ?? "—"}</td>
                <td>{r.target_level ? `L${r.target_level}` : "—"}</td>
                <td>{r.difficulty_class ?? "—"}</td>
                <td className="max-w-md truncate">{(r.stem as { vi?: string; en?: string })?.vi || (r.stem as { en?: string })?.en || ""}</td>
              </tr>
            ))}
            {!rows?.length && <tr><td colSpan={6} className="py-8 text-center text-slate-500">{t("adm.rvEmpty", { stage: stageName(status) })}</td></tr>}
          </tbody>
        </table>
      </div>
      {(count ?? 0) > PAGE && (
        <div className="flex gap-2 text-sm">
          {page > 1 && <Link className="btn-ghost" href={`${link(status)}&p=${page - 1}`}>{t("adm.prev")}</Link>}
          {page * PAGE < (count ?? 0) && <Link className="btn-ghost" href={`${link(status)}&p=${page + 1}`}>{t("adm.next")}</Link>}
        </div>
      )}
    </div>
  );
}
