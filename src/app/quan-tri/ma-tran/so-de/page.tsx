import { requireRole } from "@/lib/auth";
import type { MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { readRpc } from "@/lib/admin-rpc";
import { UUID } from "@/lib/rpc-error";
import { Choice } from "../../fields";
import type { FormRow } from "../shared";

type Counts = Record<string, number>;
type Side = { id: string; code: string; n: number; seconds: number; timed: number; anchors: number; dom: Counts; lvl: Counts; diff: Counts; type: Counts; comp: Counts; key: Counts };
type Compare = { a: Side; b: Side; shared: string[]; overlap: { shared_items: number; shared_anchor_items: number }; measured: { chenh_lech_do_kho: number; nguong: number; so_cau_neo_chung: number; tuong_duong: boolean; de_a: { ty_le_phu_thong_ke?: string | number }; de_b: { ty_le_phu_thong_ke?: string | number } } };

export default async function CompareForms({ searchParams }: { searchParams: Promise<{ a?: string; b?: string }> }) {
  await requireRole(["BLUEPRINT_OWNER", "PRODUCT_OWNER", "PSYCHOMETRIC_LEAD", "EXAM_OPS", "CHIEF_RATER", "EXAM_BOARD", "TECH_LEAD"]);
  const [{ a, b }, { t }] = await Promise.all([searchParams, getT()]);
  const ready = UUID.test(a ?? "") && UUID.test(b ?? "") && a !== b;
  const [forms, r] = await Promise.all([readRpc<FormRow[]>("app_form_list"), ready ? readRpc<Compare>("app_form_compare", { p_a: a, p_b: b }) : null]);
  if (forms.error !== undefined) return <p className="card text-red-700">{forms.error}</p>;
  const options = forms.data.map((f) => ({ value: f.id, label: `${f.code} (${f.n})` })), c = r?.data;
  const tables: [MessageKey, "dom" | "lvl" | "diff" | "type" | "comp" | "key", (k: string) => string][] = [
    ["acad.bp.domain", "dom", (k) => k], ["acad.level", "lvl", (k) => k], ["acad.bk.difficulty", "diff", (k) => t(`acad.diff.${k}` as MessageKey)], ["acad.bk.type", "type", (k) => t(`acad.type.${k}` as MessageKey)], ["acad.competency", "comp", (k) => k], ["acad.cmp.key", "key", (k) => k]];
  const gap = c ? (["dom", "lvl", "diff", "type"] as const).reduce((s, k) => s + [...new Set([...Object.keys(c.a[k]), ...Object.keys(c.b[k])])].reduce((x, y) => x + Math.abs((c.a[k][y] ?? 0) - (c.b[k][y] ?? 0)), 0), 0) : 0;
  return (
    <div className="space-y-5">
      <div className="max-w-3xl"><h1 className="text-2xl font-bold">{t("acad.cmp.title")}</h1><p className="mt-1 text-sm text-slate-600">{t("acad.cmp.lead")}</p></div>
      <form className="card grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]"><Choice label={t("acad.cmp.a")} name="a" value={a} empty="—" options={options} /><Choice label={t("acad.cmp.b")} name="b" value={b} empty="—" options={options} /><button className="btn justify-center">{t("acad.cmp.go")}</button></form>
      {r?.error && <p className="card text-red-700">{r.error}</p>}
      {c && (
        <>
          <section className="card space-y-1 text-sm">
            <p className={gap ? "text-amber-800" : "text-emerald-800"}>{gap ? t("acad.cmp.contentDiff", { n: gap }) : t("acad.cmp.contentSame")}</p>
            <p>{t("acad.cmp.shared", { n: c.shared.length, a: c.overlap.shared_anchor_items })}</p>
            <p>{t("acad.cmp.time", { a: c.a.timed ? Math.round(c.a.seconds / 60) : "—", b: c.b.timed ? Math.round(c.b.seconds / 60) : "—" })}</p>
            <p>{c.measured.so_cau_neo_chung < 10 ? t("acad.cmp.noStats", { n: c.measured.so_cau_neo_chung }) : t(c.measured.tuong_duong ? "acad.cmp.equal" : "acad.cmp.notEqual", { d: c.measured.chenh_lech_do_kho, m: c.measured.nguong })}</p>
          </section>
          <div className="grid gap-4 md:grid-cols-2">{tables.map(([name, k, label]) => (
            <section key={k} className="card overflow-x-auto"><table className="tbl"><thead><tr><th>{t(name)}</th><th>A</th><th>B</th></tr></thead><tbody>{[...new Set([...Object.keys(c.a[k]), ...Object.keys(c.b[k])])].sort().map((x) => <tr key={x} className={(c.a[k][x] ?? 0) !== (c.b[k][x] ?? 0) ? "bg-amber-50" : ""}><td>{label(x)}</td><td>{c.a[k][x] ?? 0}</td><td>{c.b[k][x] ?? 0}</td></tr>)}</tbody></table></section>
          ))}</div>
          {c.shared.length > 0 && <details className="card text-sm"><summary className="cursor-pointer">{t("acad.cmp.sharedList")}</summary><p className="mt-2 break-words text-xs">{c.shared.join(", ")}</p></details>}
        </>
      )}
    </div>
  );
}
