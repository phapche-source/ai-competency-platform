import Link from "next/link";
import { requireRole, STAFF_ROLES } from "@/lib/auth";
import type { MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { readRpc } from "@/lib/admin-rpc";
import { ActionForm } from "../../action-form";
import { Area, Choice, Hidden } from "../../fields";
import { Modal } from "../../modal";
import { decideDuplicate, scanDuplicates } from "../actions";

type Side = { code: string; f: string; status: string; text: string; options: string[] | null };
type Pair = { id: string; score: number; decision: string | null; note: string | null; a: Side; b: Side };
const SIZE = 25;

export default async function Duplicates({ searchParams }: { searchParams: Promise<{ s?: string; p?: string }> }) {
  await requireRole(STAFF_ROLES);
  const [sp, { t }] = await Promise.all([searchParams, getT()]);
  const status = sp.s === "DONE" ? "DONE" : "OPEN", page = Math.max(1, Number(sp.p) || 1);
  const { data, error } = await readRpc<{ total: number; rows: Pair[] }>("app_dup_list", { p_status: status, p_offset: (page - 1) * SIZE });
  if (error !== undefined) return <p className="card text-red-700">{error}</p>;
  const side = (x: Side) => <div className="space-y-1"><p className="text-xs text-slate-500"><Link className="underline" href={`/quan-tri/kho-cau/soan?code=${encodeURIComponent(x.code)}`}>{x.code}</Link> · {x.f} · {t(`adm.stage.${x.status}` as MessageKey)}</p><p>{x.text}</p>{x.options && <ul className="list-disc pl-5 text-xs text-slate-600">{x.options.map((o, i) => <li key={i}>{o}</li>)}</ul>}</div>;
  return (
    <div className="space-y-5">
      <div className="max-w-3xl"><h1 className="text-2xl font-bold">{t("acad.dp.title")}</h1><p className="mt-1 text-sm text-slate-600">{t("acad.dp.lead")}</p></div>
      <section className="card"><ActionForm action={scanDuplicates} submit={t("acad.dp.scan")}><Choice label={t("acad.dp.limit")} name="limit" value="0.6" options={[{ value: "0.5", label: "50%" }, { value: "0.6", label: "60%" }, { value: "0.75", label: "75%" }, { value: "0.9", label: "90%" }]} /></ActionForm></section>
      <nav className="flex gap-2 text-sm">{(["OPEN", "DONE"] as const).map((s) => <Link key={s} href={`?s=${s}`} className={s === status ? "btn" : "btn-ghost"}>{t(`acad.dp.${s}`)}</Link>)}</nav>
      <p className="text-sm text-slate-600">{t("acad.count", { n: data.total })}</p>
      {data.rows.map((r) => (
        <article key={r.id} className="card space-y-3 text-sm">
          <p><span className="badge">{t("acad.dp.score", { n: Math.round(r.score * 100) })}</span> {r.decision && <span className="badge">{t(`acad.dp.to.${r.decision}` as MessageKey)}</span>} {r.note}</p>
          <div className="grid gap-4 md:grid-cols-2">{side(r.a)}{side(r.b)}</div>
          <Modal label={t("acad.dp.decide")} title={`${r.a.code} / ${r.b.code}`}><ActionForm action={decideDuplicate} submit={t("desk.save")}><Hidden id={r.id} /><Choice label={t("acad.dp.decide")} name="to" options={["NOT_DUPLICATE", "DUPLICATE", "NEEDS_REVIEW"].map((x) => ({ value: x, label: t(`acad.dp.to.${x}` as MessageKey) }))} /><Area label={t("acad.note")} name="note" /></ActionForm></Modal>
        </article>
      ))}
      <nav className="flex justify-center gap-3 text-sm">{page > 1 && <Link className="btn-ghost" href={`?s=${status}&p=${page - 1}`}>{t("desk.prevPage")}</Link>}{data.total > page * SIZE && <Link className="btn-ghost" href={`?s=${status}&p=${page + 1}`}>{t("desk.nextPage")}</Link>}</nav>
    </div>
  );
}
