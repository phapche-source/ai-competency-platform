import { hasAnyRole, requireRole, STAFF_ROLES } from "@/lib/auth";
import { dateLocale, pickLang, type MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { readRpc } from "@/lib/admin-rpc";
import { loadFramework } from "@/lib/framework";
import { ActionForm } from "../../action-form";
import { Area, Choice, Hidden } from "../../fields";
import { Modal } from "../../modal";
import { decideImport } from "../actions";
import { ItemImport } from "./item-import";

type Batch = { id: string; code: string; kind: string; format: string; file: string; status: string; by: string | null; mine: boolean; at: string; note: string | null; total: number; bad: number; result: { done: number; failed: { code: string; error: string }[] } | null; rows: { code: string; f: string; c: string; l: string; type: string; text: string; errors: string[] }[] | null };

export default async function ImportBatches() {
  const user = await requireRole(STAFF_ROLES);
  const [{ t, locale }, fw, { data, error }] = await Promise.all([getT(), loadFramework(), readRpc<Batch[]>("app_import_list")]);
  if (error !== undefined) return <p className="card text-red-700">{error}</p>;
  const author = hasAnyRole(user, ["ITEM_AUTHOR", "PRODUCT_OWNER", "PSYCHOMETRIC_LEAD"]), judge = hasAnyRole(user, ["PRODUCT_OWNER", "PSYCHOMETRIC_LEAD", "ITEM_REVIEWER", "SME_REVIEWER"]);
  return (
    <div className="space-y-5">
      <div className="max-w-3xl"><h1 className="text-2xl font-bold">{t("acad.im.title")}</h1><p className="mt-1 text-sm text-slate-600">{t("acad.im.lead")}</p></div>
      {author && <ItemImport competencies={fw.competencies.map((c) => ({ value: c.code, label: `${c.code} ${pickLang(c.name, locale)}` }))} />}
      <h2 className="font-semibold">{t("acad.im.batches")}</h2>
      {!data.length && <p className="card text-sm text-slate-600">{t("acad.im.empty")}</p>}
      {data.map((b) => (
        <article key={b.id} className="card space-y-2 text-sm">
          <p><b>{b.file}</b> <span className="badge">{t(`acad.im.kind.${b.kind}` as MessageKey)}</span> <span className="badge">{t(`acad.im.st.${b.status}` as MessageKey)}</span></p>
          <p className="text-xs text-slate-500">{b.code} · {b.format} · {b.by} · {new Date(b.at).toLocaleString(dateLocale(locale), { timeZone: "Asia/Ho_Chi_Minh" })} · {t("acad.im.counts", { n: b.total, m: b.bad })}{b.note && ` · ${b.note}`}</p>
          {b.result && b.status === "APPROVED" && <p>{t("acad.im.done", { n: b.result.done, m: b.result.failed.length })}</p>}
          {b.rows && <details><summary className="cursor-pointer underline">{t("acad.im.see")}</summary><ul className="mt-2 max-h-96 space-y-1 overflow-y-auto">{b.rows.map((r, i) => <li key={i} className={r.errors.length ? "text-slate-400 line-through" : ""}><span className="text-xs text-slate-500">{r.code} {r.f} {r.c} L{r.l}</span> {r.text}</li>)}</ul></details>}
          {b.status === "PENDING" && (judge || b.mine) && (
            <Modal label={t("acad.im.decide")} title={b.code}><ActionForm action={decideImport} submit={t("desk.save")}><Hidden id={b.id} /><Choice label={t("acad.out.move")} name="to" options={(b.mine ? ["WITHDRAWN"] : ["APPROVED", "REJECTED"]).map((x) => ({ value: x, label: t(`acad.to.${x}` as MessageKey) }))} /><Area label={t("acad.note")} name="note" /></ActionForm></Modal>
          )}
        </article>
      ))}
    </div>
  );
}
