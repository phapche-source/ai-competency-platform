import { getT } from "@/i18n/server";
import { hasAnyRole, requireRole } from "@/lib/auth";
import { rpcError } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";
import { ActionForm } from "../../action-form";
import { Modal } from "../../modal";
import { Badge, PageHead, Table } from "../../ui";
import { newListAction, saveCenterAction, saveRefAction } from "../actions";
import { CENTER_EDITORS, REF_ROLES, SYSTEM_ROLES, type Center, type RefList } from "../shared";

export default async function Page() {
  const me = await requireRole(REF_ROLES);
  const [{ t, locale }, supabase] = await Promise.all([getT(), createUserClient()]);
  const { data, error } = await supabase.rpc("app_ref_overview");
  if (error) return <p className="card text-red-700">{rpcError(t, error)}</p>;
  const d = data as { lists: RefList[]; centers: Center[] };
  const centerForm = (c?: Center) => (
    <ActionForm action={saveCenterAction} submit={t("sx.save")}>
      {c ? <input type="hidden" name="id" value={c.id} /> : <label className="block">{t("sy.rfCode")}<input name="code" required maxLength={20} className="input mt-1" /></label>}
      <label className="block">{t("sy.ceName")}<input name="name" required defaultValue={c?.name} className="input mt-1" /></label>
      <label className="block">{t("sy.ceCity")}<input name="city" required defaultValue={c?.city} className="input mt-1" /></label>
      <label className="block">{t("sy.ceAddress")}<input name="address" required defaultValue={c?.address} className="input mt-1" /></label>
      <label className="block">Email<input name="email" type="email" required defaultValue={c?.email ?? ""} className="input mt-1" /></label>
      <label className="block">{t("sy.cePhone")}<input name="phone" required defaultValue={c?.phone ?? ""} className="input mt-1" /></label>
      <label className="block">{t("sy.ceManager")}<input name="manager" defaultValue={c?.manager ?? ""} className="input mt-1" /></label>
      <label className="flex items-center gap-2"><input type="checkbox" name="active" defaultChecked={c?.active ?? false} />{t("sy.ceActive")}</label>
    </ActionForm>
  );
  const itemForm = (list: string, i?: RefList["items"][number]) => (
    <ActionForm action={saveRefAction} submit={t("sx.save")}>
      <input type="hidden" name="list" value={list} />
      <label className="block">{t("sy.rfCode")}<input name="code" required readOnly={Boolean(i)} defaultValue={i?.code} maxLength={40} className="input mt-1" /></label>
      <label className="block">{t("sy.rfVi")}<input name="vi" required defaultValue={i?.vi} className="input mt-1" /></label>
      <label className="block">{t("sy.rfEn")}<input name="en" defaultValue={i?.en ?? ""} className="input mt-1" /></label>
      <label className="block">{t("sy.rfSort")}<input name="sort" type="number" defaultValue={i?.sort ?? 100} className="input mt-1" /></label>
      <label className="flex items-center gap-2"><input type="checkbox" name="active" defaultChecked={i?.active ?? true} />{t("sy.rfUse")}</label>
    </ActionForm>
  );
  return (
    <div className="space-y-6">
      <PageHead title={t("sy.rfTitle")} lead={t("sy.rfLead")} />
      <div className="flex items-center justify-between"><h2 className="text-lg font-semibold">{t("sy.ceTitle")}</h2>{hasAnyRole(me, CENTER_EDITORS) && <Modal label={t("sy.rfAdd")} title={t("sy.ceTitle")}>{centerForm()}</Modal>}</div>
      <Table empty={!d.centers.length && t("sx.none")} head={[t("sy.rfCode"), t("sy.ceName"), t("sy.ceUpcoming"), t("sx.status"), ""]}>
        {d.centers.map((c) => <tr key={c.id}><td className="font-mono text-xs">{c.code}</td><td><b>{c.name}</b><div className="text-xs text-slate-500">{c.address}</div></td><td>{c.upcoming}</td><td><Badge tone={c.active ? "green" : "grey"}>{t(c.active ? "ig.on" : "ig.off")}</Badge></td><td>{hasAnyRole(me, CENTER_EDITORS) && <Modal label={t("sx.edit")} title={c.name}>{centerForm(c)}</Modal>}</td></tr>)}
      </Table>
      {d.lists.map((l) => (
        <section key={l.code} className="space-y-3">
          <div className="flex items-center justify-between"><h2 className="text-lg font-semibold">{locale === "vi" ? l.vi : l.en} <span className="font-mono text-xs font-normal text-slate-500">{l.code}</span></h2><Modal label={t("sy.rfAdd")} title={l.vi}>{itemForm(l.code)}</Modal></div>
          <Table empty={!l.items.length && t("sx.none")} head={[t("sy.rfCode"), t("sy.rfVi"), t("sy.rfEn"), t("sy.rfSort"), t("sx.status"), ""]}>
            {l.items.map((i) => <tr key={i.code}><td className="font-mono text-xs">{i.code}</td><td>{i.vi}</td><td>{i.en}</td><td>{i.sort}</td><td><Badge tone={i.active ? "green" : "grey"}>{t(i.active ? "ig.on" : "ig.off")}</Badge></td><td><Modal label={t("sx.edit")} title={i.vi}>{itemForm(l.code, i)}</Modal></td></tr>)}
          </Table>
        </section>
      ))}
      {hasAnyRole(me, SYSTEM_ROLES) && <details className="card text-sm"><summary className="cursor-pointer font-semibold">{t("sy.rfNewList")}</summary><ActionForm action={newListAction} submit={t("sx.save")} className="mt-3 max-w-xl space-y-3"><label className="block">{t("sy.rfCode")}<input name="code" required maxLength={40} className="input mt-1" /></label><label className="block">{t("sy.rfVi")}<input name="vi" required className="input mt-1" /></label><label className="block">{t("sy.rfEn")}<input name="en" className="input mt-1" /></label></ActionForm></details>}
    </div>
  );
}
