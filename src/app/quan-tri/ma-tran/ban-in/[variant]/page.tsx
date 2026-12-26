import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { getT } from "@/i18n/server";
import { readRpc } from "@/lib/admin-rpc";
import { readOptions, say, type Lang2 } from "@/lib/bank/content";
import { UUID } from "@/lib/rpc-error";
import { PrintButton } from "./print-button";

type Paper = { code: string; kind: string; status: string; font_pt: number; language: "vi" | "en"; minutes: number | null; who: string; items: { n: number; type: string; stem: Lang2; options: unknown; source: { body: Lang2; alt_vi: string | null; alt_en: string | null; kind: string } | null }[] };

/** The candidate's paper for one variant, ready to print. No answers are sent to this page. */
export default async function PrintVariant({ params }: { params: Promise<{ variant: string }> }) {
  await requireRole(["PRODUCT_OWNER", "PSYCHOMETRIC_LEAD", "ACCESSIBILITY_REVIEWER", "EXAM_BOARD", "EXAM_OPS"]);
  const [{ variant }, { t }] = await Promise.all([params, getT()]);
  if (!UUID.test(variant)) notFound();
  const { data: p, error } = await readRpc<Paper>("app_variant_paper", { p_id: variant });
  if (error !== undefined) return <p className="card text-red-700">{error}</p>;
  const L = p.language;
  return (
    <article lang={L} style={{ fontSize: `${p.font_pt}pt`, lineHeight: 1.6 }} className="exam-paper space-y-6 bg-white p-6 print:p-0">
      {/* On paper: only the exam, without the site header, menu and buttons. */}
      <style>{"@media print{body *:not(:has(.exam-paper)):not(.exam-paper):not(.exam-paper *),.exam-paper button{display:none!important}}"}</style>
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-300 pb-3"><div><h1 className="font-bold" style={{ fontSize: "1.3em" }}>{p.code}</h1><p>{t("acad.bp.meta", { n: p.items.length, m: p.minutes ?? "—" })}</p>{p.status !== "APPROVED" && <p className="text-red-700">{t("acad.fm.notApproved")}</p>}</div><PrintButton /></header>
      <ol className="space-y-6">{p.items.map((i) => {
        const o = readOptions(i.options);
        return (
          <li key={i.n} className="break-inside-avoid"><p className="whitespace-pre-line font-medium">{i.n}. {say(i.stem, L)}</p>
            {i.source && <blockquote className="my-2 border-l-4 border-slate-300 pl-3">{say(i.source.body, L) || (L === "en" ? i.source.alt_en : i.source.alt_vi)}</blockquote>}
            {Array.isArray(o) && <ul className="mt-2 space-y-1">{o.map((x) => <li key={x.key}>☐ <b>{x.key}.</b> {say(x.text, L)}</li>)}</ul>}
          </li>
        );
      })}</ol>
      <footer className="border-t border-slate-300 pt-2 text-xs text-slate-500">{p.code} · {p.who}</footer>
    </article>
  );
}
