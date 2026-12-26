import { hasAnyRole, requireRole, STAFF_ROLES } from "@/lib/auth";
import type { MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { readRpc } from "@/lib/admin-rpc";
import { ActionForm } from "../../action-form";
import { Area, Choice, Field, Hidden } from "../../fields";
import { Modal } from "../../modal";
import { saveCatalog } from "../actions";
import { FS, FW_EDIT } from "../shared";

type Row = Record<string, string | number | boolean | null | string[]>;
type Catalog = Record<"stages" | "roles" | "sectors" | "families" | "subtypes" | "components", Row[]>;
const PARTS: { key: keyof Catalog; kind: string; code: string; add: boolean }[] = [
  { key: "stages", kind: "stage", code: "stage_code", add: true }, { key: "roles", kind: "role", code: "role_code", add: true }, { key: "sectors", kind: "sector", code: "sector_code", add: true },
  { key: "families", kind: "family", code: "family_code", add: false }, { key: "subtypes", kind: "subtype", code: "subtype_code", add: true }, { key: "components", kind: "component", code: "component_code", add: false },
];
const LV = ["L1", "L2", "L3", "L4", "L5"];

export default async function CatalogPage() {
  const user = await requireRole(STAFF_ROLES);
  const [{ t }, { data, error }] = await Promise.all([getT(), readRpc<Catalog>("app_fw_catalog")]);
  if (error !== undefined) return <p className="card text-red-700">{error}</p>;
  const canEdit = hasAnyRole(user, FW_EDIT);
  const s = (r: Row | undefined, k: string) => (r?.[k] === null || r?.[k] === undefined ? "" : String(r[k]));
  const form = (p: (typeof PARTS)[number], r?: Row) => {
    const active = p.kind === "subtype" || p.kind === "family" || p.kind === "component" ? s(r, "status") || "active" : "ACTIVE";
    const off = active === active.toUpperCase() ? "RETIRED" : "retired";
    return (
      <ActionForm action={saveCatalog} submit={t("desk.save")}>
        <Hidden kind={p.kind} />
        {r ? <><Hidden code={s(r, p.code)} /><p className="font-mono text-xs">{s(r, p.code)}</p></> : <Field label={t("acad.code")} name="code" required pattern="[A-Za-z][A-Za-z0-9_]{1,39}" hint={t("acad.codeHint")} />}
        <Field label={t("acad.nameVi")} name="name_vi" value={s(r, "name_vi")} required />
        <Field label={t("acad.nameEn")} name="name" value={s(r, "name")} required />
        {p.kind === "stage" && <>
          <Field label={t("acad.cat.grades")} name="grade_range" value={s(r, "grade_range")} />
          <div className="grid grid-cols-2 gap-3"><Choice label={t("acad.cat.min")} name="min_level" value={s(r, "min_level") || "L1"} options={LV} /><Choice label={t("acad.cat.max")} name="max_level" value={s(r, "max_level") || "L3"} options={LV} /></div>
          <Area label={t("acad.cat.progress")} name="progression_note" value={s(r, "progression_note")} />
        </>}
        {p.kind === "role" && <Choice label={t("adm.population")} name="population_code" value={s(r, "population_code")} empty={t("desk.all")} options={FS} />}
        {(p.kind === "family" || p.kind === "component") && <Area label={t("acad.cat.purpose")} name="purpose" value={s(r, "purpose")} />}
        {p.kind === "family" && <Area label={t("acad.cat.evidence")} name="evidence_requirements" value={s(r, "evidence_requirements")} />}
        {p.kind === "component" && <>
          <Choice label={t("acad.cat.family")} name="primary_evidence_family" value={s(r, "primary_evidence_family")} options={data.families.map((x) => ({ value: s(x, "family_code"), label: s(x, "name_vi") }))} />
          <div className="grid grid-cols-2 gap-3"><Field label={t("acad.cat.levels")} name="level_applicability" value={s(r, "level_applicability")} /><Field label={t("acad.cat.pops")} name="population_applicability" value={s(r, "population_applicability")} /></div>
          <Choice label={t("acad.cat.mandatory")} name="is_mandatory" value={s(r, "is_mandatory")} options={[{ value: "true", label: t("acad.yes") }, { value: "false", label: t("acad.no") }]} />
        </>}
        <Choice label={t("acad.status")} name="status" value={s(r, "status") || active} options={[{ value: r && s(r, "status").toUpperCase() !== "RETIRED" ? s(r, "status") : active, label: t("acad.using") }, { value: off, label: t("acad.stopped") }]} />
      </ActionForm>
    );
  };
  return (
    <div className="space-y-5">
      <div className="max-w-3xl"><h1 className="text-2xl font-bold">{t("acad.cat.title")}</h1><p className="mt-1 text-sm text-slate-600">{t("acad.cat.lead")}</p></div>
      {PARTS.map((p) => (
        <section key={p.key} className="card space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <h2 className="font-semibold">{t(`acad.cat.${p.key}` as MessageKey)} ({data[p.key].length})</h2>
            {canEdit && p.add && <Modal label={t("acad.add")} title={t(`acad.cat.${p.key}` as MessageKey)}>{form(p)}</Modal>}
          </div>
          <div className="overflow-x-auto">
            <table className="tbl">
              <tbody>
                {data[p.key].map((r) => (
                  <tr key={s(r, p.code)} className={s(r, "status").toUpperCase() === "RETIRED" ? "opacity-50" : ""}>
                    <td className="font-mono text-xs">{s(r, p.code)}</td>
                    <td><b>{s(r, "name_vi")}</b><div className="text-xs text-slate-500">{s(r, "name")}</div></td>
                    <td className="max-w-md text-xs text-slate-600">
                      {p.kind === "stage" && `${s(r, "grade_range")} · ${s(r, "min_level")}–${s(r, "max_level")} · ${s(r, "progression_note")}`}
                      {p.kind === "role" && (s(r, "population_code") || t("desk.all"))}
                      {p.kind === "family" && <>{s(r, "purpose")}<div>{s(r, "evidence_requirements")}</div><div>{t("acad.cat.used", { n: s(r, "used") })}</div></>}
                      {p.kind === "subtype" && (r.families as string[]).join(", ")}
                      {p.kind === "component" && <>{s(r, "purpose")}<div>{s(r, "primary_evidence_family")} · {s(r, "level_applicability")} · {s(r, "population_applicability")}{r.is_mandatory ? ` · ${t("acad.cl.mandatory")}` : ""}</div></>}
                    </td>
                    {canEdit && <td><Modal label={t("acad.edit")} title={s(r, "name_vi")}>{form(p, r)}</Modal></td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}
    </div>
  );
}
