import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/config";
import { hasAnyRole, requireRole } from "@/lib/auth";
import { rpcError } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";
import { whenVn } from "@/lib/when";
import { ActionForm } from "../../action-form";
import { Modal } from "../../modal";
import { Badge, PageHead, Table } from "../../ui";
import { recordDrillAction, verifyDrillAction } from "../actions";
import { SECURITY_ADMIN, SECURITY_VIEW } from "../shared";

type Data = {
  now: Record<string, unknown>;
  tests: { id: string; test_code: string; backup_ref: string | null; backup_taken_at: string | null; restore_duration_seconds: number | null; result: string; checks: { name: string; ok: boolean; source: unknown; restored: unknown }[]; notes: string | null; created_at: string; performed_by: string; by: string | null; verifier: string | null }[];
  file_backups: { at: string; by: string | null; files: number; bytes: number; stored_at: string; manifest_hash: string }[];
  files: { bucket: string; files: number; bytes: number }[];
};

export default async function Page() {
  const me = await requireRole(SECURITY_VIEW);
  const [{ t, locale }, supabase] = await Promise.all([getT(), createUserClient()]);
  const { data, error } = await supabase.rpc("app_recovery_overview");
  if (error) return <p className="card text-red-700">{rpcError(t, error)}</p>;
  const d = data as Data;
  const mb = (n: number) => `${(n / 1048576).toLocaleString(locale, { maximumFractionDigits: 1 })} MB`;
  const total = d.files.reduce((s, f) => ({ files: s.files + f.files, bytes: s.bytes + f.bytes }), { files: 0, bytes: 0 });
  return (
    <div className="space-y-6">
      <PageHead title={t("sx.rcTitle")} lead={t("sx.rcLead")} />
      {!d.tests.some((x) => x.result === "PASSED") && <p className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900">{t("sx.rcNever")}</p>}
      <details className="card text-sm">
        <summary className="cursor-pointer font-semibold">{t("sx.rcHow")}</summary>
        <ol className="mt-3 list-decimal space-y-2 pl-5">{["s1", "s2", "s3", "s4", "s5"].map((s) => <li key={s}>{t(`sx.rcS.${s}` as MessageKey)}</li>)}</ol>
        <p className="mt-3 font-semibold">{t("sx.rcPrint")}</p>
        <textarea readOnly rows={5} className="input mt-1 font-mono text-xs" value={JSON.stringify(d.now)} />
        <p className="mt-2 font-mono text-xs">select public._app_fingerprint();</p>
      </details>
      {hasAnyRole(me, SECURITY_ADMIN) && (
        <details className="card text-sm">
          <summary className="cursor-pointer font-semibold">{t("sx.rcRecord")}</summary>
          <ActionForm action={recordDrillAction} submit={t("sx.rcCompare")} className="mt-3 grid gap-3 sm:grid-cols-2">
            <label>{t("sx.rcRef")}<input name="ref" required className="input mt-1" /></label>
            <label>{t("sx.rcBackupAt")}<input name="backup_at" type="datetime-local" required className="input mt-1" /></label>
            <label>{t("sx.rcStart")}<input name="started" type="datetime-local" required className="input mt-1" /></label>
            <label>{t("sx.rcEnd")}<input name="done" type="datetime-local" required className="input mt-1" /></label>
            <label>{t("sx.rcSource")}<textarea name="source" required rows={4} className="input mt-1 font-mono text-xs" /></label>
            <label>{t("sx.rcRestored")}<textarea name="restored" required rows={4} className="input mt-1 font-mono text-xs" /></label>
            <label className="sm:col-span-2">{t("sx.note")}<input name="notes" className="input mt-1" /></label>
          </ActionForm>
        </details>
      )}
      <Table empty={!d.tests.length && t("sx.rcNone")} head={[t("sx.icCode"), t("sx.date"), t("sx.rcTook"), t("sx.rcResult"), t("sx.rcVerifier"), ""]}>
        {d.tests.map((x) => (
          <tr key={x.id}><td className="font-mono text-xs">{x.test_code}<div className="font-sans text-slate-500">{x.backup_ref}</div></td><td className="text-xs">{whenVn(x.created_at, locale)}<div>{x.by}</div></td><td>{x.restore_duration_seconds != null && t("sx.minutes", { n: Math.round(x.restore_duration_seconds / 60) })}</td>
            <td><Badge tone={x.result === "PASSED" ? "green" : x.result === "FAILED" ? "red" : "amber"}>{t(`sx.rcRes.${x.result}` as MessageKey)}</Badge></td><td className="text-xs">{x.verifier ?? (x.performed_by !== me.id ? <ActionForm action={verifyDrillAction} submit={t("sx.rcVerify")} ghost><input type="hidden" name="id" value={x.id} /></ActionForm> : t("sx.rcOther"))}</td>
            <td><Modal label={t("sx.rcDetail")} title={x.test_code}><table className="tbl text-xs"><tbody>{x.checks.map((c) => <tr key={c.name}><td>{c.name}</td><td className="break-all">{JSON.stringify(c.source)}</td><td className="break-all">{JSON.stringify(c.restored)}</td><td>{c.ok ? "✓" : "✗"}</td></tr>)}</tbody></table>{x.notes && <p>{x.notes}</p>}</Modal></td></tr>
        ))}
      </Table>
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">{t("sx.fbTitle")}</h2>
        <p className="text-sm text-slate-600">{t("sx.fbLead", { files: total.files, size: mb(total.bytes) })}</p>
        <div className="card text-sm"><p>{t("sx.fbHow")}</p><code className="mt-2 block rounded bg-slate-50 px-3 py-2 text-xs">node scripts/sao-luu-tep.mjs /noi-luu-an-toan</code></div>
        <Table empty={!d.file_backups.length && t("sx.fbNone")} head={[t("sx.date"), t("sx.who"), t("sx.fbFiles"), t("sx.fbSize"), t("sx.fbWhere")]}>
          {d.file_backups.map((b) => <tr key={b.at}><td className="text-xs">{whenVn(b.at, locale)}</td><td className="text-xs">{b.by}</td><td>{b.files}</td><td>{mb(b.bytes)}</td><td>{b.stored_at}<div className="font-mono text-xs text-slate-500">{b.manifest_hash.slice(0, 16)}</div></td></tr>)}
        </Table>
      </section>
    </div>
  );
}
