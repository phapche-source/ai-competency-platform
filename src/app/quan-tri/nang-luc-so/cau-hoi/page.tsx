import { hasAnyRole, requireRole } from "@/lib/auth";
import { contentLang, type MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { examCall } from "@/lib/exam/theory";
import { nlsError } from "@/lib/nls/api";
import Link from "next/link";
import { importItemsAction } from "../actions";
import { BulkMove } from "../bank-actions";
import { pickProgram } from "../data";
import { ImportFile } from "../import-file";
import { BANK_APPROVE, BANK_AUTHOR, BANK_STATUSES, BANK_VIEW, type BankStatus, type Item } from "../shared";
import { ProgramSwitch } from "../tabs";

const PAGE = 25;

export default async function Items({ searchParams }: { searchParams: Promise<{ ct?: string; tt?: string; nl?: string; p?: string }> }) {
  const user = await requireRole(BANK_VIEW);
  const [q, { t, locale }] = await Promise.all([searchParams, getT()]);
  const lang = contentLang(locale);
  const status = BANK_STATUSES.includes(q.tt as BankStatus) ? (q.tt as BankStatus) : null;
  let picked, list: { total: number; rows: Item[] };
  const page = Math.max(1, Math.trunc(Number(q.p)) || 1);
  try {
    picked = await pickProgram(q.ct);
    list = await examCall("ap_items_list", { p_program: picked.program.code, p_status: status, p_topic: q.nl || null, p_page: page });
  } catch (e) { return <p className="card text-red-700">{await nlsError(e)}</p>; }
  const { programs, program } = picked;
  const href = (p: number) => `?${new URLSearchParams({ ct: program.code, ...(status ? { tt: status } : {}), ...(q.nl ? { nl: q.nl } : {}), p: String(p) })}`;
  return (
    <div className="space-y-5">
      <ProgramSwitch programs={programs.map((p) => ({ code: p.code, label: p.name[lang] }))} current={program.code} />
      {hasAnyRole(user, BANK_AUTHOR) && (
        <details className="card"><summary className="cursor-pointer font-semibold">{t("nlm.import")}</summary>
          <p className="my-3 text-sm text-slate-600">{t("nlm.importLead")}</p>
          <ImportFile key={program.code} action={importItemsAction} hidden={{ program: program.code }} template="/quan-tri/nang-luc-so/mau/cau-hoi" />
        </details>
      )}
      <form className="card flex flex-wrap items-end gap-3 text-sm">
        <input type="hidden" name="ct" value={program.code} />
        <label>{t("nlm.status")}<select name="tt" className="input mt-1" defaultValue={status ?? ""}><option value="">{t("nlm.all")}</option>{BANK_STATUSES.map((s) => <option key={s} value={s}>{t(`nlm.bs.${s}` as MessageKey)}</option>)}</select></label>
        <label className="min-w-0 flex-1 basis-60">{t("nlm.topics")}<select name="nl" className="input mt-1" defaultValue={q.nl ?? ""}><option value="">{t("nlm.all")}</option>{program.topics?.map((x) => <option key={x.code} value={x.code}>{program.prefix}{x.code} {x.vi}</option>)}</select></label>
        <button className="btn">{t("nlm.filter")}</button>
      </form>
      {status && list.rows.length > 0 && <BulkMove key={`${status}${page}${list.rows[0].id}`} rows={list.rows.map(({ id, code, mine }) => ({ id, code, mine }))} status={status} canApprove={hasAnyRole(user, BANK_APPROVE)} />}
      <section className="card space-y-3 text-sm">
        <h2 className="text-base font-semibold">{t("nlm.itemsN", { n: list.total })}</h2>
        {!list.total && <p className="text-slate-500">{t("nlm.empty")}</p>}
        <ul className="divide-y divide-slate-100">{list.rows.map((i) => (
          <li key={i.id} className="py-3">
            <details>
              <summary className="cursor-pointer">
                <span className="font-mono text-xs text-slate-500">{i.code}</span> <span className="badge">{t(`nlm.bs.${i.status}` as MessageKey)}</span> <span className="badge">{t(`nlm.df.${i.difficulty}` as MessageKey)}</span> <span className="badge">{t(`nlm.ty.${i.item_type}` as MessageKey)}</span>
                {i.branch_code && <> <span className="badge">{i.branch_code}</span></>}{i.mine && <> <span className="badge">{t("nlm.mine")}</span></>}
                <span className="mt-1 block font-medium">{i.stem[lang] ?? i.stem.vi}</span>
              </summary>
              <div className="mt-2 space-y-2 pl-4">
                <ul className="space-y-1">{i.options.map((o) => {
                  const right = Array.isArray(i.answer_key) ? i.answer_key.includes(o.key) : i.answer_key[o.key];
                  return <li key={o.key} className={right ? "font-semibold text-emerald-800" : ""}>{o.key}. {o.text[lang] ?? o.text.vi}{i.item_type === "true_false" ? ` (${t(right ? "nlm.correct" : "nlm.wrong")})` : right ? " ✓" : ""}</li>;
                })}</ul>
                <p><b>{t("nlm.rationale")}:</b> {i.rationale}</p><p><b>{t("nlm.source")}:</b> {i.source}</p>
                {i.review_note && <p><b>{t("nlm.note")}:</b> {i.review_note}</p>}
              </div>
            </details>
          </li>
        ))}</ul>
        {list.total > PAGE && (
          <nav className="flex justify-center gap-3">
            {page > 1 && <Link className="btn-ghost" href={href(page - 1)}>{t("desk.prevPage")}</Link>}
            <span className="self-center">{t("desk.pageOf", { n: page, m: Math.ceil(list.total / PAGE) })}</span>
            {page * PAGE < list.total && <Link className="btn-ghost" href={href(page + 1)}>{t("desk.nextPage")}</Link>}
          </nav>
        )}
      </section>
    </div>
  );
}
