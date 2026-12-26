import { headers } from "next/headers";
import { ActionForm } from "@/app/quan-tri/action-form";
import { Badge, vnDate } from "@/components/fields";
import { EntryForm } from "@/components/learn/entry-form";
import type { MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { deleteEntryAction, shareEntryAction, unshareEntryAction } from "@/lib/learn/actions";
import type { Entry } from "@/lib/learn/types";
import { rpc } from "@/lib/rpc";

export default async function Page() {
  const [{ t }, { data, error }, h] = await Promise.all([getT(), rpc<Entry[]>("app_portfolio"), headers()]);
  const origin = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("x-forwarded-host") ?? h.get("host")}`;
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div><h1 className="text-2xl font-bold">{t("ln.pf")}</h1><p className="mt-1 text-slate-600">{t("ln.pfLead")}</p></div>
      {error && <p className="card text-red-700">{error}</p>}
      <details className="card" open={!data?.length}><summary className="cursor-pointer font-semibold">{t("ln.pfNew")}</summary><EntryForm key={data?.length} /></details>
      {data?.map((e) => (
        <section key={e.id} className="card space-y-3 text-sm">
          <p className="flex flex-wrap items-center gap-2"><b className="text-base text-[var(--navy)]">{e.title}</b><Badge>{t(`ln.p${e.entry_type}` as MessageKey)}</Badge><Badge tone={e.verification_status === "VERIFIED" ? "good" : "plain"}>{t(`ln.v${e.verification_status}` as MessageKey)}</Badge><span className="text-slate-500">{vnDate(e.created_at)}</span></p>
          {e.description && <p className="whitespace-pre-line">{e.description}</p>}
          {e.evidence_ref && /^https?:\/\//i.test(e.evidence_ref) && <a className="break-all text-[var(--brand)] underline" href={e.evidence_ref} target="_blank" rel="noopener noreferrer">{e.evidence_ref}</a>}
          {e.shares.map((s) => (
            <div key={s.id} className="flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 p-3">
              <input readOnly aria-label={t("ln.pfShare")} value={`${origin}/chia-se/${s.token}`} className="input !w-auto min-w-0 flex-1 font-mono text-xs" /><span>{t("ln.pfUntil", { d: vnDate(s.expires_at) })}</span>
              <ActionForm action={unshareEntryAction} ghost submit={t("ln.pfUnshare")}><input type="hidden" name="id" value={s.id} /></ActionForm>
            </div>
          ))}
          <div className="flex flex-wrap items-start gap-3">
            <ActionForm action={shareEntryAction} ghost submit={t("ln.pfShare")} className="flex flex-wrap items-center gap-2">
              <input type="hidden" name="id" value={e.id} /><select name="days" aria-label={t("ln.pfDays")} className="input !w-auto">{[7, 14, 30].map((n) => <option key={n} value={n}>{t("ln.days", { n })}</option>)}</select>
            </ActionForm>
            {e.in_rpl ? <span className="py-2 text-slate-500">{t("ln.pfLocked")}</span> : <ActionForm action={deleteEntryAction} ghost submit={t("ln.pfDelete")} confirm={t("ln.pfDeleteAsk")}><input type="hidden" name="id" value={e.id} /></ActionForm>}
          </div>
          {!e.in_rpl && <details><summary className="cursor-pointer text-[var(--brand)]">{t("ln.pfEdit")}</summary><EntryForm e={e} /></details>}
        </section>
      ))}
    </div>
  );
}
