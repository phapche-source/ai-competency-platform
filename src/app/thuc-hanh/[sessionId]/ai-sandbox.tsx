"use client";
import { useRef, useState } from "react";
import { useT } from "@/i18n/client";
import { sandboxAction } from "../sandbox-actions";

type Turn = { role: "user" | "assistant"; content: string };

/** Built-in AI assistant for the practical exam. Every exchange is added to the AI usage log. */
export function AiSandbox({ sessionId, onExchange }: { sessionId: string; onExchange: (prompt: string, reply: string) => void }) {
  const { t } = useT();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [left, setLeft] = useState<number | null>(null);
  const end = useRef<HTMLDivElement>(null);

  const send = async () => {
    const q = input.trim();
    if (!q || busy) return;
    const history: Turn[] = [...turns, { role: "user" as const, content: q }].slice(-20);
    setTurns(history); setInput(""); setBusy(true); setErr(null);
    const r = await sandboxAction(sessionId, history).catch(() => ({ ok: false as const, error: t("room.sandboxOffline") }));
    setBusy(false);
    if (r.ok) {
      setTurns([...history, { role: "assistant", content: r.text }]);
      setLeft(r.left);
      onExchange(q, r.text);
    } else {
      setErr(r.error);
      setTurns(turns);
      setInput(q);
    }
    setTimeout(() => end.current?.scrollIntoView({ block: "nearest" }), 50);
  };

  return (
    <section className="card space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-semibold">{t("prac.sbTitle")}</h2>
        {left != null && <span className="text-xs text-slate-500">{t("prac.sbLeft", { n: left })}</span>}
      </div>
      <p className="text-xs text-slate-500">{t("prac.sbLead")}</p>
      <div className="max-h-96 space-y-3 overflow-y-auto rounded-lg bg-slate-50 p-3 text-sm">
        {!turns.length && <p className="text-slate-400">{t("prac.sbEmpty")}</p>}
        {turns.map((m, i) => (
          <div key={i} className={m.role === "user" ? "ml-8 rounded-lg bg-[var(--brand-soft)] px-3 py-2" : "mr-8 whitespace-pre-wrap rounded-lg bg-white px-3 py-2 shadow-sm"}>
            <span className="mb-1 block text-xs font-semibold text-slate-500">{m.role === "user" ? t("prac.sbYou") : t("prac.sbAi")}</span>
            <span className="whitespace-pre-wrap">{m.content}</span>
          </div>
        ))}
        {busy && <p className="text-slate-400">{t("prac.sbThinking")}</p>}
        <div ref={end} />
      </div>
      {err && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}
      <div className="flex gap-2">
        <textarea className="input min-h-16 flex-1 text-sm" placeholder={t("prac.sbPh")} value={input} onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(); } }} />
        <button type="button" className="btn self-end" disabled={busy || !input.trim()} onClick={() => void send()}>{t("prac.sbSend")}</button>
      </div>
    </section>
  );
}
