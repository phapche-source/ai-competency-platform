import Link from "next/link";
import { dateLocale, type MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { hasAnyRole, requireRole } from "@/lib/auth";
import { rpcError } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";
import { ActionForm } from "../action-form";
import { Modal } from "../modal";
import { resetMfaAction, setMfaDateAction } from "./actions";
import { SECURITY_ADMIN, SECURITY_VIEW } from "./shared";

export async function generateMetadata() {
  return { title: `${(await getT()).t("sx.navSecurity")} · V-THRIVE` };
}

type Overview = {
  settings: { required_from: string | null };
  people: { id: string; email: string; name: string | null; roles: string[]; on: boolean; codes: number; last_sign_in: string | null }[];
};

export default async function Page() {
  const me = await requireRole(SECURITY_VIEW);
  const [{ t, locale }, supabase] = await Promise.all([getT(), createUserClient()]);
  const { data, error } = await supabase.rpc("app_mfa_overview");
  if (error) return <p className="card text-red-700">{rpcError(t, error)}</p>;
  const { settings, people } = data as Overview;
  const when = (s: string | null) => (s ? new Date(s).toLocaleString(dateLocale(locale), { timeZone: "Asia/Ho_Chi_Minh", dateStyle: "short", timeStyle: "short" }) : "–");
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold">{t("sx.mfaTitle")}</h1>
        <p className="mt-1 text-sm text-slate-600">{t("sx.mfaLead", { on: people.filter((p) => p.on).length, all: people.length })} <Link className="text-[var(--brand)] underline" href="/tai-khoan/bao-mat">{t("sx.mfaMine")}</Link></p>
      </div>
      <section className="card space-y-3 text-sm">
        <p className="font-semibold">{settings.required_from ? t("sx.mfaFrom", { date: when(settings.required_from) }) : t("sx.mfaFree")}</p>
        <p className="text-slate-600">{t("sx.mfaNote")}</p>
        {hasAnyRole(me, ["PRODUCT_OWNER"]) && (
          <div className="flex flex-wrap items-end gap-3">
            <ActionForm action={setMfaDateAction} submit={t("sx.mfaApply")} confirm={t("sx.mfaApplyConfirm")} className="flex flex-wrap items-end gap-3">
              <label>{t("sx.mfaWhen")}<input type="date" name="from" required className="input mt-1" /></label>
            </ActionForm>
            {settings.required_from && <ActionForm action={setMfaDateAction} submit={t("sx.mfaCancel")} ghost />}
          </div>
        )}
      </section>
      <div className="card overflow-x-auto p-0 sm:p-0">
        <table className="tbl">
          <thead><tr><th>{t("sx.who")}</th><th>{t("adm.usRoles")}</th><th>{t("sx.mfaTab")}</th><th>{t("sx.mfaRecovery")}</th><th>{t("sx.lastSignIn")}</th><th /></tr></thead>
          <tbody>
            {people.map((p) => (
              <tr key={p.id}>
                <td><b>{p.name ?? p.email}</b>{p.name && <div className="text-xs text-slate-500">{p.email}</div>}</td>
                <td className="text-xs">{p.roles.map((r) => t(`adm.role.${r}` as MessageKey)).join(", ")}</td>
                <td><span className={`badge ${p.on ? "!bg-emerald-100 !text-emerald-800" : "!bg-amber-100 !text-amber-800"}`}>{t(p.on ? "mfa.on" : "mfa.off")}</span></td>
                <td>{p.on ? p.codes : "–"}</td>
                <td className="whitespace-nowrap text-xs">{when(p.last_sign_in)}</td>
                <td>{p.on && p.id !== me.id && hasAnyRole(me, SECURITY_ADMIN) && (
                  <Modal label={t("sx.mfaReset")} title={t("sx.mfaResetTitle", { email: p.email })} danger>
                    <ActionForm action={resetMfaAction} submit={t("sx.mfaReset")}>
                      <p>{t("sx.mfaResetLead")}</p>
                      <input type="hidden" name="id" value={p.id} />
                      <label className="block">{t("sx.reason")}<textarea name="reason" required minLength={5} className="input mt-1" rows={2} /></label>
                    </ActionForm>
                  </Modal>
                )}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
