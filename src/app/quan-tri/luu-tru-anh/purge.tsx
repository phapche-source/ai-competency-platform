"use client";
import { useState, useTransition } from "react";
import { useT } from "@/i18n/client";
import { purgeExpiredAction, purgePhotosAction } from "./actions";

export function PurgeButton() {
  const { t } = useT();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <div className="space-y-2">
      <button className="btn" disabled={pending} onClick={() => start(async () => {
        if (!confirm(t("ret.confirm"))) return;
        const r = await purgeExpiredAction();
        setMsg(r.error ? `${t("ret.done", { n: r.done })} · ${r.error}` : t("ret.done", { n: r.done }));
      })}>{pending ? "…" : t("ret.purge")}</button>
      {msg && <p className="text-sm">{msg}</p>}
    </div>
  );
}

export function PurgePhotosButton() {
  const { t } = useT();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <div className="space-y-2">
      <button className="btn" disabled={pending} onClick={() => { if (confirm(t("ew.phAsk"))) start(async () => {
        const r = await purgePhotosAction().catch(() => ({ done: 0, error: t("common.error") }));
        setMsg([t("ret.done", { n: r.done }), r.error].filter(Boolean).join(" "));
      }); }}>{pending ? t("desk.working") : t("ew.phRun")}</button>
      {msg && <p>{msg}</p>}
    </div>
  );
}
