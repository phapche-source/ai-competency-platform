import Link from "next/link";
import { notFound } from "next/navigation";
import { hasAnyRole, requireRole, STAFF_ROLES } from "@/lib/auth";
import { dateLocale, type MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { readRpc } from "@/lib/admin-rpc";
import { UUID } from "@/lib/rpc-error";
import { FormStep } from "../../../de-thi/form-buttons";
import { ActionForm } from "../../../action-form";
import { Area, Choice, Field, Hidden } from "../../../fields";
import { Modal } from "../../../modal";
import { changeForm, fillForm, reviewSecurity, saveVariant, stepVariant } from "../../actions";
import { BP_EDITORS } from "../../shared";

type Cell = { dom: string; l: number; d: string | null; need: number; have: number };
type Variant = { id: string; code: string; kind: string; time_factor: number; font_pt: number; language: string; note: string | null; status: string; by: string | null; mine: boolean };
type Audit = {
  id: string; code: string; status: string; state: string | null; bp: { id: string; code: string; total: number; minutes: number } | null; max_uses: number;
  facts: { n: number; seconds: number; timed: number; anchors: number; comp: Record<string, number>; key: Record<string, number> }; cells: Cell[];
  families: { k: string; codes: string[] }[]; similar: { a: string; b: string; score: number }[]; not_ready: { code: string; status: string }[]; flags: { code: string; kind: string }[]; leaked: string[]; overused: { code: string; n: number }[];
  overlap: { id: string; code: string; n: number; anchor: number }[]; keys: string; security: { decision: string; note: string | null; by: string | null; at: string; current: boolean } | null; variants: Variant[]; no_english: number;
};
type Item = { id: string; code: string; dom: string; c: string | null; l: number; d: string | null; text: string; anchor: boolean; uses?: number };
const CHECKS = ["access", "leaks", "exposure", "print", "storage"], KINDS = ["LARGE_PRINT", "SCREEN_READER", "EXTRA_TIME", "ENGLISH", "PAPER"];
const longestRun = (s: string) => { let best = 0, run = 0, last = ""; for (const c of s) { run = c === last ? run + 1 : 1; last = c; best = Math.max(best, run); } return best; };

export default async function FormAudit({ params, searchParams }: { params: Promise<{ form: string }>; searchParams: Promise<{ o?: string; q?: string }> }) {
  const user = await requireRole(STAFF_ROLES);
  const [{ form }, { o, q }, { t, locale }] = await Promise.all([params, searchParams, getT()]);
  if (!UUID.test(form)) notFound();
  const { data: a, error } = await readRpc<Audit>("app_form_audit", { p_form: form });
  if (error !== undefined) return <p className="card text-red-700">{error}</p>;
  const editable = hasAnyRole(user, BP_EDITORS) && ["draft", "generated"].includes(a.status) && !["PILOT", "TEST_ONLY"].includes(a.state ?? "");
  const [dom, l, d] = (o ?? "").split("."), picking = editable && !!dom && !!l;
  const [items, options] = await Promise.all([editable ? readRpc<Item[]>("app_form_items", { p_form: form }) : null, picking ? readRpc<Item[]>("app_form_candidates", { p_form: form, p_dom: dom, p_l: Number(l), p_d: d || null, p_q: q || null }) : null]);
  const diff = (x: string | null) => (x ? t(`acad.diff.${x}` as MessageKey) : "");
  const short = a.cells.filter((c) => c.have !== c.need), run = longestRun(a.keys), lowComp = Object.entries(a.facts.comp).filter(([, n]) => n < 2).map(([k]) => k);
  // Each line: name, passed or not, detail.
  const checks: [MessageKey, boolean, string][] = [
    ["acad.fm.ck.cover", !short.length, short.length ? t("acad.fm.cellsOff", { n: short.length }) : `${a.facts.n}/${a.bp?.total ?? "—"}`],
    ["acad.fm.ck.ready", !a.not_ready.length, a.not_ready.length ? t("acad.fm.items", { n: a.not_ready.length }) : ""],
    ["acad.fm.ck.twins", !a.similar.length && !a.families.length, [...a.similar.map((x) => `${x.a} / ${x.b} (${Math.round(x.score * 100)}%)`), ...a.families.map((x) => x.codes.join(" / "))].slice(0, 6).join(", ")],
    ["acad.fm.ck.exposure", !a.overused.length, a.overused.length ? a.overused.slice(0, 6).map((x) => `${x.code} (${x.n})`).join(", ") : t("acad.fm.maxUses", { n: a.max_uses })],
    ["acad.fm.ck.leak", !a.leaked.length, a.leaked.join(", ")], ["acad.fm.ck.legal", !a.flags.length, a.flags.map((x) => `${x.code}: ${t(`acad.flag.${x.kind}` as MessageKey)}`).join(", ")],
    ["acad.fm.ck.keys", run <= 5, t("acad.fm.keyDetail", { k: Object.entries(a.facts.key).sort().map(([k, n]) => `${k} ${n}`).join(", "), n: run })],
    ["acad.fm.ck.comp", !lowComp.length, lowComp.length ? t("acad.fm.compLow", { x: lowComp.join(", ") }) : ""],
    ["acad.fm.ck.time", !a.bp || !a.facts.timed || a.facts.seconds <= a.bp.minutes * 60, a.facts.timed ? t("acad.fm.timeDetail", { n: Math.round(a.facts.seconds / 60), m: a.bp?.minutes ?? "—", k: a.facts.timed }) : t("acad.fm.noTime")],
  ];
  const sec = a.security, secure = sec?.decision === "PASSED" && sec.current;
  return (
    <div className="space-y-5">
      <Link href="/quan-tri/ma-tran" className="text-sm underline">← {t("acad.bp.title")}</Link>
      <div><h1 className="break-words text-xl font-bold">{a.code}</h1><p className="text-sm text-slate-600">{a.facts.n}/{a.bp?.total ?? "—"} · <span className="badge">{t(`adm.formStatus.${a.status}` as MessageKey)}</span> {a.bp && <Link className="underline" href={`/quan-tri/ma-tran/${a.bp.id}`}>{a.bp.code}</Link>}</p></div>
      <section className="card space-y-2 text-sm"><h2 className="font-semibold">{t("acad.fm.audit")}</h2>
        <table className="tbl"><tbody>{checks.map(([k, ok, x]) => <tr key={k}><td className="w-10">{ok ? <span className="text-emerald-700" aria-label={t("acad.fm.pass")}>✓</span> : <span className="font-bold text-red-700" aria-label={t("acad.fm.look")}>!</span>}</td><td className="font-medium">{t(k)}</td><td className="text-slate-600">{x}</td></tr>)}</tbody></table>
        {a.overlap.length > 0 && <p className="text-slate-600">{t("acad.fm.overlap")}: {a.overlap.map((x, i) => <span key={x.id}>{i > 0 && ", "}<Link className="underline" href={`/quan-tri/ma-tran/so-de?a=${a.id}&b=${x.id}`}>{x.code}</Link> ({x.n})</span>)}</p>}
      </section>
      {editable && (
        <section className="card space-y-4 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-semibold">{t("acad.fm.build")}</h2><div className="flex gap-3"><ActionForm action={fillForm} submit={t("acad.fm.fill")} ghost><Hidden form={a.id} /></ActionForm>{hasAnyRole(user, ["EXAM_OPS", "PSYCHOMETRIC_LEAD", "PRODUCT_OWNER"]) && <FormStep formId={a.id} step="submit" label={t("adm.fmSubmit")} />}</div></div>
          <p className="text-slate-600">{t("acad.fm.buildHint")}</p>
          <div className="flex flex-wrap gap-1.5">{a.cells.map((c) => { const k = `${c.dom}.${c.l}.${c.d ?? ""}`; return <Link key={k} scroll={false} href={`?o=${k}`} className={`rounded border px-2 py-1 text-xs ${k === o ? "border-[var(--brand)] font-bold" : "border-slate-200"} ${c.have < c.need ? "bg-amber-50" : c.have > c.need ? "bg-red-50" : "bg-emerald-50"}`}>{c.dom} L{c.l} {diff(c.d)} {c.have}/{c.need}</Link>; })}</div>
          {picking && (
            <div className="grid gap-4 lg:grid-cols-2">
              <div><h3 className="mb-2 font-medium">{t("acad.fm.inCell")}</h3>
                <ActionForm action={changeForm} submit={t("acad.fm.remove")} ghost><Hidden form={a.id} />{(items?.data ?? []).filter((i) => i.dom === dom && i.l === Number(l) && (!d || i.d === d)).map((i) => <label key={i.id} className="flex gap-2"><input type="checkbox" name="remove" value={i.id} /><span><span className="text-xs text-slate-500">{i.code} · {i.c}</span><br />{i.text}</span></label>)}</ActionForm></div>
              <div><h3 className="mb-2 font-medium">{t("acad.fm.canAdd")}</h3>
                <form className="mb-2 flex gap-2"><input type="hidden" name="o" value={o} /><input name="q" defaultValue={q} className="input" aria-label={t("acad.bk.words")} placeholder={t("acad.bk.words")} /><button className="btn-ghost">{t("desk.search")}</button></form>
                {options?.error && <p className="text-red-700">{options.error}</p>}
                {options?.data && !options.data.length && <p className="text-amber-800">{t("acad.fm.noneLeft")}</p>}
                {options?.data && options.data.length > 0 && <ActionForm action={changeForm} submit={t("acad.fm.addPicked")}><Hidden form={a.id} />{options.data.map((i) => <label key={i.id} className="flex gap-2"><input type="checkbox" name="add" value={i.id} /><span><span className="text-xs text-slate-500">{i.code} · {i.c} · {t("acad.fm.uses", { n: i.uses ?? 0 })}</span><br />{i.text}</span></label>)}</ActionForm>}</div>
            </div>
          )}
        </section>
      )}
      <section className="card space-y-2 text-sm"><h2 className="font-semibold">{t("acad.fm.security")}</h2>
        <p className={secure ? "text-emerald-800" : "text-amber-800"}>{!sec ? t("acad.fm.noSecurity") : !sec.current ? t("acad.fm.oldSecurity") : t(`acad.fm.sec.${sec.decision}` as MessageKey)}{sec && ` · ${sec.by} · ${new Date(sec.at).toLocaleString(dateLocale(locale), { timeZone: "Asia/Ho_Chi_Minh" })}`}{sec?.note && ` · ${sec.note}`}</p>
        {hasAnyRole(user, ["SECURITY_REVIEWER"]) && ["under_review", "approved"].includes(a.status) && <Modal label={t("acad.fm.doSecurity")} title={a.code}><ActionForm action={reviewSecurity} submit={t("desk.save")}><Hidden form={a.id} />{CHECKS.map((c) => <label key={c} className="flex gap-2"><input type="checkbox" name="check" value={c} />{t(`acad.fm.sc.${c}` as MessageKey)}</label>)}<Choice label={t("acad.dp.decide")} name="to" options={["PASSED", "FAILED"].map((x) => ({ value: x, label: t(`acad.fm.sec.${x}` as MessageKey) }))} /><Area label={t("acad.note")} name="note" /></ActionForm></Modal>}
      </section>
      <section className="card space-y-3 text-sm"><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-semibold">{t("acad.fm.variants")}</h2>
        {["approved", "sealed", "published"].includes(a.status) && hasAnyRole(user, [...BP_EDITORS, "EXAM_OPS", "ACCESSIBILITY_REVIEWER"]) && <Modal label={t("acad.add")} title={t("acad.fm.variants")}><ActionForm action={saveVariant} submit={t("desk.save")}><Hidden form={a.id} /><Choice label={t("acad.fm.kind")} name="kind" options={KINDS.map((x) => ({ value: x, label: t(`acad.fm.vk.${x}` as MessageKey) }))} />
          <Choice label={t("acad.fm.timeFactor")} name="time_factor" options={[{ value: "1", label: "100%" }, { value: "1.25", label: "125%" }, { value: "1.5", label: "150%" }, { value: "2", label: "200%" }]} /><Choice label={t("acad.fm.font")} name="font_pt" options={["12", "16", "18", "24", "28"]} /><Choice label={t("acad.fm.lang")} name="language" options={[{ value: "vi", label: "Tiếng Việt" }, { value: "en", label: "English" }]} /><Field label={t("acad.note")} name="note" /></ActionForm></Modal>}</div>
        <p className="text-slate-600">{t("acad.fm.variantHint")}{a.no_english > 0 && ` ${t("acad.fm.noEnglish", { n: a.no_english })}`}</p>
        <ul className="space-y-2">{a.variants.map((v) => <li key={v.id} className="flex flex-wrap items-center gap-3"><b>{v.code}</b><span>{t(`acad.fm.vk.${v.kind}` as MessageKey)} · {Math.round(v.time_factor * 100)}% · {v.font_pt} pt · {v.language}</span><span className="badge">{t(`acad.st.${v.status}` as MessageKey)}</span>
          {hasAnyRole(user, ["PRODUCT_OWNER", "PSYCHOMETRIC_LEAD", "ACCESSIBILITY_REVIEWER", "EXAM_BOARD", "EXAM_OPS"]) && <Link className="underline" href={`/quan-tri/ma-tran/ban-in/${v.id}`}>{t("acad.fm.print")}</Link>}
          {v.status === "DRAFT" && !v.mine && hasAnyRole(user, ["PRODUCT_OWNER", "PSYCHOMETRIC_LEAD", "ACCESSIBILITY_REVIEWER", "EXAM_BOARD"]) && <ActionForm action={stepVariant} submit={t("acad.to.APPROVED")} ghost><Hidden id={v.id} to="APPROVED" /></ActionForm>}</li>)}</ul>
      </section>
    </div>
  );
}
