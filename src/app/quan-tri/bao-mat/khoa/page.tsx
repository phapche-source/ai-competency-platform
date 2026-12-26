import { getT } from "@/i18n/server";
import { hasAnyRole, requireRole } from "@/lib/auth";
import { rpcError } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";
import { dayVn, whenVn } from "@/lib/when";
import { ActionForm } from "../../action-form";
import { Modal } from "../../modal";
import { Badge, PageHead, Table } from "../../ui";
import { rotatedSecretAction, saveSecretAction } from "../actions";
import { SECURITY_ADMIN } from "../shared";

type Row = { id: string; name: string; location: string; purpose: string | null; rotate_days: number; how_to: string | null; last: string | null; due: string | null; late: boolean; in_use: boolean; history: { at: string; by: string | null; reason: string }[] };

/** When each secret was last changed and when it is due. The values themselves are never kept here. */
export default async function Page() {
  const me = await requireRole([...SECURITY_ADMIN, "SECURITY_REVIEWER"]);
  const [{ t, locale }, supabase] = await Promise.all([getT(), createUserClient()]);
  const { data, error } = await supabase.rpc("app_secrets");
  if (error) return <p className="card text-red-700">{rpcError(t, error)}</p>;
  const rows = data as Row[];
  const edit = hasAnyRole(me, SECURITY_ADMIN);
  const form = (r?: Row) => (
    <ActionForm action={saveSecretAction} submit={t("sx.save")}>
      <p className="rounded-lg bg-amber-50 px-3 py-2 text-amber-900">{t("sx.scNoValue")}</p>
      {r && <input type="hidden" name="id" value={r.id} />}
      <label className="block">{t("sx.scName")}<input name="name" required defaultValue={r?.name} className="input mt-1" /></label>
      <label className="block">{t("sx.scWhere")}<input name="location" required defaultValue={r?.location} className="input mt-1" /></label>
      <label className="block">{t("sx.scFor")}<input name="purpose" defaultValue={r?.purpose ?? ""} className="input mt-1" /></label>
      <label className="block">{t("sx.scDays")}<input name="days" type="number" min={7} max={730} required defaultValue={r?.rotate_days ?? 180} className="input mt-1" /></label>
      <label className="block">{t("sx.scHow")}<textarea name="how" rows={3} defaultValue={r?.how_to ?? ""} className="input mt-1" /></label>
      <label className="flex items-center gap-2"><input type="checkbox" name="in_use" defaultChecked={r?.in_use ?? true} />{t("sx.scInUse")}</label>
    </ActionForm>
  );
  return (
    <div className="space-y-5">
      <PageHead title={t("sx.scTitle")} lead={t("sx.scLead")}>{edit && <Modal label={t("sx.add")} title={t("sx.add")}>{form()}</Modal>}</PageHead>
      <Table empty={!rows.length && t("sx.none")} head={[t("sx.scName"), t("sx.scWhere"), t("sx.scLast"), t("sx.scNext"), ""]}>
        {rows.map((r) => (
          <tr key={r.id} className={r.in_use ? "" : "opacity-60"}><td><b>{r.name}</b><div className="text-xs text-slate-500">{r.purpose}</div></td><td className="text-xs">{r.location}</td><td className="text-xs">{r.last ? dayVn(r.last, locale) : t("sx.scNever")}</td>
            <td className="text-xs">{r.in_use ? <>{dayVn(r.due, locale)} {r.late && <Badge tone="red">{t("sx.scDue")}</Badge>}</> : t("sx.scNotUsed")}</td>
            <td className="space-y-1 whitespace-nowrap">{edit && <><div><Modal label={t("sx.scDone")} title={`${t("sx.scDone")}: ${r.name}`}><ActionForm action={rotatedSecretAction} submit={t("sx.scDone")}>{r.how_to && <p className="rounded-lg bg-slate-50 px-3 py-2">{r.how_to}</p>}<p>{t("sx.scDoneNote")}</p><input type="hidden" name="id" value={r.id} /><label className="block">{t("sx.reason")}<input name="reason" required minLength={5} className="input mt-1" /></label></ActionForm></Modal></div><div><Modal label={t("sx.edit")} title={r.name}>{form(r)}</Modal></div></>}
              {r.history.length > 0 && <div><Modal label={t("sx.scHistory")} title={r.name}>{r.history.map((h) => <p key={h.at}>{whenVn(h.at, locale)} · {h.by} · {h.reason}</p>)}</Modal></div>}</td></tr>
        ))}
      </Table>
    </div>
  );
}
