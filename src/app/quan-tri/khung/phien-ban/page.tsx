import Link from "next/link";
import { hasAnyRole, requireRole, STAFF_ROLES } from "@/lib/auth";
import { dateLocale, type MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { readRpc } from "@/lib/admin-rpc";
import { ActionForm } from "../../action-form";
import { Area, Choice, Hidden } from "../../fields";
import { Modal } from "../../modal";
import { createVersion, stepVersion } from "../actions";
import { diffSnapshots, FS, type Snapshot } from "../shared";

type Version = { id: string; version: number; status: string; summary: string; type: string; hash: string; intact: boolean; created_at: string; created_by: string | null; mine: boolean; approved_by: string | null; from: string | null; to: string | null };
const NEXT: Record<string, string[]> = { DRAFT: ["IN_REVIEW"], IN_REVIEW: ["APPROVED", "REJECTED"] };
const LIMIT = 300;

export default async function Versions({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireRole(STAFF_ROLES);
  const [sp, { t, locale }] = await Promise.all([searchParams, getT()]);
  const f = FS.includes(sp.f ?? "") ? sp.f! : "F1";
  const { data: rows, error } = await readRpc<Version[]>("app_fw_versions", { p_f: f });
  if (error !== undefined) return <p className="card text-red-700">{error}</p>;
  const a = rows.find((r) => r.id === sp.a), b = rows.find((r) => r.id === sp.b);
  const pair = a ? await readRpc<{ a: Snapshot; b: Snapshot }>("app_fw_version_pair", { p_f: f, p_a: a.id, p_b: b?.id ?? null }) : null;
  const changes = pair?.data ? diffSnapshots(pair.data.a, pair.data.b) : null;
  const day = (d: string | null) => (d ? new Date(d).toLocaleDateString(dateLocale(locale), { timeZone: "Asia/Ho_Chi_Minh" }) : "");
  const live = rows.find((r) => r.status === "APPROVED");
  return (
    <div className="space-y-5">
      <div className="max-w-3xl"><h1 className="text-2xl font-bold">{t("acad.ver.title")}</h1><p className="mt-1 text-sm text-slate-600">{t("acad.ver.lead")}</p></div>
      <nav className="flex flex-wrap gap-2">{FS.map((x) => <Link key={x} href={`?f=${x}`} className={x === f ? "btn" : "btn-ghost"}>{x}</Link>)}</nav>
      {hasAnyRole(user, ["FRAMEWORK_OWNER", "ITEM_AUTHOR", "PSYCHOMETRIC_LEAD", "EXAM_BOARD"]) && (
        <section className="card"><ActionForm action={createVersion} submit={t("acad.ver.create")}>
          <Hidden f={f} />
          <h2 className="font-semibold">{t("acad.ver.new", { f })}</h2>
          <Choice label={t("acad.ver.type")} name="type" options={["MINOR", "MAJOR", "EDITORIAL"].map((x) => ({ value: x, label: t(`acad.ver.types.${x}` as MessageKey) }))} />
          <Area label={t("acad.ver.summary")} name="summary" required />
        </ActionForm></section>
      )}
      <section className="card overflow-x-auto">
        {!rows.length ? <p className="text-sm text-slate-600">{t("acad.ver.empty")}</p> : (
          <table className="tbl">
            <thead><tr><th>{t("acad.ver.no")}</th><th>{t("acad.status")}</th><th>{t("acad.ver.summary")}</th><th>{t("acad.ver.people")}</th><th /></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td><b>v{r.version}</b><div className="text-xs text-slate-500">{t(`acad.ver.types.${r.type}` as MessageKey)}</div></td>
                  <td><span className={`badge ${r === live ? "!bg-emerald-100 !text-emerald-800" : ""}`}>{r === live ? t("acad.ver.current") : r.status === "APPROVED" ? t("acad.ver.old") : t(`acad.st.${r.status}` as MessageKey)}</span>{!r.intact && <p className="text-xs text-red-700">{t("acad.ver.broken")}</p>}</td>
                  <td>{r.summary}{r.from && <div className="text-xs text-slate-500">{t("acad.ver.from", { d: day(r.from) })}</div>}</td>
                  <td className="text-xs">{r.created_by} · {day(r.created_at)}{r.approved_by && <div>{t("acad.approvedBy", { who: r.approved_by })}</div>}</td>
                  <td className="space-y-1 text-xs">
                    <Link className="block underline" href={`?f=${f}&a=${r.id}`}>{t("acad.ver.compareNow")}</Link>
                    {rows.length > 1 && rows[rows.indexOf(r) + 1] && <Link className="block underline" href={`?f=${f}&a=${rows[rows.indexOf(r) + 1].id}&b=${r.id}`}>{t("acad.ver.comparePrev")}</Link>}
                    {NEXT[r.status] && (
                      <Modal label={t("acad.move")} title={`${f} v${r.version}`}>
                        <ActionForm action={stepVersion} submit={t("desk.save")}>
                          <Hidden id={r.id} />
                          <Choice label={t("acad.out.move")} name="to" options={NEXT[r.status].map((x) => ({ value: x, label: t(`acad.to.${x}` as MessageKey) }))} />
                          <Area label={t("acad.note")} name="note" />
                        </ActionForm>
                      </Modal>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
      {pair?.error && <p className="card text-red-700">{pair.error}</p>}
      {changes && (
        <section className="card space-y-3">
          <h2 className="font-semibold">{t("acad.ver.diff", { a: `v${a!.version}`, b: b ? `v${b.version}` : t("acad.ver.now"), n: changes.length })}</h2>
          {!changes.length ? <p className="text-sm text-slate-600">{t("acad.ver.same")}</p> : (
            <div className="overflow-x-auto"><table className="tbl">
              <thead><tr><th>{t("acad.ver.where")}</th><th>{t("acad.before")}</th><th>{t("acad.after")}</th></tr></thead>
              <tbody>{changes.slice(0, LIMIT).map((c) => <tr key={c.path}><td className="text-xs">{c.path}</td><td className="bg-red-50/50 text-sm">{c.before ?? <i className="text-slate-400">{t("acad.ver.added")}</i>}</td><td className="bg-emerald-50/50 text-sm">{c.after ?? <i className="text-slate-400">{t("acad.ver.removed")}</i>}</td></tr>)}</tbody>
            </table></div>
          )}
          {changes.length > LIMIT && <p className="text-xs text-slate-500">{t("acad.ver.first", { n: LIMIT })}</p>}
        </section>
      )}
    </div>
  );
}
