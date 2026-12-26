import Link from "next/link";
import { hasAnyRole, requireRole } from "@/lib/auth";
import type { MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { rpcError } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";
import { POPULATIONS, TASK_EDIT, TASK_VIEW, type Need, type TaskRow } from "./shared";

export async function generateMetadata() {
  return { title: `${(await getT()).t("tk.nav")} · V-THRIVE` };
}

export default async function PracticalTasks({ searchParams }: { searchParams: Promise<{ f?: string }> }) {
  const user = await requireRole(TASK_VIEW);
  const canEdit = hasAnyRole(user, TASK_EDIT);
  const [{ f = "" }, { t, locale }, supabase] = await Promise.all([searchParams, getT(), createUserClient()]);
  const { data, error } = await supabase.rpc("app_practical_tasks_board");
  if (error) return <p className="card text-red-700">{rpcError(t, error)}</p>;
  const { need, tasks } = data as { need: Need[]; tasks: TaskRow[] };
  const pop = POPULATIONS.includes(f) ? f : "";
  const shown = tasks.filter((x) => !pop || x.populations.includes(pop));
  const parts = need.filter((n) => n.population === "F1"); // the same parts apply to every group
  const comp = (c: string | null) => (c ? t(`tk.comps.${c}` as MessageKey) : "—");

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-3xl">
          <h1 className="text-2xl font-bold">{t("tk.title")}</h1>
          <p className="mt-1 text-sm text-slate-600">{t("tk.lead")}</p>
        </div>
        {canEdit && <Link className="btn" href="/quan-tri/nhiem-vu/moi">{t("tk.new")}</Link>}
      </div>
      <section className="card space-y-2">
        <h2 className="font-semibold">{t("tk.need")}</h2>
        <p className="text-sm text-slate-600">{t("tk.needHint")}</p>
        <div className="overflow-x-auto">
          <table className="tbl">
            <thead><tr><th>{t("adm.level")}</th><th>{t("tk.comp")}</th>{POPULATIONS.map((p) => <th key={p} className="!text-center">{p}</th>)}</tr></thead>
            <tbody>
              {parts.map((part) => (
                <tr key={`${part.level}-${part.component}`}>
                  <td className="font-medium">{part.level}</td>
                  <td>{comp(part.component)}</td>
                  {POPULATIONS.map((p) => {
                    const n = need.find((x) => x.population === p && x.level === part.level && x.component === part.component);
                    if (!n) return <td key={p} />;
                    const cls = `inline-block min-w-12 rounded px-2 py-1 text-center text-xs font-semibold tabular-nums ${n.active >= n.need ? "bg-emerald-100 text-emerald-800" : n.active + n.draft >= n.need ? "bg-blue-50 text-blue-800" : "bg-amber-50 text-amber-800"}`;
                    const text = t("tk.needCell", { have: n.active + n.draft, need: n.need });
                    return <td key={p} className="!text-center">{canEdit ? <Link className={cls} href={`/quan-tri/nhiem-vu/moi?f=${p}&l=${n.level}&k=${n.component}`}>{text}</Link> : <span className={cls}>{text}</span>}</td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section className="card space-y-3">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <h2 className="mr-auto text-base font-semibold">{t("tk.list")} ({shown.length})</h2>
          <nav aria-label={t("tk.filter")} className="flex flex-wrap gap-1">
            {["", ...POPULATIONS].map((p) => <Link key={p} href={`/quan-tri/nhiem-vu${p ? `?f=${p}` : ""}`} aria-current={p === pop ? "page" : undefined} className={`rounded-lg px-2.5 py-1 ${p === pop ? "bg-[var(--sky)] font-semibold text-[var(--blue)]" : "text-slate-600"}`}>{p || t("desk.all")}</Link>)}
          </nav>
        </div>
        <ul className="divide-y divide-slate-100 text-sm">
          {shown.map((x) => (
            <li key={x.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
              <Link className="min-w-0 flex-1 basis-64 font-medium text-[var(--brand)]" href={`/quan-tri/nhiem-vu/${x.id}`}>
                {(locale === "vi" ? x.title_vi || x.title_en : x.title_en || x.title_vi) ?? x.task_code}
                <span className="block text-xs font-normal text-slate-500">{x.task_code} · {x.level} · {x.populations.join(", ")} · {comp(x.component)} · {t("tk.criteria", { n: x.criteria })}</span>
              </Link>
              {x.usage_scope === "PRACTICE" && <span className="badge">{t("tk.practice")}</span>}
              {x.used && <span className="badge">{t("tk.used")}</span>}
              <span className={`badge ${x.status === "ACTIVE" ? "!bg-emerald-100 !text-emerald-800" : ""}`}>{t(`tk.st.${x.status}` as MessageKey)}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
