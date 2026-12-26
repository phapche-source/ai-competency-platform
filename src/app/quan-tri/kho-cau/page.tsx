import Link from "next/link";
import { hasAnyRole, requireRole, STAFF_ROLES } from "@/lib/auth";
import { pickLang, type MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { readRpc } from "@/lib/admin-rpc";
import { DIFFICULTIES, ITEM_TYPES } from "@/lib/bank/content";
import { loadFramework } from "@/lib/framework";
import { STAGES } from "@/lib/review/stages";
import { ActionForm } from "../action-form";
import { Area, Choice, Field, Hidden } from "../fields";
import { Modal } from "../modal";
import { PAGE_SIZE, Pager, pageNumber } from "../pager";
import { addFlag, bulkEdit, clearFlag } from "./actions";
import { SelectAll } from "./select-all";

type Row = { id: string; code: string; f: string; c: string; l: number; d: string | null; type: string; status: string; text: string; version: number; anchor: boolean; anchor_group: string | null; security: string; stimulus: string | null; due: string | null; license: string | null; flags: { id: string; kind: string; note: string }[] };
const FLAGS = ["COPYRIGHT", "PERSONAL_DATA", "TRADEMARK", "LAW_OUTDATED", "SENSITIVE"];

export default async function BankSearch({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireRole(STAFF_ROLES);
  const [sp, { t, locale }, fw] = await Promise.all([searchParams, getT(), loadFramework()]);
  const page = Math.max(1, Number(sp.p) || 1);
  const { data, error } = await readRpc<{ total: number; rows: Row[] }>("app_item_search", { p: { ...sp, offset: (page - 1) * PAGE_SIZE } });
  const editor = hasAnyRole(user, ["PRODUCT_OWNER", "PSYCHOMETRIC_LEAD", "ITEM_AUTHOR"]), lead = hasAnyRole(user, ["PRODUCT_OWNER", "PSYCHOMETRIC_LEAD"]), clear = hasAnyRole(user, ["PRODUCT_OWNER", "PSYCHOMETRIC_LEAD", "SECURITY_REVIEWER", "EXAM_BOARD"]);
  const comps = fw.competencies.map((c) => ({ value: c.code, label: `${c.code} ${pickLang(c.name, locale)}` }));
  const types = ITEM_TYPES.map((x) => ({ value: x, label: t(`acad.type.${x}` as MessageKey) })), diffs = DIFFICULTIES.map((x) => ({ value: x, label: t(`acad.diff.${x}` as MessageKey) }));
  const keep = t("acad.bk.keep"), stage = (s: string) => t(`adm.stage.${s}` as MessageKey);
  return (
    <div className="space-y-5">
      <div className="max-w-3xl"><h1 className="text-2xl font-bold">{t("acad.bk.title")}</h1><p className="mt-1 text-sm text-slate-600">{t("acad.bk.lead")}</p></div>
      <form className="card grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field label={t("acad.bk.words")} name="q" value={sp.q} maxLength={200} className="sm:col-span-2" />
        <Choice label={t("adm.population")} name="f" value={sp.f} empty={t("desk.all")} options={["F1", "F2", "F3", "F4", "F5", "F6"]} />
        <Choice label={t("acad.competency")} name="c" value={sp.c} empty={t("desk.all")} options={comps} />
        <Choice label={t("acad.level")} name="l" value={sp.l} empty={t("desk.all")} options={["1", "2", "3", "4", "5"]} />
        <Choice label={t("acad.bk.type")} name="type" value={sp.type} empty={t("desk.all")} options={types} />
        <Choice label={t("acad.status")} name="status" value={sp.status} empty={t("desk.all")} options={STAGES.map((s) => ({ value: s, label: stage(s) }))} />
        <Choice label={t("acad.bk.difficulty")} name="d" value={sp.d} empty={t("desk.all")} options={diffs} />
        <div className="flex flex-wrap gap-4 text-sm sm:col-span-2 lg:col-span-3">
          {(["anchor", "legal", "mine"] as const).map((k) => <label key={k} className="flex gap-2"><input type="checkbox" name={k} value="1" defaultChecked={sp[k] === "1"} />{t(`acad.bk.only.${k}`)}</label>)}
        </div>
        <button className="btn justify-center">{t("desk.search")}</button>
      </form>
      {error !== undefined ? <p className="card text-red-700">{error}</p> : (
        <>
          {editor && (
            <details className="card text-sm">
              <summary className="cursor-pointer font-semibold">{t("acad.bk.bulk")}</summary>
              <ActionForm id="bulk" action={bulkEdit} submit={t("acad.bk.apply")} className="mt-3 space-y-3">
                <p className="text-xs text-slate-600">{t("acad.bk.bulkHint")}</p>
                <Choice label={t("acad.bk.what")} name="$what" options={[{ value: "fields", label: t("acad.bk.fields") }, ...(lead ? [{ value: "anchorOn", label: t("acad.bk.anchorOn") }, { value: "anchorOff", label: t("acad.bk.anchorOff") }] : [])]} />
                <div className="grid gap-3 sm:grid-cols-3">
                  <Choice label={t("acad.competency")} name="set_c" empty={keep} options={comps} />
                  <Choice label={t("acad.level")} name="set_l" empty={keep} options={["1", "2", "3", "4", "5"]} />
                  <Choice label={t("acad.bk.difficulty")} name="set_d" empty={keep} options={diffs} />
                  <Field label={t("acad.bk.cognitive")} name="set_cognitive" /><Field label={t("acad.bk.seconds")} name="set_seconds" type="number" min={5} max={7200} />
                  <Choice label={t("acad.bk.part")} name="set_stage" empty={keep} options={[{ value: "THEORY", label: t("acad.bk.theory") }, { value: "PRACTICAL", label: t("acad.bk.practical") }]} />
                  <Field label={t("acad.bk.family")} name="set_family" /><Field label={t("acad.bk.stimulus")} name="set_stimulus" /><Field label={t("acad.bk.outcome")} name="set_outcome" />
                  <Choice label={t("acad.bk.ai")} name="set_ai" empty={keep} options={["PROHIBITED", "RESTRICTED", "PERMITTED"].map((x) => ({ value: x, label: t(`acad.bk.aiUse.${x}` as MessageKey) }))} />
                  <Choice label={t("acad.bk.security")} name="set_security" empty={keep} options={["confidential", "restricted"].map((x) => ({ value: x, label: t(`acad.bk.sec.${x}` as MessageKey) }))} />
                  <Field label={t("acad.bk.due")} name="set_due" type="date" /><Field label={t("acad.bk.license")} name="set_license" />
                  {lead && <Field label={t("acad.bk.anchorGroup")} name="anchor_group" />}
                </div>
                <Field label={t("desk.reason")} name="reason" required />
              </ActionForm>
            </details>
          )}
          <div className="flex items-center gap-4 text-sm text-slate-600"><span>{t("acad.count", { n: data.total })}</span>{editor && <SelectAll form="bulk" label={t("acad.bk.all")} />}</div>
          <ul className="space-y-3">
            {data.rows.map((r) => (
              <li key={r.id} className="card flex gap-3 text-sm">
                {editor && <input form="bulk" type="checkbox" name="ids" value={r.id} aria-label={r.code} className="mt-1 h-4 w-4 shrink-0" />}
                <div className="min-w-0 flex-1 space-y-1.5">
                  <p className="break-words">{r.text}</p>
                  <p className="text-xs text-slate-500">{r.code} · {r.f} · {r.c} · L{r.l} · {r.d ? t(`acad.diff.${r.d}` as MessageKey) : "—"} · {t(`acad.type.${r.type}` as MessageKey)}{r.stimulus && ` · ${r.stimulus}`}{r.due && ` · ${t("acad.bk.due")} ${r.due}`}</p>
                  <p className="flex flex-wrap gap-2"><span className="badge">{stage(r.status)}</span>{r.anchor && <span className="badge !bg-blue-100 !text-blue-900">{t("acad.bk.anchor", { g: r.anchor_group ?? "" })}</span>}{r.flags.map((g) => <span key={g.id} className="badge !bg-red-100 !text-red-900" title={g.note}>{t(`acad.flag.${g.kind}` as MessageKey)}</span>)}</p>
                  <div className="flex flex-wrap gap-4">
                    <Link className="text-xs text-slate-600 underline" href={`/quan-tri/kho-cau/soan?code=${encodeURIComponent(r.code)}`}>{t("acad.bk.open")}</Link>
                    <Modal label={t("acad.flag.add")} title={`${t("acad.flag.add")} · ${r.code}`}>
                      <p className="text-xs text-slate-600">{t("acad.flag.hint")}</p>
                      <ActionForm action={addFlag} submit={t("desk.save")}><Hidden id={r.id} /><Choice label={t("acad.flag.kind")} name="kind" options={FLAGS.map((x) => ({ value: x, label: t(`acad.flag.${x}` as MessageKey) }))} /><Area label={t("acad.note")} name="note" required /></ActionForm>
                    </Modal>
                    {clear && r.flags.map((g) => (
                      <Modal key={g.id} label={t("acad.flag.clear", { x: t(`acad.flag.${g.kind}` as MessageKey) })} title={r.code}>
                        <p>{g.note}</p><ActionForm action={clearFlag} submit={t("desk.save")}><Hidden id={g.id} /><Area label={t("acad.flag.how")} name="note" required /></ActionForm>
                      </Modal>
                    ))}
                  </div>
                </div>
              </li>
            ))}
          </ul>
          <Pager page={pageNumber(sp.p, data.total)} total={data.total} query={sp} />
        </>
      )}
    </div>
  );
}
