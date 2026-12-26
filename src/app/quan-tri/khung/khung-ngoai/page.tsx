import Link from "next/link";
import { hasAnyRole, requireRole, STAFF_ROLES } from "@/lib/auth";
import { pickLang, type MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { readRpc } from "@/lib/admin-rpc";
import { loadFramework } from "@/lib/framework";
import { ActionForm } from "../../action-form";
import { Area, Choice, Field, Hidden } from "../../fields";
import { Modal } from "../../modal";
import { PAGE_SIZE, Pager, pageNumber } from "../../pager";
import { reviewMapping, saveExternal, saveMapping, saveRequirement, verifyExternal, verifyRequirement } from "../actions";
import { FW_EDIT } from "../shared";
import { ImportForm } from "./import-form";

type Ext = {
  id: string; framework_code: string; framework_name: string; framework_type: string | null; version: string | null; jurisdiction: string | null; provenance_class: string | null; publication_status: string | null; verification_status: string;
  issuing_authority: string | null; source_reference: string | null; publication_date: string | null; effective_date: string | null; notes: string | null; mine: boolean; verifier: string | null; requirements: number; verified_requirements: number; mapped: number;
};
type Req = { requirement_id: string; strand_code: string; topic_code: string; level_label: string; requirement_code: string; requirement_text: string; source_locator: string; verification_status: string; mapping_id: string | null; vthrive_object_code: string | null; vthrive_level_code: string | null; relationship_type: string | null; confidence: string | null; rationale: string | null; mapping_status: string | null };
const RELATIONS = ["EQUIVALENT", "CONTAINS", "PARTIAL", "NOT_CORRESPONDING"];
const TYPES = ["NATIONAL_FRAMEWORK", "INTERNATIONAL_REFERENCE", "SECTOR_FRAMEWORK", "ORGANIZATIONAL_FRAMEWORK", "POLICY_REFERENCE"];
const PROVENANCE = ["MOET_OFFICIAL_FRAMEWORK", "MOET_POLICY", "VIETNAM_LEGAL_AUTHORITY", "INTERNATIONAL_REFERENCE", "USAII_REFERENCE"];

export default async function ExternalFrameworks({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireRole(STAFF_ROLES);
  const [sp, { t, locale }, fw, list] = await Promise.all([searchParams, getT(), loadFramework(), readRpc<Ext[]>("app_ext_frameworks")]);
  if (list.error !== undefined) return <p className="card text-red-700">{list.error}</p>;
  const current = list.data.find((x) => x.framework_code === sp.k);
  const reqs = current ? await readRpc<Req[]>("aivac_crosswalk_mappings_list", { p_framework_code: current.framework_code }) : null;
  const canEdit = hasAnyRole(user, FW_EDIT), owner = hasAnyRole(user, ["FRAMEWORK_OWNER"]), mapper = hasAnyRole(user, ["FRAMEWORK_OWNER", "BLUEPRINT_OWNER"]), judge = hasAnyRole(user, ["FRAMEWORK_OWNER", "PSYCHOMETRIC_LEAD", "EXAM_BOARD"]);
  const q = (sp.q ?? "").toLowerCase();
  const rows = (reqs?.data ?? []).filter((r) => (!q || `${r.requirement_code} ${r.requirement_text}`.toLowerCase().includes(q)) && (sp.m !== "0" || !r.mapping_id));
  const page = pageNumber(sp.p, rows.length);
  const label = (g: string, v: string) => t(`acad.ext.${g}.${v}` as MessageKey);

  const frameworkForm = (x?: Ext) => (
    <ActionForm action={saveExternal} submit={t("desk.save")}>
      {x ? <Hidden id={x.id} /> : <>
        <Field label={t("acad.code")} name="code" required pattern="[A-Z][A-Z0-9_]{2,59}" hint={t("acad.codeHint")} />
        <Choice label={t("acad.ext.type")} name="type" options={TYPES.map((v) => ({ value: v, label: label("types", v) }))} />
        <Choice label={t("acad.ext.provenance")} name="provenance" options={PROVENANCE.map((v) => ({ value: v, label: label("prov", v) }))} />
        <Field label={t("acad.ext.jurisdiction")} name="jurisdiction" value="VN" />
      </>}
      <Field label={t("acad.ext.name")} name="name" value={x?.framework_name} required />
      <Field label={t("acad.ext.version")} name="version" value={x?.version} required />
      <Field label={t("acad.ext.authority")} name="authority" value={x?.issuing_authority} />
      <Area label={t("acad.ext.source")} name="source" value={x?.source_reference} hint={t("acad.ext.sourceHint")} rows={2} />
      <div className="grid grid-cols-2 gap-3"><Field label={t("acad.ext.published")} name="published" type="date" value={x?.publication_date} /><Field label={t("acad.ext.effective")} name="effective" type="date" value={x?.effective_date} /></div>
      <Choice label={t("acad.status")} name="publication_status" value={x?.publication_status} options={["DRAFT_REFERENCE", "PROVISIONAL", "OFFICIAL", "SUPERSEDED", "RETIRED"].map((v) => ({ value: v, label: label("pub", v) }))} />
      <Area label={t("acad.note")} name="notes" value={x?.notes} rows={2} />
      {x && <p className="text-xs text-amber-800">{t("acad.ext.resetNote")}</p>}
    </ActionForm>
  );
  const requirementForm = (r?: Req) => (
    <ActionForm action={saveRequirement} submit={t("desk.save")}>
      <Hidden id={r?.requirement_id} framework_code={current!.framework_code} />
      <div className="grid grid-cols-2 gap-3">
        <Field label={t("acad.ext.strand")} name="strand_code" value={r?.strand_code} required /><Field label={t("acad.ext.topic")} name="topic_code" value={r?.topic_code} required />
        <Field label={t("acad.level")} name="level_label" value={r?.level_label} required /><Field label={t("acad.code")} name="requirement_code" value={r?.requirement_code} required />
      </div>
      <Area label={t("acad.ext.text")} name="requirement_text" value={r?.requirement_text} required />
      <Field label={t("acad.ext.locator")} name="source_locator" value={r?.source_locator} required hint={t("acad.ext.locatorHint")} />
    </ActionForm>
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-3xl"><h1 className="text-2xl font-bold">{t("acad.ext.title")}</h1><p className="mt-1 text-sm text-slate-600">{t("acad.ext.lead")}</p></div>
        {canEdit && <Modal label={t("acad.add")} title={t("acad.ext.title")}>{frameworkForm()}</Modal>}
      </div>
      <div className="card overflow-x-auto">
        <table className="tbl">
          <thead><tr><th>{t("acad.ext.name")}</th><th>{t("acad.ext.version")}</th><th>{t("acad.ext.check")}</th><th>{t("acad.ext.reqs")}</th><th /></tr></thead>
          <tbody>
            {list.data.map((x) => (
              <tr key={x.id} className={x === current ? "bg-[var(--sky)]" : ""}>
                <td><Link className="font-medium text-[var(--brand)]" href={`?k=${x.framework_code}`}>{x.framework_name}</Link><div className="text-xs text-slate-500">{x.issuing_authority ?? "—"} · {x.publication_status && label("pub", x.publication_status)}</div>{x.source_reference && <div className="max-w-md break-words text-xs text-slate-500">{x.source_reference}</div>}</td>
                <td className="text-xs">{x.version}</td>
                <td><span className={`badge ${x.verification_status === "VERIFIED" ? "!bg-emerald-100 !text-emerald-800" : "!bg-amber-100 !text-amber-900"}`}>{label("ver", x.verification_status)}</span>{x.verifier && <div className="text-xs text-slate-500">{x.verifier}</div>}</td>
                <td className="text-xs tabular-nums">{t("acad.ext.counts", { n: x.requirements, v: x.verified_requirements, m: x.mapped })}</td>
                <td className="space-y-1">
                  {canEdit && <div><Modal label={t("acad.edit")} title={x.framework_name}>{frameworkForm(x)}</Modal></div>}
                  {judge && x.verification_status !== "VERIFIED" && (
                    <Modal label={t("acad.ext.verify")} title={x.framework_name}>
                      <p className="text-xs text-slate-600">{t("acad.ext.verifyHint")}</p>
                      <ActionForm action={verifyExternal} submit={t("acad.ext.verify")}><Hidden id={x.id} /><Area label={t("acad.ext.checkedHow")} name="note" required /></ActionForm>
                    </Modal>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {reqs?.error && <p className="card text-red-700">{reqs.error}</p>}
      {current && reqs?.data && (
        <section className="space-y-4">
          <div className="card space-y-3">
            <h2 className="font-semibold">{t("acad.ext.reqTitle", { name: current.framework_name })}</h2>
            <form className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]">
              <input type="hidden" name="k" value={current.framework_code} />
              <Field label={t("desk.search")} name="q" value={sp.q} /><Choice label={t("acad.ext.mapping")} name="m" value={sp.m} empty={t("desk.all")} options={[{ value: "0", label: t("acad.ext.unmapped") }]} />
              <button className="btn justify-center">{t("desk.search")}</button>
            </form>
            {owner && <div className="flex flex-wrap gap-4"><Modal label={t("acad.ext.addReq")} title={t("acad.ext.addReq")}>{requirementForm()}</Modal><Modal label={t("acad.ext.import")} title={t("acad.ext.import")}><ImportForm code={current.framework_code} /></Modal></div>}
            <p className="text-xs text-slate-500">{t("acad.count", { n: rows.length })}</p>
          </div>
          {rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((r) => (
            <article key={`${r.requirement_id}-${r.mapping_id}`} className="card space-y-2 text-sm">
              <p>{r.requirement_text}</p>
              <p className="text-xs text-slate-500">{r.requirement_code} · {r.strand_code} › {r.topic_code} · {r.level_label} · {r.source_locator} <span className="badge">{label("ver", r.verification_status)}</span></p>
              {r.mapping_id && <p className="rounded bg-slate-50 p-2"><b>{r.vthrive_object_code} {r.vthrive_level_code}</b> · {label("rel", r.relationship_type!)} · {label("conf", r.confidence!)} <span className="badge">{label("map", r.mapping_status!)}</span><br /><span className="text-xs text-slate-600">{r.rationale}</span></p>}
              <div className="flex flex-wrap gap-4">
                {owner && <Modal label={t("acad.edit")} title={r.requirement_code}>{requirementForm(r)}</Modal>}
                {owner && r.verification_status !== "VERIFIED" && <Modal label={t("acad.ext.verify")} title={r.requirement_code}><p className="text-xs text-slate-600">{t("acad.ext.verifyHint")}</p><ActionForm action={verifyRequirement} submit={t("acad.ext.verify")}><Hidden id={r.requirement_id} /><Area label={t("acad.ext.checkedHow")} name="note" required /></ActionForm></Modal>}
                {mapper && r.mapping_status !== "APPROVED" && (
                  <Modal label={r.mapping_id ? t("acad.ext.editMap") : t("acad.ext.addMap")} title={r.requirement_code}>
                    <ActionForm action={saveMapping} submit={t("desk.save")}>
                      <Hidden id={r.mapping_id} framework_code={current.framework_code} external_object_code={r.requirement_code} />
                      <Choice label={t("acad.competency")} name="vthrive_object_code" value={r.vthrive_object_code} options={fw.competencies.map((c) => ({ value: c.code, label: `${c.code} ${pickLang(c.name, locale)}` }))} />
                      <Choice label={t("acad.level")} name="vthrive_level_code" value={r.vthrive_level_code ?? "L1"} options={["L1", "L2", "L3", "L4", "L5"]} />
                      <Choice label={t("acad.ext.relation")} name="relationship_type" value={r.relationship_type} options={RELATIONS.map((v) => ({ value: v, label: label("rel", v) }))} />
                      <Choice label={t("acad.ext.confidence")} name="confidence" value={r.confidence} options={["HIGH", "MEDIUM", "LOW"].map((v) => ({ value: v, label: label("conf", v) }))} />
                      <Area label={t("desk.reason")} name="rationale" value={r.rationale} required />
                    </ActionForm>
                  </Modal>
                )}
                {judge && r.mapping_id && r.mapping_status !== "APPROVED" && (
                  <Modal label={t("acad.ext.reviewMap")} title={r.requirement_code}>
                    <ActionForm action={reviewMapping} submit={t("desk.save")}>
                      <Hidden id={r.mapping_id} />
                      <Choice label={t("acad.out.move")} name="to" options={["REVIEWED", "APPROVED", "REJECTED"].map((v) => ({ value: v, label: t(`acad.to.${v}` as MessageKey) }))} />
                      <Area label={t("acad.note")} name="note" />
                    </ActionForm>
                  </Modal>
                )}
              </div>
            </article>
          ))}
          <Pager page={page} total={rows.length} query={sp} />
        </section>
      )}
    </div>
  );
}
