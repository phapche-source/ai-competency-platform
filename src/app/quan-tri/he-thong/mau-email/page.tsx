import Link from "next/link";
import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/config";
import { requireRole } from "@/lib/auth";
import { builtInCopy, LIFECYCLE_KINDS, type EmailCopy } from "@/lib/email/lifecycle-emails";
import { rpcError } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";
import { ActionForm } from "../../action-form";
import { Badge, PageHead, Table } from "../../ui";
import { setEmailAction } from "../actions";
import { EMAIL_ROLES } from "../shared";
import { CopyEditor } from "./editor";

type Setting = { kind: string; enabled: boolean; sent: number; failed: number; pending: number };

export default async function Page({ searchParams }: { searchParams: Promise<{ k?: string; l?: string }> }) {
  await requireRole(EMAIL_ROLES);
  const [{ k, l }, { t }, supabase] = await Promise.all([searchParams, getT(), createUserClient()]);
  const [settings, copies] = await Promise.all([supabase.rpc("app_email_settings"), supabase.rpc("app_email_copies")]);
  const error = settings.error ?? copies.error;
  if (error) return <p className="card text-red-700">{rpcError(t, error)}</p>;
  const rows = settings.data as Setting[], saved = copies.data as (EmailCopy & { active: boolean })[];
  const kind = LIFECYCLE_KINDS.find((x) => x === k), locale = l === "en" ? "en" as const : "vi" as const;
  const name = (x: string) => t(`sy.em.${x}` as MessageKey);
  const mine = saved.find((s) => s.kind === kind && s.locale === locale);
  const base = kind && builtInCopy(kind, locale);
  return (
    <div className="space-y-6">
      <PageHead title={t("sy.emTitle")} lead={t("sy.emLead")} />
      {process.env.LIFECYCLE_EMAILS !== "on" && <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">{t("sy.emServerOff")}</p>}
      {kind && base && (
        <section className="card space-y-4 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-semibold">{name(kind)}</h2>
            <div className="flex gap-3">{(["vi", "en"] as const).map((x) => <Link key={x} href={`?k=${kind}&l=${x}`} aria-current={x === locale ? "page" : undefined} className={x === locale ? "font-semibold" : "underline"}>{x === "vi" ? "Tiếng Việt" : "English"}</Link>)}</div></div>
          <CopyEditor key={kind + locale} kind={kind} locale={locale} active={mine?.active ?? true}
            text={{ subject: mine?.subject ?? base.subject, lead: mine?.lead ?? base.lead, notes: mine?.notes ?? base.notes, button: mine?.button ?? base.button }} />
        </section>
      )}
      <Table empty={false} head={[t("sy.emWhich"), t("sy.emWording"), t("sy.emCounts"), t("sx.status"), ""]}>
        {LIFECYCLE_KINDS.map((x) => {
          const s = rows.find((r) => r.kind === x);
          const own = saved.filter((c) => c.kind === x && c.active).map((c) => c.locale.toUpperCase());
          return (
            <tr key={x}>
              <td><b>{name(x)}</b></td>
              <td className="text-xs">{own.length ? t("sy.emOwn", { l: own.join(", ") }) : t("sy.emDefault")}<div><Link className="underline" href={`?k=${x}`}>{t("sx.edit")}</Link></div></td>
              <td className="text-xs">{s && t("sy.emNums", { a: s.sent, b: s.pending, c: s.failed })}</td>
              <td><Badge tone={s?.enabled ? "green" : "grey"}>{t(s?.enabled ? "ig.on" : "ig.off")}</Badge></td>
              <td>{s && <ActionForm action={setEmailAction} submit={t(s.enabled ? "sx.rtTurnOff" : "sx.rtTurnOn")} ghost confirm={s.enabled ? undefined : t("sy.emTurnOn", { name: name(x) })}><input type="hidden" name="kind" value={x} /><input type="hidden" name="on" value={s.enabled ? "0" : "1"} /></ActionForm>}</td>
            </tr>
          );
        })}
      </Table>
      <p className="text-sm text-slate-600">{t("sy.emOther")}</p>
    </div>
  );
}
