import Link from "next/link";
import { hasAnyRole, requireRole, STAFF_ROLES } from "@/lib/auth";
import type { MessageKey } from "@/i18n/config";
import { pickLang } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { readRpc } from "@/lib/admin-rpc";
import { loadFramework } from "@/lib/framework";
import { ActionForm } from "../action-form";
import { Area, Choice, Hidden } from "../fields";
import { Modal } from "../modal";
import { resolveGap } from "./actions";
import { FS, LEVELS, type Matrix } from "./shared";

const KINDS = ["outcomes", "items", "tasks", "rubrics", "modules"] as const;

export default async function CoverageMatrix({ searchParams }: { searchParams: Promise<{ f?: string; g?: string }> }) {
  const user = await requireRole(STAFF_ROLES);
  const [sp, { t, locale }, fw] = await Promise.all([searchParams, getT(), loadFramework()]);
  const f = FS.includes(sp.f ?? "") ? sp.f! : "F1";
  const grade = f === "F1" && Number(sp.g) >= 1 && Number(sp.g) <= 12 ? Number(sp.g) : null;
  const { data: m, error } = await readRpc<Matrix>("app_fw_matrix", { p_f: f, p_grade: grade });
  const canGap = hasAnyRole(user, ["FRAMEWORK_OWNER", "PSYCHOMETRIC_LEAD", "PRODUCT_OWNER"]);
  const range = fw.populations.find((p) => p.code === f);
  const inRange = (l: number) => (!range?.minLevel || `L${l}` >= range.minLevel) && (!range?.maxLevel || `L${l}` <= range.maxLevel);
  const at = (rows: { c: string; l: number; n: number }[] | null | undefined, c: string, l: number) => rows?.find((x) => x.c === c && x.l === l)?.n ?? 0;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold">{t("acad.mx.title")}</h1>
        <p className="mt-1 max-w-3xl text-sm text-slate-600">{t("acad.mx.lead")}</p>
      </div>
      <form className="card flex flex-wrap items-end gap-3">
        <Choice label={t("adm.population")} name="f" value={f} options={fw.populations.map((p) => ({ value: p.code, label: `${p.code} · ${pickLang(p.name, locale)}` }))} />
        {f === "F1" && <Choice label={t("acad.grade")} name="g" value={grade ?? ""} empty={t("desk.all")} options={Array.from({ length: 12 }, (_, i) => String(i + 1))} />}
        <button className="btn">{t("acad.view")}</button>
      </form>
      {error !== undefined ? <p className="card text-red-700">{error}</p> : (
        <>
          <section className="card space-y-3">
            <p className="text-xs text-slate-600">{KINDS.slice(0, 3).map((k) => <span key={k} className="mr-4"><b>{t(`acad.mx.short.${k}` as MessageKey)}</b> {t(`acad.mx.${k}` as MessageKey)}</span>)}</p>
            <div className="overflow-x-auto">
              <table className="tbl">
                <thead><tr><th>{t("acad.competency")}</th>{LEVELS.map((l) => <th key={l}>L{l}</th>)}<th>{t("acad.mx.rubrics")}</th><th>{t("acad.mx.modules")}</th></tr></thead>
                <tbody>
                  {fw.competencies.map((c) => (
                    <tr key={c.code}>
                      <td><b>{c.code}</b> {pickLang(c.name, locale)}</td>
                      {LEVELS.map((l) => {
                        const o = at(m.outcomes, c.code, l), i = at(m.items, c.code, l), k = m.tasks?.find((x) => x.d === c.domain && x.l === `L${l}`)?.n ?? 0;
                        const hole = inRange(l) && (!o || !i);
                        return (
                          <td key={l} className={`whitespace-nowrap text-xs tabular-nums ${!inRange(l) ? "bg-slate-50 text-slate-400" : hole ? "bg-amber-50 text-amber-900" : "bg-emerald-50 text-emerald-900"}`}>
                            <Link href={`/quan-tri/khung/chuan-dau-ra?f=${f}&c=${c.code}${grade ? `&g=${grade}` : ""}`}>{t("acad.mx.short.outcomes")} {o}</Link><br />
                            {t("acad.mx.short.items")} {i}<br />{t("acad.mx.short.tasks")} {k}
                          </td>
                        );
                      })}
                      <td className="tabular-nums">{(m.rubrics ?? []).filter((r) => r.c === c.code || (!r.c && (r.d === c.domain || !r.d))).reduce((s, r) => s + r.n, 0)}</td>
                      <td className="tabular-nums">{m.modules?.find((x) => x.c === c.code)?.n ?? 0}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-slate-500">{t("acad.mx.legend")}</p>
          </section>
          {grade && (
            <section className="card space-y-2">
              <h2 className="font-semibold">{t("acad.mx.gradeList", { g: grade, n: m.grades?.length ?? 0 })}</h2>
              <ul className="divide-y divide-slate-100 text-sm">
                {m.grades?.map((x) => <li key={x.code} className="py-2"><span className="badge">{x.c}{x.l ? ` · L${x.l}` : ""}</span> {x.text} <span className="text-xs text-slate-500">{t(`acad.st.${x.status}` as MessageKey)}</span></li>)}
              </ul>
            </section>
          )}
          <section className="card space-y-3">
            <h2 className="font-semibold">{t("acad.mx.gaps")}</h2>
            {!m.gaps?.length ? <p className="text-sm text-slate-600">{t("acad.mx.noGaps")}</p> : (
              <ul className="divide-y divide-slate-100 text-sm">
                {m.gaps.map((g) => (
                  <li key={g.gap_id} className="space-y-1 py-3">
                    <p><span className="badge">{g.domain_id}</span> <span className="badge">{t(`acad.gap.${g.status}` as MessageKey)}</span> {g.gap_reason}</p>
                    <p className="text-xs text-slate-500">{g.action_required}{g.resolution_note && ` · ${g.resolution_note}`}</p>
                    {canGap && (
                      <Modal label={t("acad.mx.gapUpdate")} title={t("acad.mx.gapUpdate")}>
                        <ActionForm action={resolveGap} submit={t("desk.save")}>
                          <Hidden id={g.gap_id} />
                          <Choice label={t("acad.status")} name="status" value={g.status} options={["UNDER_REVIEW", "ACADEMIC_INPUT_REQUIRED", "RESOLVED", "ACCEPTED_AS_DEFERRED"].map((s) => ({ value: s, label: t(`acad.gap.${s}` as MessageKey) }))} />
                          <Area label={t("desk.reason")} name="note" required />
                        </ActionForm>
                      </Modal>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}
