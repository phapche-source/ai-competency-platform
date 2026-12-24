"use client";
import { useState, useTransition } from "react";
import { useT } from "@/i18n/client";
import { signDecisionAction } from "../cham-thi/actions";

export function SignButton({ sessionId, fingerprint }: { sessionId: string; fingerprint: string | null }) {
  const { t } = useT();
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <span className="inline-flex flex-col gap-1">
      <button className="btn !px-3 !py-1 text-xs" disabled={pending} onClick={() => start(async () => {
        const r = await signDecisionAction(sessionId, fingerprint);
        if ("error" in r && r.error) { setMsg(r.error); return; }
        const ok = r as { status?: string | null; credential?: string | null };
        setMsg([
          ok.status === "DECIDED" ? t("adm.dcDecided") : t("adm.dcAwaiting"),
          ok.credential === "ISSUED" ? t("adm.dcIssued") : ok.credential === "BLOCKED_BY_RELEASE_GATE" ? t("adm.dcBlocked") : "",
        ].filter(Boolean).join(" "));
      })}>{pending ? t("adm.dcSigning") : t("adm.dcSign")}</button>
      {msg && <span className="max-w-56 text-xs text-slate-600">{msg}</span>}
    </span>
  );
}
