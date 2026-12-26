import type { Metadata } from "next";
import { Badge, vnDate } from "@/components/fields";
import type { MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import type { Entry } from "@/lib/learn/types";
import { rpc } from "@/lib/rpc";

export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const [{ t }, { token }] = await Promise.all([getT(), params]);
  const { data: e } = await rpc<Entry & { expires_at: string }>("app_portfolio_shared", { p_token: token });
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="text-2xl font-bold">{t("ln.sharedTitle")}</h1>
      {!e ? <p className="card">{t("ln.sharedGone")}</p> : (
        <section className="card space-y-3">
          <h2 className="text-xl font-semibold">{e.title}</h2>
          <p className="flex flex-wrap gap-2"><Badge>{t(`ln.p${e.entry_type}` as MessageKey)}</Badge><Badge tone={e.verification_status === "VERIFIED" ? "good" : "plain"}>{t(`ln.v${e.verification_status}` as MessageKey)}</Badge></p>
          {e.description && <p className="whitespace-pre-line">{e.description}</p>}
          {e.evidence_ref && <a className="break-all text-[var(--brand)] underline" href={e.evidence_ref} target="_blank" rel="noopener noreferrer nofollow">{e.evidence_ref}</a>}
          {e.ai_declaration && <p className="text-sm"><b>{t("ln.pfAi")}:</b> {e.ai_declaration}</p>}
          <p className="text-xs text-slate-500">{t("ln.sharedNote")} {t("ln.pfUntil", { d: vnDate(e.expires_at) })}</p>
        </section>
      )}
    </div>
  );
}
