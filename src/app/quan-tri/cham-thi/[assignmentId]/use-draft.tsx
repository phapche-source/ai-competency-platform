"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useT } from "@/i18n/client";
import { dateLocale } from "@/i18n/config";
import { saveDraftAction, type Draft } from "../actions";

/** Marks already on the server for this paper: the draft while marking, the submitted marks afterwards. */
export type Work = {
  status: string; draft: (Draft & { saved_at?: string }) | null; final: Draft | null; returned: { reason: string; at: string } | null;
};

type DraftState = { state: "idle" | "saving" | "error"; savedAt: string | null; stop: () => Promise<void>; resume: () => void };

/** Saves unfinished marks about a second after the last change, and tries again after a failure. */
export function useDraft(assignmentId: string, value: Draft, active: boolean, savedAt0?: string): DraftState {
  const [state, setState] = useState<DraftState["state"]>("idle");
  const [savedAt, setSavedAt] = useState<string | null>(savedAt0 ?? null);
  const json = JSON.stringify(value);
  const saved = useRef(json);
  const latest = useRef(json);
  const running = useRef<Promise<void> | null>(null);
  const stopped = useRef(false);
  latest.current = json;

  const flush = useCallback(async function flush(): Promise<void> {
    if (stopped.current || running.current || latest.current === saved.current) return;
    const sending = latest.current;
    setState("saving");
    running.current = saveDraftAction(assignmentId, JSON.parse(sending) as Draft).then(
      (r) => {
        if (r.savedAt) { saved.current = sending; setSavedAt(r.savedAt); setState("idle"); } else setState("error");
      },
      () => setState("error"),
    );
    await running.current;
    running.current = null;
    if (!stopped.current && saved.current === sending && latest.current !== sending) await flush();
  }, [assignmentId]);

  useEffect(() => {
    if (!active || json === saved.current) return;
    const id = setTimeout(flush, 1200);
    return () => clearTimeout(id);
  }, [active, json, flush]);

  useEffect(() => {
    if (!active || state !== "error") return;
    const id = setInterval(flush, 5000);
    return () => clearInterval(id);
  }, [active, state, flush]);

  useEffect(() => {
    if (!active) return;
    const warn = (e: BeforeUnloadEvent) => { if (!stopped.current && latest.current !== saved.current) { flush(); e.preventDefault(); } };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [active, flush]);

  // Leaving through a link inside the site: send what has not been saved yet.
  useEffect(() => () => { flush(); }, [flush]);

  return {
    state, savedAt,
    stop: async () => { stopped.current = true; await running.current; },
    resume: () => { stopped.current = false; },
  };
}

export function DraftStatus({ draft }: { draft: DraftState }) {
  const { t, locale } = useT();
  if (draft.state === "error") return <p role="alert" className="text-xs text-red-700">{t("mk.draftFail")}</p>;
  if (draft.state === "saving") return <p className="text-xs text-slate-500">{t("mk.draftSaving")}</p>;
  if (!draft.savedAt) return null;
  return <p className="text-xs text-emerald-700">{t("mk.draftSaved", { at: new Date(draft.savedAt).toLocaleTimeString(dateLocale(locale), { timeZone: "Asia/Ho_Chi_Minh" }) })}</p>;
}
