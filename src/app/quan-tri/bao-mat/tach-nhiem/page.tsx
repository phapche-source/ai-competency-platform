import type { MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { hasAnyRole, requireRole, STAFF_ROLES } from "@/lib/auth";
import { rpcError } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";
import { ActionForm } from "../../action-form";
import { sections } from "../../sections";
import { Badge, PageHead, Table } from "../../ui";
import { sodAction } from "../actions";
import { SECURITY_VIEW, type Access } from "../shared";
import { PageMatrix } from "./matrix";

export default async function Page() {
  const me = await requireRole(SECURITY_VIEW);
  const [{ t }, supabase] = await Promise.all([getT(), createUserClient()]);
  const { data, error } = await supabase.rpc("app_access_overview");
  if (error) return <p className="card text-red-700">{rpcError(t, error)}</p>;
  const a = data as Access;
  const owner = hasAnyRole(me, ["PRODUCT_OWNER"]);
  const role = (c: string) => t(`adm.role.${c}` as MessageKey);
  const levels = ["WARN", "BLOCK", "OFF"];
  return (
    <div className="space-y-6">
      <PageHead title={t("sx.sdTitle")} lead={t("sx.sdLead")} />
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">{t("sx.sdNow")}</h2>
        <Table empty={!a.conflicts.length && t("sx.sdNoConflict")} head={[t("sx.who"), t("sx.sdPair"), t("sx.sdLevel"), t("sx.note")]}>
          {a.conflicts.map((c) => <tr key={c.email + c.a + c.b}><td>{c.email}</td><td>{role(c.a)} + {role(c.b)}</td><td><Badge tone={c.level === "BLOCK" ? "red" : "amber"}>{t(`sx.sdLv.${c.level}` as MessageKey)}</Badge></td><td className="text-xs">{c.note}</td></tr>)}
        </Table>
      </section>
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">{t("sx.sdRules")}</h2>
        <Table empty={!a.rules.length && t("sx.none")} head={[t("sx.sdPair"), t("sx.note"), t("sx.sdLevel")]}>
          {a.rules.map((r) => (
            <tr key={r.id}><td>{role(r.a)} + {role(r.b)}</td><td className="text-xs">{r.note}</td>
              <td>{owner ? (
                <ActionForm action={sodAction} submit={t("sx.save")} ghost className="flex flex-wrap items-center gap-2">
                  <input type="hidden" name="a" value={r.a} /><input type="hidden" name="b" value={r.b} />
                  <select name="level" defaultValue={r.level} className="input !w-auto" aria-label={t("sx.sdLevel")}>{levels.map((l) => <option key={l} value={l}>{t(`sx.sdLv.${l}` as MessageKey)}</option>)}</select>
                </ActionForm>
              ) : t(`sx.sdLv.${r.level}` as MessageKey)}</td></tr>
          ))}
        </Table>
        {owner && (
          <details className="card text-sm">
            <summary className="cursor-pointer font-semibold">{t("sx.sdAdd")}</summary>
            <ActionForm action={sodAction} submit={t("sx.add")} className="mt-3 grid gap-3 sm:grid-cols-2">
              {["a", "b"].map((n) => <label key={n}>{t("sx.acRole")}<select name={n} className="input mt-1">{STAFF_ROLES.map((c) => <option key={c} value={c}>{role(c)}</option>)}</select></label>)}
              <label>{t("sx.sdLevel")}<select name="level" className="input mt-1">{levels.slice(0, 2).map((l) => <option key={l} value={l}>{t(`sx.sdLv.${l}` as MessageKey)}</option>)}</select></label>
              <label>{t("sx.note")}<input name="note" className="input mt-1" /></label>
            </ActionForm>
          </details>
        )}
      </section>
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">{t("sx.pmTitle")}</h2>
        <p className="text-sm text-slate-600">{t("sx.pmLead")}</p>
        <PageMatrix canEdit={owner} denies={a.denies} roles={STAFF_ROLES}
          pages={sections().filter((s) => !s.href.includes("#")).map((s) => ({ href: s.href, label: t(s.label), roles: s.roles }))} />
      </section>
    </div>
  );
}
