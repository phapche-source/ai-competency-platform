import type { MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { hasAnyRole, requireRole } from "@/lib/auth";
import { ROLE_GROUPS } from "@/lib/roles";
import { rpcError } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";
import { dayVn, whenVn } from "@/lib/when";
import { ActionForm } from "../../action-form";
import { Modal } from "../../modal";
import { Badge, PageHead, Table } from "../../ui";
import { departureAction, grantRoleAction, revokeRoleAction } from "../actions";
import { SECURITY_ADMIN, SECURITY_VIEW, type Access } from "../shared";

export default async function Page() {
  const me = await requireRole(SECURITY_VIEW);
  const [{ t, locale }, supabase] = await Promise.all([getT(), createUserClient()]);
  const { data, error } = await supabase.rpc("app_access_overview");
  if (error) return <p className="card text-red-700">{rpcError(t, error)}</p>;
  const a = data as Access;
  const edit = hasAnyRole(me, SECURITY_ADMIN);
  const role = (c: string) => t(`adm.role.${c}` as MessageKey);
  const now = new Date().toLocaleString("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" }).slice(0, 16).replace(" ", "T");
  return (
    <div className="space-y-5">
      <PageHead title={t("sx.acTitle")} lead={t("sx.acLead", { n: a.people.length })}><a className="btn-ghost" href="/quan-tri/bao-mat/quyen/csv">{t("sx.export")}</a></PageHead>
      {edit && (
        <details className="card text-sm">
          <summary className="cursor-pointer font-semibold">{t("sx.acGrant")}</summary>
          <ActionForm action={grantRoleAction} submit={t("sx.acGrantDo")} className="mt-3 grid gap-3 sm:grid-cols-2">
            <label>{t("auth.email")}<input name="email" type="email" required className="input mt-1" /></label>
            <label>{t("sx.acRole")}
              <select name="role" className="input mt-1">{ROLE_GROUPS.map((g) => <optgroup key={g.title} label={t(`adm.roleGroup.${g.title}` as MessageKey)}>{g.codes.filter((c) => c !== "CANDIDATE" && !c.startsWith("PARTNER")).map((c) => <option key={c} value={c}>{role(c)}</option>)}</optgroup>)}</select>
            </label>
            <label>{t("sx.acScope")}
              <select name="scope" className="input mt-1">
                <option value="GLOBAL">{t("sx.acAll")}</option>
                <optgroup label={t("sx.acTrack")}>{a.tracks.map((x) => <option key={x.id} value={`TRACK|${x.id}`}>{x.label}</option>)}</optgroup>
                <optgroup label={t("sx.acCenter")}>{a.centers.map((x) => <option key={x.id} value={`CENTER|${x.id}`}>{x.label}</option>)}</optgroup>
              </select>
            </label>
            <label>{t("sx.acUntil")}<input name="until" type="date" className="input mt-1" /></label>
            <label className="sm:col-span-2">{t("sx.reason")}<input name="reason" required minLength={5} className="input mt-1" /></label>
            <p className="text-xs text-slate-500 sm:col-span-2">{t("sx.acScopeNote")}</p>
          </ActionForm>
        </details>
      )}
      <Table empty={!a.people.length && t("sx.none")} head={[t("sx.who"), t("adm.usRoles"), t("sx.mfaTab"), t("sx.lastSignIn"), ""]}>
        {a.people.map((p) => (
          <tr key={p.id}>
            <td><b>{p.name ?? p.email}</b>{p.name && <div className="text-xs text-slate-500">{p.email}</div>}{p.status === "SUSPENDED" && <Badge tone="red">{t("ops.locked")}</Badge>}</td>
            <td className="space-y-1">{p.roles.map((r) => (
              <div key={r.id} className="flex flex-wrap items-center gap-2 text-xs">
                <span>{role(r.code)}</span>{r.label && <Badge>{r.label}</Badge>}{r.until && <Badge tone="amber">{t("sx.acTill", { date: dayVn(r.until, locale) })}</Badge>}
                {edit && <Modal label={t("sx.acRevoke")} title={`${t("sx.acRevoke")}: ${role(r.code)} · ${p.email}`} danger>
                  <ActionForm action={revokeRoleAction} submit={t("sx.acRevoke")}><input type="hidden" name="id" value={r.id} /><label className="block">{t("sx.reason")}<input name="reason" required minLength={5} className="input mt-1" /></label></ActionForm>
                </Modal>}
              </div>
            ))}</td>
            <td><Badge tone={p.mfa ? "green" : "amber"}>{t(p.mfa ? "mfa.on" : "mfa.off")}</Badge></td>
            <td className="whitespace-nowrap text-xs">{whenVn(p.last_sign_in, locale)}</td>
            <td>{edit && p.id !== me.id && (
              <Modal label={t("sx.dpDo")} title={t("sx.dpTitle", { email: p.email })} danger>
                <ActionForm action={departureAction} submit={t("sx.dpDo")}>
                  <p>{t("sx.dpLead")}</p>
                  <input type="hidden" name="id" value={p.id} />
                  <label className="block">{t("sx.dpWhen")}<input type="datetime-local" name="left_at" required defaultValue={now} className="input mt-1" /></label>
                  <label className="block">{t("sx.reason")}<input name="reason" required minLength={5} className="input mt-1" /></label>
                </ActionForm>
              </Modal>
            )}</td>
          </tr>
        ))}
      </Table>
      <h2 className="text-lg font-semibold">{t("sx.dpList")}</h2>
      <Table empty={!a.departures.length && t("sx.dpNone")} head={[t("sx.who"), t("sx.dpWhen"), t("sx.dpDone"), t("adm.usRoles"), t("sx.reason"), t("sx.dp24")]}>
        {a.departures.map((d) => (
          <tr key={d.id}><td>{d.name ?? d.email}<div className="text-xs text-slate-500">{d.email}</div></td><td className="text-xs">{whenVn(d.left_at, locale)}</td><td className="text-xs">{whenVn(d.done_at, locale)}</td>
            <td className="text-xs">{d.roles.map(role).join(", ")}</td><td>{d.reason}</td><td><Badge tone={d.on_time ? "green" : "red"}>{t(d.on_time ? "sx.yes" : "sx.no")}</Badge></td></tr>
        ))}
      </Table>
    </div>
  );
}
