import { redirect } from "next/navigation";
import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/config";
import { hasAnyRole, requireRole } from "@/lib/auth";
import { rpcError } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";
import { whenVn } from "@/lib/when";
import { ActionForm } from "../action-form";
import { Modal } from "../modal";
import { Badge, PageHead, Table } from "../ui";
import { saveModuleAction, setFeatureAction } from "./actions";
import { EMAIL_ROLES, SYSTEM_ROLES, SYSTEM_VIEW, type AppModule, type Feature } from "./shared";

const TONE = { ON: "green", MAINTENANCE: "amber", OFF: "red" } as const;
/** Settings on the server. Only whether each is set is ever shown, never its value. */
const SETTINGS = ["EMAIL_WORKER_SECRET", "RESEND_API_KEY", "LIFECYCLE_EMAILS", "ANTHROPIC_API_KEY", "NEWS_INGEST_SECRET", "AWS_ACCESS_KEY_ID", "AWS_SECRET_ACCESS_KEY", "XAPI_LRS_KEY", "XAPI_LRS_SECRET", "PUBLIC_APP_URL"];

export default async function Page() {
  const me = await requireRole(SYSTEM_VIEW);
  if (!hasAnyRole(me, SYSTEM_ROLES)) redirect(hasAnyRole(me, EMAIL_ROLES) ? "/quan-tri/he-thong/mau-email" : "/quan-tri/he-thong/kiem-tra");
  const [{ t, locale }, supabase] = await Promise.all([getT(), createUserClient()]);
  const { data, error } = await supabase.rpc("app_modules_overview");
  if (error) return <p className="card text-red-700">{rpcError(t, error)}</p>;
  const d = data as { modules: AppModule[]; features: Feature[]; live_exams: number };
  const name = (x: { name_vi: string; name_en: string }) => (locale === "vi" ? x.name_vi : x.name_en);
  const fields = (m?: AppModule) => (<>
    {m ? <input type="hidden" name="key" value={m.key} /> : <>
      <label className="block">{t("sy.mdKey")}<input name="key" required pattern="[a-z0-9_]{2,40}" className="input mt-1" /></label>
      <label className="block">{t("sy.mdPath")}<input name="path" required pattern="/[a-z0-9/_\-]+" placeholder="/…" className="input mt-1" /></label>
      <label className="block">{t("sy.mdName")}<input name="name_vi" required maxLength={100} className="input mt-1" /></label></>}
    <label className="block">{t("sx.status")}<select name="status" defaultValue={m?.status ?? "ON"} className="input mt-1">{(["ON", "MAINTENANCE", "OFF"] as const).map((s) => <option key={s} value={s}>{t(`sy.md.${s}`)}</option>)}</select></label>
    <label className="block">{t("sy.mdMsgVi")}<textarea name="message_vi" rows={2} maxLength={300} defaultValue={m?.message_vi ?? ""} className="input mt-1" /></label>
    <label className="block">{t("sy.mdMsgEn")}<textarea name="message_en" rows={2} maxLength={300} defaultValue={m?.message_en ?? ""} className="input mt-1" /></label>
    <label className="block">{t("sy.mdBack")}<input name="back_at" type="datetime-local" className="input mt-1" /></label>
  </>);
  return (
    <div className="space-y-6">
      <PageHead title={t("sy.mdTitle")} lead={t("sy.mdLead")} />
      {d.live_exams > 0 && <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">{t("sy.mdLive", { n: d.live_exams })}</p>}
      <Table empty={false} head={[t("sy.mdPart"), t("sx.status"), t("sy.mdChanged"), ""]}>
        {d.modules.map((m) => (
          <tr key={m.key}>
            <td><b>{name(m)}</b><div className="font-mono text-xs text-slate-500">{m.path}</div></td>
            <td><Badge tone={TONE[m.status]}>{t(`sy.md.${m.status}`)}</Badge>{m.status !== "ON" && <div className="mt-1 text-xs">{m.message_vi}{m.back_at && <div>{whenVn(m.back_at, locale)}</div>}</div>}</td>
            <td className="text-xs">{m.by && <>{whenVn(m.updated_at, locale)}<div>{m.by}</div></>}</td>
            <td><Modal label={t("sy.mdChange")} title={name(m)}><ActionForm action={saveModuleAction} submit={t("sx.save")}><p className="text-slate-600">{t("sy.mdNote")}</p>{fields(m)}</ActionForm></Modal></td>
          </tr>
        ))}
      </Table>
      <details className="card text-sm"><summary className="cursor-pointer font-semibold">{t("sy.mdNew")}</summary><ActionForm action={saveModuleAction} submit={t("sx.save")} className="mt-3 max-w-xl space-y-3">{fields()}</ActionForm></details>
      <h2 className="text-lg font-semibold">{t("sy.ftTitle")}</h2>
      <Table empty={false} head={[t("sy.ftWhat"), t("sx.status"), t("sy.mdChanged"), ""]}>
        {d.features.map((f) => (
          <tr key={f.key}><td><b>{name(f)}</b><div className="font-mono text-xs text-slate-500">{f.key}</div></td><td><Badge tone={f.is_on ? "green" : "red"}>{t(f.is_on ? "ig.on" : "ig.off")}</Badge></td><td className="text-xs">{f.by && <>{whenVn(f.updated_at, locale)}<div>{f.by}</div></>}</td>
            <td><ActionForm action={setFeatureAction} submit={t(f.is_on ? "sx.rtTurnOff" : "sx.rtTurnOn")} ghost><input type="hidden" name="key" value={f.key} /><input type="hidden" name="on" value={f.is_on ? "0" : "1"} /></ActionForm></td></tr>
        ))}
      </Table>
      <section className="card space-y-3 text-sm">
        <h2 className="text-lg font-semibold">{t("sy.cfTitle")}</h2><p className="text-slate-600">{t("sy.cfLead")}</p>
        <table className="tbl"><tbody>{SETTINGS.map((s) => <tr key={s}><td className="font-mono text-xs">{s}</td><td>{t(`sy.cf.${s}` as MessageKey)}</td><td><Badge tone={process.env[s] ? "green" : "grey"}>{t(process.env[s] ? "sy.cfSet" : "sy.cfUnset")}</Badge></td></tr>)}</tbody></table>
      </section>
    </div>
  );
}
