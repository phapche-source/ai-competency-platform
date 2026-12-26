import Link from "next/link";
import { createUserClient } from "@/lib/supabase/server";
import { requireRole, STAFF_ROLES, TRACK_ROLES } from "@/lib/auth";
import { getT } from "@/i18n/server";

const PAGE = 50;

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireRole([...STAFF_ROLES, ...TRACK_ROLES]);
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.p ?? 1));
  const db = await createUserClient();
  const { t } = await getT();
  let q = db
    .from("items")
    .select("id,item_code,population_framework_code,domain_code,competency_code,target_level,difficulty_class,item_kind,status,stem", { count: "exact" })
    .order("item_code")
    .range((page - 1) * PAGE, page * PAGE - 1);
  if (sp.f) q = q.eq("population_framework_code", sp.f);
  if (sp.d) q = q.eq("domain_code", sp.d);
  if (sp.l) q = q.eq("target_level", Number(sp.l));
  if (sp.k) q = q.eq("difficulty_class", sp.k);
  if (sp.s) q = q.eq("status", sp.s);
  const { data, count, error } = await q;
  if (error) throw new Error(error.message);
  const qs = (patch: Record<string, string | number>) =>
    "?" + new URLSearchParams({ ...Object.fromEntries(Object.entries(sp).filter(([, v]) => v)) as Record<string, string>, ...Object.fromEntries(Object.entries(patch).map(([k, v]) => [k, String(v)])) }).toString();

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">{t("adm.bankTitle")}</h1>
        <Link href="/quan-tri/ngan-hang/nhap" className="btn">{t("admin.import")}</Link>
      </div>
      <form className="card flex flex-wrap items-end gap-3 text-sm">
        <Select name="f" label={t("adm.population")} all={t("adm.all")} value={sp.f} options={["F1", "F2", "F3", "F4", "F5", "F6"]} />
        <Select name="d" label={t("adm.domain")} all={t("adm.all")} value={sp.d} options={["D1", "D2", "D3", "D4", "D5", "D6", "D7", "D8"]} />
        <Select name="l" label={t("adm.level")} all={t("adm.all")} value={sp.l} options={["1", "2", "3", "4", "5"]} />
        <Select name="k" label={t("adm.difficulty")} all={t("adm.all")} value={sp.k} options={["EASY", "MEDIUM", "HARD"]} />
        <Select name="s" label={t("adm.status")} all={t("adm.all")} value={sp.s} options={["DRAFT", "SME_REVIEW", "PILOT", "ACTIVE", "RETIRED", "QUARANTINED"]} />
        <button className="btn">{t("adm.filter")}</button>
      </form>
      <p className="text-sm text-slate-500">{t("adm.itemsCount", { n: count ?? 0 })}</p>
      <div className="card overflow-x-auto p-0">
        <table className="tbl">
          <thead><tr><th>{t("adm.code")}</th><th>{t("adm.population")}</th><th>{t("adm.competency")}</th><th>{t("adm.level")}</th><th>{t("adm.difficulty")}</th><th>{t("adm.type")}</th><th>{t("adm.status")}</th><th>{t("adm.question")}</th></tr></thead>
          <tbody>
            {(data ?? []).map((i) => (
              <tr key={i.id}>
                <td className="whitespace-nowrap font-mono text-xs">{i.item_code}</td>
                <td>{i.population_framework_code ?? <span className="text-red-600">?</span>}</td>
                <td>{i.competency_code ?? i.domain_code}</td>
                <td>L{i.target_level}</td>
                <td>{i.difficulty_class ?? "—"}</td>
                <td className="text-xs">{i.item_kind ?? "—"}</td>
                <td><span className="badge">{i.status}</span></td>
                <td className="max-w-md truncate">{(i.stem as { vi?: string; en?: string })?.vi ?? (i.stem as { en?: string })?.en}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex gap-2">
        {page > 1 && <Link className="btn-ghost" href={qs({ p: page - 1 })}>{t("adm.prev")}</Link>}
        {(count ?? 0) > page * PAGE && <Link className="btn-ghost" href={qs({ p: page + 1 })}>{t("adm.next")}</Link>}
      </div>
    </div>
  );
}

function Select({ name, label, value, options, all }: { name: string; label: string; value?: string; options: string[]; all: string }) {
  return (
    <label className="block">
      <span className="text-xs text-slate-500">{label}</span>
      <select name={name} defaultValue={value ?? ""} className="input mt-1 w-32">
        <option value="">{all}</option>
        {options.map((o) => <option key={o} value={o}>{o}</option>)}
      </select>
    </label>
  );
}
