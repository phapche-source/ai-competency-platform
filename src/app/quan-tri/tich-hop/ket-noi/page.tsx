import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/config";
import { requireRole } from "@/lib/auth";
import { rpcError } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";
import { whenVn } from "@/lib/when";
import { ActionForm } from "../../action-form";
import { Modal } from "../../modal";
import { Badge, PageHead, Table } from "../../ui";
import { newSecretAction, retryAction, saveHookAction, saveXapiAction, testHookAction } from "../actions";
import { API_ADMIN, EVENTS, type Hook, type Org, type OutItem } from "../shared";

const TONE = { PENDING: "amber", SENDING: "amber", SENT: "green", FAILED: "red" } as const;

export default async function Page() {
  await requireRole(API_ADMIN);
  const [{ t, locale }, supabase] = await Promise.all([getT(), createUserClient()]);
  const { data, error } = await supabase.rpc("app_outbound_overview");
  if (error) return <p className="card text-red-700">{rpcError(t, error)}</p>;
  const d = data as { orgs: Org[]; hooks: Hook[]; items: OutItem[]; counts: { waiting: number; failed: number; sent: number }; xapi: { on: boolean; endpoint: string | null } | null };
  const keyed = Boolean(process.env.XAPI_LRS_KEY && process.env.XAPI_LRS_SECRET);
  const event = (e: string) => t(`ig.ev.${e.replace(".", "_")}` as MessageKey);
  const fields = (h?: Hook) => (<>
    {h && <input type="hidden" name="id" value={h.id} />}
    {!h && <label className="block">{t("ig.org")}<select name="org" defaultValue="" className="input mt-1"><option value="">{t("ig.hookAll")}</option>{d.orgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select></label>}
    <label className="block">{t("ig.hookUrl")}<input name="url" type="url" required pattern="https://.*" defaultValue={h?.url} placeholder="https://" className="input mt-1" /></label>
    <fieldset className="space-y-1"><legend className="font-semibold">{t("ig.hookEvents")}</legend>{EVENTS.map((e) => <label key={e} className="flex items-center gap-2"><input type="checkbox" name="event" value={e} defaultChecked={h?.events.includes(e)} />{event(e)}</label>)}</fieldset>
    <label className="block">{t("sx.note")}<input name="note" defaultValue={h?.note ?? ""} maxLength={200} className="input mt-1" /></label>
    <label className="flex items-center gap-2"><input type="checkbox" name="active" defaultChecked={h?.active ?? true} />{t("ig.on")}</label>
  </>);
  return (
    <div className="space-y-6">
      <PageHead title={t("ig.hookTitle")} lead={t("ig.hookLead")} />
      <details className="card text-sm"><summary className="cursor-pointer font-semibold">{t("ig.hookNew")}</summary><ActionForm action={saveHookAction} submit={t("sx.save")} className="mt-3 max-w-xl space-y-3">{fields()}</ActionForm></details>
      <Table empty={!d.hooks.length && t("ig.hookNone")} head={[t("ig.hookUrl"), t("ig.hookEvents"), t("sx.status"), ""]}>
        {d.hooks.map((h) => (
          <tr key={h.id}>
            <td className="max-w-xs break-all"><b>{h.org ?? t("ig.hookAll")}</b><div className="font-mono text-xs">{h.url}</div></td>
            <td className="text-xs">{h.events.map((e) => <div key={e}>{event(e)}</div>)}</td>
            <td>{h.active ? <Badge tone={h.fails ? "red" : "green"}>{h.fails ? t("ig.hookFails", { n: h.fails }) : t("ig.on")}</Badge> : <Badge>{t("ig.off")}</Badge>}<div className="text-xs text-slate-500">{h.last_ok_at ? t("ig.hookOk", { date: whenVn(h.last_ok_at, locale) }) : t("ig.never")}</div></td>
            <td className="space-y-1 whitespace-nowrap">
              <div><Modal label={t("sx.edit")} title={t("sx.edit")}><ActionForm action={saveHookAction} submit={t("sx.save")}>{fields(h)}</ActionForm></Modal></div>
              <div><Modal label={t("ig.hookTest")} title={t("ig.hookTest")}><ActionForm action={testHookAction} submit={t("ig.hookTest")}><p>{t("ig.hookTestNote")}</p><input type="hidden" name="id" value={h.id} /></ActionForm></Modal></div>
              <div><Modal label={t("ig.hookSecret")} title={t("ig.hookSecret")}><ActionForm action={newSecretAction} submit={t("ig.hookSecret")}><p>{t("ig.hookSecretNote")}</p><input type="hidden" name="id" value={h.id} /></ActionForm></Modal></div>
            </td>
          </tr>
        ))}
      </Table>
      <section className="card space-y-3 text-sm">
        <h2 className="text-lg font-semibold">{t("ig.xaTitle")}</h2>
        <p className="text-slate-600">{t("ig.xaLead")}</p>
        {!keyed && <p className="rounded-lg bg-amber-50 px-3 py-2 text-amber-900">{t("ig.xaNoKey")}</p>}
        <p>{t("ig.xaCounts", d.counts)}</p>
        <ActionForm action={saveXapiAction} submit={t("sx.save")} className="max-w-xl space-y-3">
          <label className="block">{t("ig.xaUrl")}<input name="endpoint" type="url" defaultValue={d.xapi?.endpoint ?? ""} placeholder="https://" className="input mt-1" /></label>
          <label className="flex items-center gap-2"><input type="checkbox" name="on" defaultChecked={d.xapi?.on} />{t("ig.xaOn")}</label>
        </ActionForm>
      </section>
      <h2 className="text-lg font-semibold">{t("ig.outTitle")}</h2>
      <Table empty={!d.items.length && t("ig.outNone")} head={[t("lg.when"), t("ig.outWhat"), t("sx.status"), t("ig.outTries"), ""]}>
        {d.items.map((i) => (
          <tr key={i.id} className="text-xs">
            <td className="whitespace-nowrap">{whenVn(i.created_at, locale)}</td>
            <td className="max-w-xs break-all"><b>{i.kind === "XAPI" ? "xAPI" : "Webhook"}</b> {i.type}<div className="text-slate-500">{i.url}</div></td>
            <td><Badge tone={TONE[i.status]}>{t(`ig.st.${i.status}` as MessageKey)}</Badge>{i.last_error && <div className="mt-1 break-all text-red-700">{i.last_error}</div>}</td>
            <td>{i.attempts}{i.status === "PENDING" && i.attempts > 0 && <div className="text-slate-500">{t("ig.outNext", { date: whenVn(i.next_at, locale) })}</div>}</td>
            <td className="space-y-1 whitespace-nowrap"><div><Modal label={t("ig.outSee")} title={i.type}><pre className="max-h-80 overflow-auto whitespace-pre-wrap break-all text-xs">{JSON.stringify(i.payload, null, 2)}</pre></Modal></div>
              {i.status !== "SENDING" && <div><Modal label={t("ig.outAgain")} title={t("ig.outAgain")}><ActionForm action={retryAction} submit={t("ig.outAgain")}><input type="hidden" name="id" value={i.id} /></ActionForm></Modal></div>}</td>
          </tr>
        ))}
      </Table>
    </div>
  );
}
