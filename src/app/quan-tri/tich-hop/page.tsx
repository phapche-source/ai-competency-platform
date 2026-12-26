import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/config";
import { hasAnyRole, requireRole } from "@/lib/auth";
import { rpcError } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";
import { dayVn, whenVn } from "@/lib/when";
import { ActionForm } from "../action-form";
import { Modal } from "../modal";
import { Badge, PageHead, Table } from "../ui";
import { newKeyAction, revokeKeyAction } from "./actions";
import { API_ADMIN, API_VIEW, SCOPES, type ApiCall, type ApiKey, type Org } from "./shared";

export default async function Page() {
  const me = await requireRole(API_VIEW);
  const [{ t, locale }, supabase] = await Promise.all([getT(), createUserClient()]);
  const { data, error } = await supabase.rpc("app_api_overview");
  if (error) return <p className="card text-red-700">{rpcError(t, error)}</p>;
  const d = data as { orgs: Org[]; keys: ApiKey[]; requests: ApiCall[] };
  const admin = hasAnyRole(me, API_ADMIN);
  return (
    <div className="space-y-6">
      <PageHead title={t("ig.keyTitle")} lead={t("ig.keyLead")} />
      {admin && (
        <details className="card text-sm"><summary className="cursor-pointer font-semibold">{t("ig.keyNew")}</summary>
          <ActionForm action={newKeyAction} submit={t("ig.keyMake")} className="mt-3 grid gap-3 sm:grid-cols-2">
            <label>{t("ig.org")}<select name="org" required defaultValue="" className="input mt-1"><option value="" disabled>{t("ops.orgPick")}</option>{d.orgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select></label>
            <label>{t("ig.keyLabel")}<input name="label" required maxLength={100} className="input mt-1" /></label>
            <label>{t("ig.keyDays")}<input name="days" type="number" min={1} max={730} defaultValue={365} required className="input mt-1" /></label>
            <label>{t("ig.keyRate")}<input name="rate" type="number" min={1} max={600} defaultValue={60} required className="input mt-1" /></label>
            <fieldset className="space-y-1 sm:col-span-2"><legend className="font-semibold">{t("ig.scopes")}</legend>
              {SCOPES.map((s) => <label key={s} className="flex items-center gap-2"><input type="checkbox" name="scope" value={s} />{t(`ig.scope.${s.replace(".", "_")}` as MessageKey)}</label>)}
            </fieldset>
          </ActionForm>
        </details>
      )}
      <Table empty={!d.keys.length && t("ig.keyNone")} head={[t("ig.org"), t("ig.keyCode"), t("ig.scopes"), t("ig.keyUntil"), t("ig.keyUsed"), t("sx.status"), ""]}>
        {d.keys.map((k) => (
          <tr key={k.id} className={k.active ? "" : "text-slate-400"}>
            <td><b>{k.org}</b><div className="text-xs">{k.label}</div></td>
            <td className="font-mono text-xs">{k.prefix}…</td>
            <td className="text-xs">{k.scopes.map((s) => <div key={s}>{t(`ig.scope.${s.replace(".", "_")}` as MessageKey)}</div>)}</td>
            <td className="whitespace-nowrap text-xs">{k.expires_at ? dayVn(k.expires_at, locale) : t("ig.keyForever")}</td>
            <td className="text-xs">{k.last_used_at ? whenVn(k.last_used_at, locale) : t("ig.never")}<div>{t("ig.calls24", { n: k.calls_24h })}</div></td>
            <td>{k.active ? <Badge tone="green">{t("ig.on")}</Badge> : <Badge>{k.revoked_at ? t("ig.keyRevoked") : t("ig.keyExpired")}</Badge>}</td>
            <td>{admin && k.active && <Modal label={t("ig.keyRevoke")} title={`${t("ig.keyRevoke")}: ${k.org}`} danger><ActionForm action={revokeKeyAction} submit={t("ig.keyRevoke")}><p>{t("ig.keyRevokeNote")}</p><input type="hidden" name="id" value={k.id} /></ActionForm></Modal>}</td>
          </tr>
        ))}
      </Table>
      <h2 className="text-lg font-semibold">{t("ig.callsTitle")}</h2>
      <Table empty={!d.requests.length && t("ig.callsNone")} head={[t("lg.when"), t("ig.org"), t("ig.call"), t("ig.answer"), t("ig.rows")]}>
        {d.requests.map((r) => <tr key={r.id} className="text-xs"><td className="whitespace-nowrap">{whenVn(r.at, locale)}</td><td>{r.org}</td><td className="font-mono">{r.method} {r.endpoint}</td><td><Badge tone={r.status < 300 ? "green" : "red"}>{r.status}</Badge></td><td>{r.items}</td></tr>)}
      </Table>
    </div>
  );
}
