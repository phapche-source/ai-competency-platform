import Link from "next/link";
import { hasAnyRole, requireRole, STAFF_ROLES } from "@/lib/auth";
import { pickLang, type MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { readRpc } from "@/lib/admin-rpc";
import { loadFramework } from "@/lib/framework";
import { ActionForm } from "../../action-form";
import { Area, Choice, Field, Hidden } from "../../fields";
import { Modal } from "../../modal";
import { saveViva, stepViva } from "../actions";

type Viva = { id: string; code: string; kind: string; parent: string | null; populations: string[]; competency_code: string; level: number; text_vi: string; text_en: string | null; intent: string; expected: string; red_flags: string | null; minutes: number; status: string; version: number; mine: boolean; by: string | null; review_note: string | null };
type Picked = { code: string; c: string; text: string; expected: string; red_flags: string | null; minutes: number; probes: { text: string; expected: string }[] };
const FS = ["F1", "F2", "F3", "F4", "F5", "F6"];
const NEXT: Record<string, string[]> = { DRAFT: ["IN_REVIEW", "RETIRED"], IN_REVIEW: ["APPROVED", "DRAFT"], APPROVED: ["RETIRED"] };

export default async function VivaBank({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireRole(STAFF_ROLES);
  const [sp, { t, locale }, fw] = await Promise.all([searchParams, getT(), loadFramework()]);
  const f = FS.includes(sp.f ?? "") ? sp.f! : null, level = Math.min(5, Math.max(1, Number(sp.l) || 3));
  const [list, picked] = await Promise.all([readRpc<Viva[]>("app_viva_list", { p_f: f, p_competency: sp.c || null }), sp.pick === "1" && f ? readRpc<Picked[]>("app_viva_pick", { p_f: f, p_level: level, p_n: 3 }) : null]);
  if (list.error !== undefined) return <p className="card text-red-700">{list.error}</p>;
  const author = hasAnyRole(user, ["ITEM_AUTHOR", "PRODUCT_OWNER", "PSYCHOMETRIC_LEAD", "CHIEF_RATER"]), judge = hasAnyRole(user, ["SME_REVIEWER", "ITEM_REVIEWER", "CHIEF_RATER", "PSYCHOMETRIC_LEAD", "EXAM_BOARD"]);
  const comps = fw.competencies.map((c) => ({ value: c.code, label: `${c.code} ${pickLang(c.name, locale)}` })), kind = (k: string) => t(`acad.vv.kinds.${k}` as MessageKey);
  const form = (q?: Viva, parent?: Viva) => (
    <ActionForm action={saveViva} submit={t("desk.save")}>
      {q && <Hidden id={q.id} kind={q.kind} parent={q.parent} />}{parent && <Hidden kind="PROBE" parent={parent.code} />}
      {!q && !parent && <Choice label={t("acad.vv.kind")} name="kind" options={["MAIN", "PANEL"].map((k) => ({ value: k, label: kind(k) }))} />}
      <fieldset className="flex flex-wrap gap-3 text-sm"><legend>{t("adm.population")}</legend>{FS.map((x) => <label key={x} className="flex gap-1"><input type="checkbox" name="pop" value={x} defaultChecked={(q ?? parent)?.populations.includes(x)} />{x}</label>)}</fieldset>
      <div className="grid gap-3 sm:grid-cols-2"><Choice label={t("acad.competency")} name="competency" value={(q ?? parent)?.competency_code} options={comps} /><Choice label={t("acad.level")} name="level" value={(q ?? parent)?.level ?? 3} options={["1", "2", "3", "4", "5"]} /></div>
      <Area label={t("acad.vv.text")} name="text_vi" value={q?.text_vi} required /><Area label={t("acad.vv.textEn")} name="text_en" value={q?.text_en} rows={2} />
      <Area label={t("acad.vv.intent")} name="intent" value={q?.intent} required rows={2} /><Area label={t("acad.vv.expected")} name="expected" value={q?.expected} required /><Area label={t("acad.vv.red")} name="red_flags" value={q?.red_flags} rows={2} />
      <Field label={t("acad.vv.minutes")} name="minutes" type="number" min={1} max={30} value={q?.minutes ?? 3} />
    </ActionForm>
  );
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3"><div className="max-w-3xl"><h1 className="text-2xl font-bold">{t("acad.vv.title")}</h1><p className="mt-1 text-sm text-slate-600">{t("acad.vv.lead")}</p></div>{author && <Modal label={t("acad.add")} title={t("acad.vv.title")}>{form()}</Modal>}</div>
      <form className="card grid items-end gap-3 sm:grid-cols-4"><Choice label={t("adm.population")} name="f" value={f} empty={t("desk.all")} options={FS} /><Choice label={t("acad.competency")} name="c" value={sp.c} empty={t("desk.all")} options={comps} /><Choice label={t("acad.vv.pickLevel")} name="l" value={level} options={["1", "2", "3", "4", "5"]} /><button className="btn justify-center">{t("desk.search")}</button></form>
      {f && <Link className="btn-ghost" prefetch={false} href={`?${new URLSearchParams({ f, l: String(level), pick: "1", n: String(list.data.length) })}`}>{t("acad.vv.pick", { f, l: level })}</Link>}
      {picked?.error && <p className="card text-red-700">{picked.error}</p>}
      {picked?.data && (
        <section className="card space-y-3 border-blue-300 text-sm"><h2 className="font-semibold">{t("acad.vv.picked", { n: picked.data.length })}</h2>
          {!picked.data.length && <p>{t("acad.vv.none")}</p>}
          <ol className="list-decimal space-y-3 pl-5">{picked.data.map((q) => <li key={q.code}><b>{q.text}</b> <span className="text-xs text-slate-500">{q.c} · {t("acad.vv.min", { n: q.minutes })}</span><p className="text-slate-600">{t("acad.vv.expected")}: {q.expected}</p>{q.red_flags && <p className="text-red-800">{t("acad.vv.red")}: {q.red_flags}</p>}{q.probes.length > 0 && <ul className="list-disc pl-5">{q.probes.map((p) => <li key={p.text}>{p.text}</li>)}</ul>}</li>)}</ol>
        </section>
      )}
      {!list.data.length && <p className="card text-sm text-slate-600">{t("acad.vv.empty")}</p>}
      {list.data.map((q) => (
        <article key={q.id} className={`card space-y-2 text-sm ${q.parent ? "ml-6" : ""} ${q.status === "RETIRED" ? "opacity-50" : ""}`}>
          <p className="font-medium">{q.text_vi}</p>
          <p className="text-xs text-slate-500">{q.code} · {kind(q.kind)} · {q.populations.join(", ")} · {q.competency_code} · L{q.level} · {t("acad.vv.min", { n: q.minutes })} · {q.by} <span className={`badge ${q.status === "APPROVED" ? "!bg-emerald-100 !text-emerald-800" : ""}`}>{t(`acad.st.${q.status}` as MessageKey)}</span></p>
          <p><b>{t("acad.vv.expected")}:</b> {q.expected}</p>{q.red_flags && <p className="text-red-800"><b>{t("acad.vv.red")}:</b> {q.red_flags}</p>}{q.review_note && <p className="text-xs text-slate-600">{q.review_note}</p>}
          <div className="flex flex-wrap gap-4">
            {author && ["DRAFT", "APPROVED"].includes(q.status) && <Modal label={t("acad.edit")} title={q.code}>{form(q)}</Modal>}
            {author && q.kind === "MAIN" && q.status !== "RETIRED" && <Modal label={t("acad.vv.addProbe")} title={q.code}>{form(undefined, q)}</Modal>}
            {(author || judge) && NEXT[q.status] && <Modal label={t("acad.move")} title={q.code}><ActionForm action={stepViva} submit={t("desk.save")}><Hidden id={q.id} /><Choice label={t("acad.out.move")} name="to" options={NEXT[q.status].map((x) => ({ value: x, label: x === "RETIRED" ? t("acad.stopped") : t(`acad.to.${x}` as MessageKey) }))} /><Area label={t("acad.note")} name="note" /></ActionForm></Modal>}
          </div>
        </article>
      ))}
    </div>
  );
}
