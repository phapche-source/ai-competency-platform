import type { MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { requireRole } from "@/lib/auth";
import { rpcError } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";
import { ActionForm } from "../../action-form";
import { Modal } from "../../modal";
import { Badge, PageHead, Table } from "../../ui";
import { saveClassAction } from "../actions";
import { DATA_VIEW } from "../shared";

type Row = { code: string; name: string; examples: string | null; level: string; stored_in: string | null; who_can_see: string | null; retention_code: string | null; days: number | null; approved: boolean | null };
const LEVELS = ["PUBLIC", "INTERNAL", "CONFIDENTIAL", "SENSITIVE"];
const TONE = { PUBLIC: "green", INTERNAL: "grey", CONFIDENTIAL: "amber", SENSITIVE: "red" } as const;

export default async function Page() {
  await requireRole(DATA_VIEW);
  const [{ t }, supabase] = await Promise.all([getT(), createUserClient()]);
  const { data, error } = await supabase.rpc("app_data_classes");
  if (error) return <p className="card text-red-700">{rpcError(t, error)}</p>;
  const rows = data as Row[];
  const form = (r?: Row) => (
    <ActionForm action={saveClassAction} submit={t("sx.save")}>
      {r ? <input type="hidden" name="code" value={r.code} /> : <label className="block">{t("sx.dcCode")}<input name="code" required pattern="[A-Za-z0-9_]{2,30}" className="input mt-1" /></label>}
      <label className="block">{t("sx.dcName")}<input name="name" required defaultValue={r?.name} className="input mt-1" /></label>
      <label className="block">{t("sx.dcLevel")}<select name="level" defaultValue={r?.level ?? "CONFIDENTIAL"} className="input mt-1">{LEVELS.map((l) => <option key={l} value={l}>{t(`sx.dcLv.${l}` as MessageKey)}</option>)}</select></label>
      <label className="block">{t("sx.dcExamples")}<input name="examples" defaultValue={r?.examples ?? ""} className="input mt-1" /></label>
      <label className="block">{t("sx.dcStored")}<input name="stored_in" defaultValue={r?.stored_in ?? ""} className="input mt-1" /></label>
      <label className="block">{t("sx.dcWho")}<input name="who_can_see" defaultValue={r?.who_can_see ?? ""} className="input mt-1" /></label>
      <label className="block">{t("sx.dcPolicy")}<input name="retention_code" defaultValue={r?.retention_code ?? ""} className="input mt-1" /></label>
    </ActionForm>
  );
  return (
    <div className="space-y-5">
      <PageHead title={t("sx.dcTitle")} lead={t("sx.dcLead")}><Modal label={t("sx.add")} title={t("sx.add")}>{form()}</Modal></PageHead>
      <Table empty={!rows.length && t("sx.none")} head={[t("sx.dcName"), t("sx.dcLevel"), t("sx.dcStored"), t("sx.dcWho"), t("sx.rtKeep"), ""]}>
        {rows.map((r) => (
          <tr key={r.code}><td><b>{r.name}</b><div className="text-xs text-slate-500">{r.examples}</div></td><td><Badge tone={TONE[r.level as keyof typeof TONE]}>{t(`sx.dcLv.${r.level}` as MessageKey)}</Badge></td>
            <td className="text-xs">{r.stored_in}</td><td className="text-xs">{r.who_can_see}</td>
            <td className="text-xs">{r.days ? <>{t("sx.days", { n: r.days })}{!r.approved && <div><Badge tone="amber">{t("sx.rtDraft")}</Badge></div>}</> : "–"}</td><td><Modal label={t("sx.edit")} title={r.name}>{form(r)}</Modal></td></tr>
        ))}
      </Table>
    </div>
  );
}
