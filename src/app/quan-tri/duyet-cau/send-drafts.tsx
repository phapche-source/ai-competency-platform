"use client";
import { useState, useTransition } from "react";
import { useT } from "@/i18n/client";
import { sendToReviewAction } from "./actions";

export function SendDrafts({ codes }: { codes: string[] }) {
  const { t } = useT();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const [failed, setFailed] = useState<string[]>([]);
  return (
    <div className="card space-y-2">
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-sm">{t("adm.rvSendText", { n: codes.length })}</p>
        <button className="btn ml-auto" disabled={pending} onClick={() => start(async () => {
          const r = await sendToReviewAction(codes);
          if ("error" in r) { setMsg(r.error ?? null); return; }
          setMsg(t("adm.rvSent", { n: r.sent })); setFailed(r.failed);
        })}>{pending ? t("adm.rvSending") : t("adm.rvSend")}</button>
      </div>
      {msg && <p className="text-sm text-slate-700">{msg}</p>}
      {failed.length > 0 && <details className="text-xs text-red-700"><summary>{t("adm.rvNotSent", { n: failed.length })}</summary><ul>{failed.map((f) => <li key={f}>{f}</li>)}</ul></details>}
    </div>
  );
}
