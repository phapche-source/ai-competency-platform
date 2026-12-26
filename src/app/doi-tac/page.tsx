import Link from "next/link";
import { Badge, vnDate } from "@/components/fields";
import { ApplyForm, Contracts, Quotas } from "@/components/partner/org-forms";
import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/config";
import { getSessionUser } from "@/lib/auth";
import { partnerMe } from "@/lib/partner/me";
import type { Compliance, MyApplication } from "@/lib/partner/types";
import { rpc } from "@/lib/rpc";

export default async function Page() {
  const [user, me, { t }] = await Promise.all([getSessionUser(), partnerMe(), getT()]);
  if (!me?.org) {
    const waiting = me?.applications.some((a) => a.status === "PENDING");
    return (
      <div className="mx-auto max-w-3xl space-y-5">
        <div><h1 className="text-2xl font-bold">{t("pt.portal")}</h1><p className="mt-1 text-slate-600">{t("pt.portalLead")}</p></div>
        {!user ? (
          <section className="card space-y-3"><p className="text-sm">{t("pt.applyLead")}</p><Link className="btn inline-block" href="/dang-nhap?next=/doi-tac">{t("pt.applySignIn")}</Link></section>
        ) : (
          <>
            <Mine rows={me?.applications ?? []} />
            {!waiting && <section className="card space-y-4"><h2 className="font-semibold">{t("pt.applySchool")}</h2><p className="text-sm text-slate-600">{t("pt.applyLead")}</p><ApplyForm kind="SCHOOL" /></section>}
            <p className="text-sm text-slate-500">{t("pt.applyInvited")}</p>
          </>
        )}
      </div>
    );
  }
  const files = await rpc<Compliance>("app_candidate_compliance", { p_query: "", p_only_missing: true });
  const missing = files.data ? files.data.total - files.data.complete : 0;
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">{t("pt.navHome")}</h1>
      <div className="grid gap-4 sm:grid-cols-3">
        <Link href="/doi-tac/lop" className="card lift font-semibold text-[var(--navy)]">{t("pt.hStudents")}</Link>
        <Link href="/doi-tac/dang-ky" className="card lift font-semibold text-[var(--navy)]">{t("pt.navRegister")}</Link>
        <Link href="/doi-tac/kiem-tra?missing=1" className="card lift font-semibold text-[var(--navy)]">{t("pt.navFiles")}{files.data && <span className="mt-1 block text-sm font-normal text-slate-600">{t("pt.fSummary", { ok: files.data.complete, all: files.data.total })}{missing > 0 && <> <Badge tone="warn">{missing}</Badge></>}</span>}</Link>
      </div>
      <Contracts org={me.org.id} rows={me.contracts ?? []} />
      <Quotas org={me.org.id} rows={me.quotas ?? []} />
      <Mine rows={me.applications} />
    </div>
  );

  function Mine({ rows }: { rows: MyApplication[] }) {
    if (!rows.length) return null;
    return (
      <section className="card space-y-2 text-sm">
        <h2 className="font-semibold">{t("pt.applyMine")}</h2>
        {rows.map((a) => (
          <p key={a.id}><b>{a.name}</b> · {t(`pt.k${a.kind}` as MessageKey)} · {vnDate(a.submitted_at)} <Badge tone={a.status === "APPROVED" ? "good" : a.status === "PENDING" ? "warn" : "bad"}>{t(a.status === "APPROVED" ? "pt.approved" : a.status === "PENDING" ? "pt.pending" : a.status === "REJECTED" ? "pt.rejected" : "pt.withdrawn")}</Badge> {a.decision_note}</p>
        ))}
      </section>
    );
  }
}
