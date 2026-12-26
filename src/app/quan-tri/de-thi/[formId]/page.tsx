import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { ROLE_LABEL } from "@/lib/roles";
import { getT } from "@/i18n/server";
import { rpcError, UUID } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";
import { FORM_ROLES } from "../shared";
import { Paper, type PreviewItem } from "./paper";

type Preview = {
  form_code: string; status: string; population: string | null; total_items: number | null; duration_minutes: number | null;
  approvals: { name: string; role: string; decision: string; comment: string | null }[]; items: PreviewItem[];
};

export default async function FormPreview({ params }: { params: Promise<{ formId: string }> }) {
  await requireRole(FORM_ROLES);
  const { formId } = await params;
  if (!UUID.test(formId)) notFound();
  const [{ t, locale }, supabase] = await Promise.all([getT(), createUserClient()]);
  const { data, error } = await supabase.rpc("app_form_preview", { p_form_id: formId });
  if (error) return <p className="card text-red-700">{rpcError(t, error)}</p>;
  const f = data as Preview;
  const count = (key: (i: PreviewItem) => string) => {
    const m = new Map<string, number>();
    for (const i of f.items) m.set(key(i), (m.get(key(i)) ?? 0) + 1);
    return [...m].sort(([a], [b]) => a.localeCompare(b));
  };
  return (
    <div className="space-y-5">
      <Link href="/quan-tri/de-thi" className="text-sm text-[var(--brand)] underline">← {t("fp.back")}</Link>
      <div>
        <h1 className="break-words text-xl font-bold">{t("fp.title", { code: f.form_code })}</h1>
        <p className="text-sm text-slate-600">{f.population} · {t("fp.meta", { n: f.items.length, total: f.total_items ?? "—", m: f.duration_minutes ?? "—" })}</p>
        <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">{t("fp.note")}</p>
      </div>
      <section className="card grid gap-4 text-sm sm:grid-cols-2">
        <div><h2 className="mb-2 font-semibold">{t("fp.dom")}</h2><p className="flex flex-wrap gap-1.5">{count((i) => i.domain).map(([k, n]) => <span key={k} className="badge">{k}: {n}</span>)}</p></div>
        <div><h2 className="mb-2 font-semibold">{t("fp.lev")}</h2><p className="flex flex-wrap gap-1.5">{count((i) => `L${i.level}`).map(([k, n]) => <span key={k} className="badge">{k}: {n}</span>)}</p></div>
        {f.approvals.length > 0 && (
          <div className="sm:col-span-2">
            <h2 className="mb-1 font-semibold">{t("fp.approvals")}</h2>
            <ul className="space-y-1">{f.approvals.map((a, i) => <li key={i}>{a.name}{locale === "vi" && ROLE_LABEL[a.role] ? ` (${ROLE_LABEL[a.role]})` : ""}: {t(a.decision === "approved" ? "fp.approved" : "fp.rejected")}{a.comment ? `. ${a.comment}` : ""}</li>)}</ul>
          </div>
        )}
      </section>
      {f.items.length ? <Paper items={f.items} /> : <p className="card text-slate-600">{t("fp.empty")}</p>}
    </div>
  );
}
