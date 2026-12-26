import { hasAnyRole, requireRole, STAFF_ROLES } from "@/lib/auth";
import type { MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { readRpc } from "@/lib/admin-rpc";
import { ActionForm } from "../../action-form";
import { Area, Choice, Field, Hidden } from "../../fields";
import { Modal } from "../../modal";
import { PAGE_SIZE, Pager, pageNumber } from "../../pager";
import { saveEvidence, stepClaim } from "../actions";
import { FS } from "../shared";

type Claim = {
  claim_id: string; claim_code: string; claim_type: string; claim_statement: string; status: string; competency_code: string; target_level: number; mine: boolean; outcomes: string[];
  evidence: { evidence_family_code: string; requirement_statement: string | null; minimum_count: number | null; minimum_quality: string | null; is_mandatory: boolean; verification_required: boolean; defence_requirement: string | null }[];
};
const FAMILIES = ["KNOW", "APPLY", "VERIFY", "DEFEND", "JUDGE", "CREATE", "PORTFOLIO", "EVIDENCE"];
const NEXT: Record<string, string[]> = { DRAFT: ["SME_REVIEW"], SME_REVIEW: ["APPROVAL", "DRAFT"], APPROVAL: ["APPROVED", "SME_REVIEW"] };

export default async function Claims({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireRole(STAFF_ROLES);
  const [sp, { t }] = await Promise.all([searchParams, getT()]);
  const { data, error } = await readRpc<{ total: number; rows: Claim[] }>("app_claims", { p_f: FS.includes(sp.f ?? "") ? sp.f : null, p_offset: (Math.max(1, Number(sp.p) || 1) - 1) * PAGE_SIZE });
  if (error !== undefined) return <p className="card text-red-700">{error}</p>;
  const canEdit = hasAnyRole(user, ["ITEM_AUTHOR", "FRAMEWORK_OWNER"]), canStep = hasAnyRole(user, ["ITEM_AUTHOR", "FRAMEWORK_OWNER", "SME_REVIEWER", "EXAM_BOARD", "PSYCHOMETRIC_LEAD"]);
  const fam = (c: string) => t(`acad.fam.${c}` as MessageKey);
  return (
    <div className="space-y-5">
      <div className="max-w-3xl"><h1 className="text-2xl font-bold">{t("acad.cl.title")}</h1><p className="mt-1 text-sm text-slate-600">{t("acad.cl.lead")}</p></div>
      <form className="card flex items-end gap-3"><Choice label={t("adm.population")} name="f" value={sp.f} empty={t("desk.all")} options={FS} /><button className="btn">{t("acad.view")}</button></form>
      {!data.rows.length && <p className="card text-sm text-slate-600">{t("acad.cl.empty")}</p>}
      {data.rows.map((c) => (
        <article key={c.claim_id} className="card space-y-2 text-sm">
          <p className="font-medium">{c.claim_statement}</p>
          <p className="text-xs text-slate-500">{c.claim_code} · {t(`acad.claimType.${c.claim_type}` as MessageKey)} · {c.competency_code} · L{c.target_level} · {c.outcomes.join(", ")} <span className="badge">{t(`acad.st.${c.status}` as MessageKey)}</span></p>
          {c.evidence.length > 0 && (
            <ul className="list-disc space-y-1 pl-5">
              {c.evidence.map((e) => <li key={e.evidence_family_code}><b>{fam(e.evidence_family_code)}</b>: {e.requirement_statement} <span className="text-xs text-slate-500">{t("acad.cl.min", { n: e.minimum_count ?? 1 })}{e.is_mandatory && ` · ${t("acad.cl.mandatory")}`}{e.verification_required && ` · ${t("acad.cl.verify")}`}</span></li>)}
            </ul>
          )}
          <div className="flex flex-wrap gap-4">
            {canEdit && c.status !== "APPROVED" && (
              <Modal label={t("acad.cl.addEvidence")} title={t("acad.cl.addEvidence")}>
                <ActionForm action={saveEvidence} submit={t("desk.save")}>
                  <Hidden claim_id={c.claim_id} />
                  <Choice label={t("acad.cl.family")} name="family" options={FAMILIES.map((x) => ({ value: x, label: fam(x) }))} />
                  <Area label={t("acad.cl.requirement")} name="requirement_statement" required />
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={t("acad.cl.count")} name="minimum_count" type="number" min={1} max={50} value={1} />
                    <Field label={t("acad.cl.quality")} name="minimum_quality" />
                  </div>
                  <Choice label={t("acad.cl.defence")} name="defence_requirement" options={["NONE", "SELECTIVE", "MANDATORY"].map((x) => ({ value: x, label: t(`acad.cl.def.${x}` as MessageKey) }))} />
                  <label className="flex gap-2"><input type="checkbox" name="is_mandatory" defaultChecked /> {t("acad.cl.mandatory")}</label>
                  <label className="flex gap-2"><input type="checkbox" name="verification_required" /> {t("acad.cl.verify")}</label>
                </ActionForm>
              </Modal>
            )}
            {canStep && NEXT[c.status] && (
              <Modal label={t("acad.move")} title={`${t("acad.move")} · ${c.claim_code}`}>
                <ActionForm action={stepClaim} submit={t("desk.save")}>
                  <Hidden id={c.claim_id} />
                  <Choice label={t("acad.out.move")} name="to" options={NEXT[c.status].map((s) => ({ value: s, label: t(`acad.to.${s}` as MessageKey) }))} />
                  <Area label={t("acad.note")} name="note" />
                </ActionForm>
              </Modal>
            )}
          </div>
        </article>
      ))}
      <Pager page={pageNumber(sp.p, data.total)} total={data.total} query={sp} />
    </div>
  );
}
