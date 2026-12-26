import { hasAnyRole, requireRole, STAFF_ROLES } from "@/lib/auth";
import { dateLocale, type MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { readRpc } from "@/lib/admin-rpc";
import { ActionForm } from "../../action-form";
import { Area, Choice, Field, Hidden } from "../../fields";
import { Modal } from "../../modal";
import { decideConfig, proposeBands, type LevelSpec } from "../actions";
import { BP_EDITORS } from "../shared";
import { LevelEditor } from "./level-editor";

type Bands = { mins: Record<string, number> };
type Config = { bands: Bands; band_source: string; levels: Record<string, LevelSpec & { source: string; note: string | null }>; supply: { l: number; type: string | null; n: number; ready: number }[];
  changes: { id: string; kind: string; ref: string; before: Bands & LevelSpec; after: Bands & LevelSpec; reason: string; status: string; by: string | null; mine: boolean; at: string; decider: string | null; note: string | null }[] };
const L = ["L1", "L2", "L3", "L4", "L5"];

export default async function ExamConfig() {
  const user = await requireRole(STAFF_ROLES);
  const [{ t, locale }, { data: c, error }] = await Promise.all([getT(), readRpc<Config>("app_config_get")]);
  if (error !== undefined) return <p className="card text-red-700">{error}</p>;
  const canEdit = hasAnyRole(user, BP_EDITORS), judge = hasAnyRole(user, ["PRODUCT_OWNER", "PSYCHOMETRIC_LEAD", "EXAM_BOARD"]);
  const types = [...new Map(L.flatMap((l) => c.levels[l]?.parts ?? []).map((p) => [p.type, { value: p.type, label: p.title_vi, en: p.title_en }])).values()];
  const show = (k: string, v: unknown): string => k === "parts" ? (v as LevelSpec["parts"]).map((p) => `${p.title_vi} ×${p.n}${p.domains?.length ? ` (${p.domains.join(", ")})` : ""}${p.marks ? ` ${p.marks}đ` : ""}`).join("; ") : k === "mins" ? L.map((l) => `${l}: ${(v as Record<string, number>)[l]}`).join(", ") : String(v ?? "—");
  return (
    <div className="space-y-5">
      <div className="max-w-3xl"><h1 className="text-2xl font-bold">{t("acad.cfg.title")}</h1><p className="mt-1 text-sm text-slate-600">{t("acad.cfg.lead")}</p></div>
      <section className="card space-y-3 text-sm"><h2 className="font-semibold">{t("acad.cfg.bands")}</h2><p className="text-slate-600">{t("acad.cfg.bandsLead")}</p>
        <ol className="flex flex-wrap gap-2">{L.map((l) => <li key={l} className="rounded-lg border border-slate-200 px-3 py-2"><b>{l}</b> {t("acad.cfg.from", { n: c.bands.mins[l] })}</li>)}</ol><p className="text-xs text-slate-500">{t("acad.ext.provenance")}: {c.band_source}</p>
        {canEdit && <Modal label={t("acad.cfg.propose")} title={t("acad.cfg.bands")}><ActionForm action={proposeBands} submit={t("acad.cfg.send")}>{L.map((l) => <Field key={l} label={t("acad.cfg.minFor", { l })} name={l} type="number" min={1} max={130} step={0.5} value={c.bands.mins[l]} required />)}<Area label={t("desk.reason")} name="reason" required /></ActionForm></Modal>}
      </section>
      {L.map((l) => { const s = c.levels[l]; return s && (
        <section key={l} className="card space-y-2 text-sm"><h2 className="font-semibold">{l} · {s.title_vi}</h2>
          <p>{t("acad.cfg.sum", { d: s.duration ?? "—", t: s.total ?? "—", p: s.part1 ?? "—", x: s.pass })}</p>
          <table className="tbl"><thead><tr><th>{t("acad.cfg.part")}</th><th>{t("acad.cfg.count")}</th><th>{t("acad.bp.domain")}</th><th>{t("acad.cfg.marks")}</th><th>{t("acad.cfg.stock")}</th></tr></thead><tbody>{s.parts.map((p, i) => { const k = c.supply.find((x) => `L${x.l}` === l && x.type === p.type); return <tr key={i}><td>{p.title_vi}</td><td>{p.n}</td><td>{p.domains?.join(", ") ?? "—"}</td><td>{p.marks ?? "—"}</td><td>{k ? `${k.ready}/${k.n}` : "—"}</td></tr>; })}</tbody></table>
          <p className="text-xs text-slate-500">{t("acad.ext.provenance")}: {s.source}{s.note && `. ${s.note}`}</p>
          {canEdit && <Modal label={t("acad.cfg.propose")} title={`${l} · ${s.title_vi}`}><LevelEditor level={l} spec={{ title_vi: s.title_vi, title_en: s.title_en, duration: s.duration, total: s.total, part1: s.part1, pass: s.pass, topics: s.topics, evidence: s.evidence, capability: s.capability, parts: s.parts }} types={types} /></Modal>}
        </section>); })}
      <h2 className="font-semibold">{t("acad.cfg.changes")}</h2>
      {!c.changes.length && <p className="card text-sm text-slate-600">{t("acad.cfg.none")}</p>}
      {c.changes.map((x) => (
        <article key={x.id} className="card space-y-2 text-sm"><p><b>{x.kind === "BANDS" ? t("acad.cfg.bands") : x.ref}</b> <span className="badge">{t(`acad.cfg.st.${x.status}` as MessageKey)}</span></p><p className="text-xs text-slate-500">{x.by} · {new Date(x.at).toLocaleString(dateLocale(locale), { timeZone: "Asia/Ho_Chi_Minh" })}{x.decider && ` · ${x.decider}`}{x.note && ` · ${x.note}`}</p><p>{x.reason}</p>
          <ul>{Object.keys(x.after).filter((k) => JSON.stringify(x.before[k as "mins"]) !== JSON.stringify(x.after[k as "mins"]) && show(k, x.before[k as "mins"]) !== show(k, x.after[k as "mins"])).map((k) => <li key={k}><b>{t(`acad.cfg.k.${k}` as MessageKey)}:</b> <del className="bg-red-50">{show(k, x.before[k as "mins"])}</del> <ins className="bg-emerald-50 no-underline">{show(k, x.after[k as "mins"])}</ins></li>)}</ul>
          {x.status === "PENDING" && (x.mine || judge) && <Modal label={t("acad.cfg.decide")} title={x.ref}><p>{t("acad.cfg.applyNote")}</p><ActionForm action={decideConfig} submit={t("desk.save")}><Hidden id={x.id} /><Choice label={t("acad.out.move")} name="to" options={(x.mine ? ["WITHDRAWN"] : ["APPLIED", "REJECTED"]).map((v) => ({ value: v, label: t(`acad.cfg.to.${v}` as MessageKey) }))} /><Area label={t("acad.note")} name="note" /></ActionForm></Modal>}
        </article>
      ))}
    </div>
  );
}
