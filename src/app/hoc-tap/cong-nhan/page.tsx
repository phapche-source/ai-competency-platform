import { ActionForm } from "@/app/quan-tri/action-form";
import { Badge, vnDate } from "@/components/fields";
import { RplForm } from "@/components/learn/rpl-form";
import type { MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { withdrawRplAction } from "@/lib/learn/actions";
import type { Entry, RplCase } from "@/lib/learn/types";
import { rpc } from "@/lib/rpc";

export default async function Page() {
  const [{ t }, cases, entries] = await Promise.all([getT(), rpc<RplCase[]>("app_rpl_mine"), rpc<Entry[]>("app_portfolio")]);
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div><h1 className="text-2xl font-bold">{t("ln.rpl")}</h1><p className="mt-1 text-slate-600">{t("ln.rplLead")}</p></div>
      <details className="card" open={!cases.data?.length}><summary className="cursor-pointer font-semibold">{t("ln.rplNew")}</summary><RplForm key={cases.data?.length} entries={entries.data ?? []} /></details>
      {cases.data?.map((c) => (
        <section key={c.id} className="card space-y-3 text-sm">
          <p className="flex flex-wrap items-center gap-2"><b>{c.code}</b><Badge>{c.framework_code} · {c.level_code}</Badge><Badge tone={c.status === "DECIDED" ? "good" : c.status === "SUBMITTED" ? "warn" : "plain"}>{t(`ln.s${c.status}` as MessageKey)}</Badge>{c.submitted_at && <span className="text-slate-500">{vnDate(c.submitted_at)}</span>}</p>
          {c.outcome && <div className="rounded-lg bg-slate-50 p-3"><b>{t(`ln.o${c.outcome}` as MessageKey)}</b><p className="mt-1">{c.decision_note}</p></div>}
          {c.status === "SUBMITTED" && <p>{t("ln.rplDone", { n: c.reviews_done })}</p>}
          {c.status === "DRAFT" && <RplForm entries={entries.data ?? []} c={c} />}
          {(c.status === "DRAFT" || c.status === "SUBMITTED") && <ActionForm action={withdrawRplAction} ghost submit={t("ln.rplWithdraw")} confirm={t("ln.rplWithdrawAsk")}><input type="hidden" name="id" value={c.id} /></ActionForm>}
        </section>
      ))}
    </div>
  );
}
