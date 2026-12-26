"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useExamClock } from "@/components/exam-clock";
import { ConnectionNotice, SaveStatus } from "@/components/save-status";
import type { MessageKey } from "@/i18n/config";
import { useT } from "@/i18n/client";
import { postJson, readStored } from "@/lib/exam/outbox";
import { useOutbox } from "@/lib/exam/use-outbox";
import type { Room, RoomAnswer, RoomFile, RoomTask } from "@/lib/nls/types";
import { askAiAction } from "../actions";

type Work = { answer: RoomAnswer; files: RoomFile[] };
const clockText = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map((x) => String(x).padStart(2, "0")).join(":");
};

/** Practical part: one card per task, saved as the candidate types, handed in together. */
export function TaskRunner({ room, api }: { room: Room; api: string }) {
  const { t } = useT();
  const clock = useExamClock();
  const id = room.session_id;
  const store = `${id}:tasks`;
  const [work, setWork] = useState<Record<string, Work>>(() => {
    const unsent = readStored<Work>(store);
    return Object.fromEntries(room.tasks.map((x) => [x.id, unsent[x.id] ?? { answer: { text: "", links: "", ai_use: "", ...x.answer }, files: x.files ?? [] }]));
  });
  const { box, state } = useOutbox<Work>(store, `${api}/${id}/luu-bai`, { onServerTime: clock.sync });
  const deadline = new Date(room.practical_deadline!).getTime();
  const [left, setLeft] = useState(() => deadline - clock.now());
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const change = (taskId: string, next: Work, wait: number) => {
    setWork((w) => ({ ...w, [taskId]: next }));
    box.put(taskId, next, wait);
  };

  const running = useRef(false);
  const submit = useCallback(async (auto: boolean) => {
    if (running.current) return;
    running.current = true;
    setBusy(true); setErr(null);
    for (let n = 0; auto || n < 3; n++) {
      if (n) await new Promise((r) => setTimeout(r, Math.min(10_000, 1000 * 2 ** Math.min(n, 4))));
      const open = deadline > clock.now();
      if (!(await box.drain(open ? 12_000 : 3_000)) && open) { setErr(t("room.submitWaiting", { n: box.size })); continue; }
      const r = await postJson<{ ok: boolean; next?: string; error?: string }>(`${api}/${id}/nop`, { part: "practical" }, 60_000).catch(() => null);
      if (r?.ok && r.next) { box.clear(); window.location.assign(r.next); return; }
      setErr(r?.error ?? t("room.submitOffline"));
      if (r && !auto) break; // the server answered: the candidate has something to complete
    }
    running.current = false;
    setBusy(false);
  }, [api, id, box, clock, deadline, t]);

  useEffect(() => {
    const timer = setInterval(() => {
      const l = deadline - clock.now();
      setLeft(l);
      if (l <= 0) void submit(true);
    }, 500);
    return () => clearInterval(timer);
  }, [deadline, clock, submit]);

  return (
    <div className="space-y-4">
      <div className="sticky top-0 z-10 flex flex-wrap items-center gap-4 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
        <span className="badge">{room.population}</span>
        <SaveStatus state={state} />
        <span className={`ml-auto font-mono text-lg font-semibold ${left < 300_000 ? "text-red-600" : ""}`} role="timer" aria-label={t("exam.timeLeft")}>{clockText(left)}</span>
        <button type="button" className="btn" disabled={busy} onClick={() => { if (window.confirm(t("nl.handInAsk"))) void submit(false); }}>{t(busy ? "exam.submitting" : "nl.handIn")}</button>
        {err && <p role="alert" className="w-full rounded-lg bg-red-50 px-4 py-2 text-sm text-red-700">{err}</p>}
      </div>
      <ConnectionNotice state={state} />
      {room.tasks.map((x) => (
        <TaskCard key={x.id} task={x} work={work[x.id]} disabled={left <= 0 || busy} upload={`${api}/${id}/tep`} onChange={(next, wait = 0) => change(x.id, next, wait)} />
      ))}
    </div>
  );
}

function TaskCard({ task, work, disabled, upload, onChange }: { task: RoomTask; work: Work; disabled: boolean; upload: string; onChange: (w: Work, wait?: number) => void }) {
  const { t } = useT();
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const latest = useRef(work);
  useEffect(() => { latest.current = work; }, [work]);
  const set = (k: keyof RoomAnswer, v: string) => onChange({ ...work, answer: { ...work.answer, [k]: v } }, 1500);

  const attach = async (file: File) => {
    setSending(true); setErr(null);
    const fd = new FormData();
    fd.set("seq", String(task.position)); fd.set("file", file);
    const r = await fetch(upload, { method: "POST", body: fd, signal: AbortSignal.timeout(120_000) }).then((x) => x.json() as Promise<{ ok?: boolean; path?: string; error?: string }>).catch(() => null);
    setSending(false);
    if (r?.ok && r.path) onChange({ ...latest.current, files: [...latest.current.files, { path: r.path, name: file.name.slice(0, 200) }] });
    else setErr(r?.error ?? t("room.submitOffline"));
  };

  return (
    <article className="card space-y-4 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-auto text-lg font-semibold">{t("nl.task", { n: task.position })}: {task.title}</h2>
        <span className="badge">{task.level}</span>
        <span className={`badge ${task.ai_mode === "AI_CLOSED" ? "!bg-red-100 !text-red-800" : "!bg-emerald-100 !text-emerald-800"}`}>{t(`nl.ai.${task.ai_mode}` as MessageKey)}</span>
      </div>
      <p className="rounded-lg bg-slate-50 px-3 py-2 text-slate-700">{t(`nl.aiHint.${task.ai_mode}` as MessageKey)}</p>
      <p className="whitespace-pre-line text-base leading-relaxed">{task.scenario}</p>
      <div><p className="font-semibold">{t("nl.outputs")}</p><p className="whitespace-pre-line">{task.outputs}</p></div>
      <details><summary className="cursor-pointer font-semibold">{t("nl.rubric")}</summary><ul className="mt-1 list-disc pl-5">{task.rubric.map((c) => <li key={c.title}>{c.title} ({c.max})</li>)}</ul></details>
      {task.ai_mode === "AI_PROVIDED" && <Assistant task={task} disabled={disabled} />}
      <label className="block font-medium">{t("nl.answer")}
        <textarea className="input mt-1 min-h-48 font-normal" maxLength={40_000} value={work.answer.text} disabled={disabled} onChange={(e) => set("text", e.target.value)} />
      </label>
      <label className="block font-medium">{t("nl.links")}
        <textarea className="input mt-1 font-normal" rows={2} maxLength={4000} value={work.answer.links} disabled={disabled} onChange={(e) => set("links", e.target.value)} />
      </label>
      {(task.ai_mode === "AI_OPEN" || task.ai_mode === "ARTIFACT") && (
        <label className="block font-medium">{t("nl.aiUse")}
          <textarea className="input mt-1 font-normal" rows={3} maxLength={4000} placeholder={t("nl.aiUsePh")} value={work.answer.ai_use} disabled={disabled} onChange={(e) => set("ai_use", e.target.value)} />
        </label>
      )}
      <div className="space-y-2">
        <label className="block font-medium">{t("nl.files")}
          <input type="file" className="mt-1 block font-normal" disabled={disabled || sending || work.files.length >= 10}
            onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void attach(f); }} />
        </label>
        <p className="text-xs text-slate-500">{sending ? t("desk.working") : t("prac.fileHint")}</p>
        {err && <p className="text-red-700">{err}</p>}
        <ul className="space-y-1">{work.files.map((f) => (
          <li key={f.path} className="flex items-center gap-3"><span className="truncate">{f.name}</span>
            <button type="button" className="text-red-700 underline" disabled={disabled} onClick={() => onChange({ ...work, files: work.files.filter((x) => x !== f) })}>{t("nl.removeFile")}</button></li>
        ))}</ul>
      </div>
    </article>
  );
}

function Assistant({ task, disabled }: { task: RoomTask; disabled: boolean }) {
  const { t } = useT();
  const [chat, setChat] = useState(task.chat);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [left, setLeft] = useState<number | null>(null);
  const send = async () => {
    const prompt = input.trim();
    if (!prompt || busy) return;
    setBusy(true); setErr(null);
    const r = await askAiAction(task.id, prompt).catch(() => ({ error: t("room.sandboxOffline") }) as Awaited<ReturnType<typeof askAiAction>>);
    setBusy(false);
    if (r.text === undefined) { setErr(r.error ?? t("prac.sbError")); return; }
    setChat((c) => [...c, { prompt, reply: r.text! }]); setInput(""); setLeft(r.left ?? null);
  };
  return (
    <section className="space-y-3 rounded-xl border border-slate-200 p-4">
      <div className="flex justify-between gap-2"><h3 className="font-semibold">{t("nl.assistant")}</h3>{left != null && <span className="text-xs text-slate-500">{t("prac.sbLeft", { n: left })}</span>}</div>
      <p className="text-xs text-slate-500">{t("nl.assistantNote")}</p>
      <div className="max-h-96 space-y-3 overflow-y-auto" aria-live="polite">
        {chat.map((c, i) => (
          <div key={i} className="space-y-2">
            <p className="ml-8 whitespace-pre-wrap rounded-lg bg-[var(--brand-soft)] px-3 py-2">{c.prompt}</p>
            <p className="mr-8 whitespace-pre-wrap rounded-lg bg-slate-50 px-3 py-2">{c.reply}</p>
          </div>
        ))}
        {busy && <p className="text-slate-400">{t("prac.sbThinking")}</p>}
      </div>
      {err && <p className="text-red-700">{err}</p>}
      <div className="flex gap-2">
        <textarea className="input min-h-16 flex-1" maxLength={6000} placeholder={t("prac.sbPh")} aria-label={t("nl.assistant")} value={input} disabled={disabled} onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(); } }} />
        <button type="button" className="btn self-end" disabled={disabled || busy || !input.trim()} onClick={() => void send()}>{t("prac.sbSend")}</button>
      </div>
    </section>
  );
}
