"use client";
import { dateLocale, contentLang } from "@/i18n/config";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useT } from "@/i18n/client";
import type { PracticalSession, TaskContent, TaskSlot, TaskWork } from "@/lib/exam/practical";
import type { ExamAnswer } from "@/lib/exam/theory";
import { saveAction } from "@/app/thi/actions";
import { AiSandbox } from "./ai-sandbox";
import { requestDefenseAction, savePracticalAction, submitPracticalAction, submitTaskAction, uploadPracticalFileAction } from "../actions";

function fmt(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return (d ? `${d}d ` : "") + (d || h ? `${h}:` : "") + `${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
}
const pick = (o: unknown, lang: "vi" | "en"): string => {
  if (!o) return "";
  if (typeof o === "string") return o;
  const r = o as Record<string, string | undefined>;
  return (lang === "en" ? r.en || r.vi : r.vi || r.en) ?? "";
};
const isProject = (s: TaskSlot) => !!s.component_type?.endsWith("PROJECT_DEFENSE");
const FREE = new Set(["short_response", "extended_response"]);

export function PracticalRunner({ session, slots, serverNow }: { session: PracticalSession; slots: TaskSlot[]; serverNow: number }) {
  const { t, locale } = useT();
  const lang = contentLang(locale);
  const dl = dateLocale(locale);

  const [work, setWork] = useState<Record<number, TaskWork>>(() => Object.fromEntries(slots.map((s) => [s.seq, {
    text: s.submission?.text ?? "", files: s.submission?.files ?? [], ai_log: s.submission?.ai_log ?? "",
  }])));
  const [closed, setClosed] = useState<Record<number, string>>(() =>
    Object.fromEntries(slots.filter((s) => s.status === "submitted").map((s) => [s.seq, s.submission?.submitted_at ?? "1"])));
  const [active, setActive] = useState(() => slots.find((s) => s.status !== "submitted")?.seq ?? slots[0]?.seq ?? 1);
  const [declaration, setDeclaration] = useState(!!session.submission?.declaration);
  const [savedAt, setSavedAt] = useState<string | null>(session.submission?.saved_at ?? null);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [submitting, startSubmit] = useTransition();
  const [mcq, setMcq] = useState<Record<string, string[]>>(() =>
    Object.fromEntries(session.mcq.map((i) => [i.item_id, i.answer && "selected" in i.answer ? i.answer.selected : []])));
  const [texts, setTexts] = useState<Record<string, string>>(() =>
    Object.fromEntries(session.mcq.map((i) => [i.item_id, i.answer && "text" in i.answer ? i.answer.text : ""])));

  const dirty = useRef(new Set<number>());
  const latest = useRef(work);
  const closedRef = useRef(closed);
  closedRef.current = closed;

  const skew = useRef(serverNow - Date.now());
  const [now, setNow] = useState(() => Date.now() + skew.current);
  const deadline = new Date(session.deadline).getTime();
  const due = useMemo(() => Object.fromEntries(slots.map((s) => [s.seq, new Date(s.due_at).getTime()])), [slots]);
  const isOpen = useCallback((seq: number) => !closedRef.current[seq] && (due[seq] ?? deadline) > Date.now() + skew.current, [due, deadline]);
  // Part 1 shares the window of the 2-hour tasks; only the L4/L5 project runs longer.
  const part1Due = Math.min(deadline, ...slots.filter((s) => !isProject(s)).map((s) => due[s.seq]));
  const part1Open = part1Due > now;
  const nextDue = slots.filter((s) => !closed[s.seq] && due[s.seq] > now).map((s) => due[s.seq]).sort((a, b) => a - b)[0] ?? deadline;

  const saveSeq = useCallback(async (seq: number) => {
    if (!dirty.current.has(seq) || !isOpen(seq)) return true;
    dirty.current.delete(seq);
    setSaving(true);
    const r = await savePracticalAction(session.session_id, { seq, ...latest.current[seq] });
    setSaving(false);
    if (r.ok) { setSavedAt(r.at); setErr(null); return true; }
    dirty.current.add(seq); setErr(r.error); return false;
  }, [session.session_id, isOpen]);
  const saveAll = useCallback(async () => { for (const seq of Array.from(dirty.current)) await saveSeq(seq); }, [saveSeq]);

  const doSubmit = useCallback((decl: boolean) => {
    startSubmit(async () => {
      const pending = slots.filter((s) => isOpen(s.seq)).map((s) => ({ seq: s.seq, ...latest.current[s.seq] }));
      const r = await submitPracticalAction(session.session_id, decl, pending);
      if (r?.error) setErr(r.error);
    });
  }, [session.session_id, slots, isOpen]);

  const closeTask = useCallback(async (seq: number, auto = false) => {
    const r = await submitTaskAction(session.session_id, { seq, ...latest.current[seq] });
    if (r.ok) { dirty.current.delete(seq); setClosed((c) => ({ ...c, [seq]: r.at })); }
    else if (!auto) setErr(r.error);
  }, [session.session_id]);

  const declRef = useRef(declaration);
  declRef.current = declaration;
  useEffect(() => {
    const autoClosed = new Set<number>();
    const flushed = new Set<number>();
    const id = setInterval(() => {
      const n = Date.now() + skew.current;
      setNow(n);
      // A task whose window has ended is closed so its raters can start; the session itself closes at the overall deadline.
      for (const s of slots) if (!closedRef.current[s.seq] && !autoClosed.has(s.seq) && due[s.seq] <= n && due[s.seq] < deadline) {
        autoClosed.add(s.seq); void closeTask(s.seq, true);
      }
      // Last save just before each window ends, because nothing can be saved after it.
      for (const s of slots) if (!flushed.has(s.seq) && due[s.seq] - n < 5000) { flushed.add(s.seq); void saveSeq(s.seq); }
      if (n >= deadline) { clearInterval(id); doSubmit(declRef.current); }
    }, 1000);
    const autosave = setInterval(() => void saveAll(), 20_000);
    return () => { clearInterval(id); clearInterval(autosave); };
  }, [deadline, due, slots, saveAll, saveSeq, doSubmit, closeTask]);

  const update = (seq: number, patch: Partial<TaskWork>) => {
    dirty.current.add(seq);
    // Written now, not on the next render: a save that follows immediately must already see this change.
    latest.current = { ...latest.current, [seq]: { ...latest.current[seq], ...patch } };
    setWork(latest.current);
  };

  const saveDeclaration = async (v: boolean) => {
    setDeclaration(v);
    const r = await savePracticalAction(session.session_id, { declaration: v });
    if (!r.ok) setErr(r.error);
  };

  const upload = async (seq: number, files: FileList | null) => {
    if (!files?.length) return;
    setUploading(true);
    for (const f of Array.from(files)) {
      const fd = new FormData();
      fd.set("sessionId", session.session_id); fd.set("seq", String(seq)); fd.set("file", f);
      const r = await uploadPracticalFileAction(fd);
      if (r.ok) update(seq, { files: [...latest.current[seq].files, r.path] }); else setErr(r.error);
    }
    setUploading(false);
    void saveSeq(seq);
  };

  const choose = async (itemId: string, key: string, multi: boolean) => {
    if (!part1Open) return;
    const cur = mcq[itemId] ?? [];
    const next = multi ? (cur.includes(key) ? cur.filter((k) => k !== key) : [...cur, key].sort()) : cur[0] === key ? [] : [key];
    setMcq((m) => ({ ...m, [itemId]: next }));
    const answer: ExamAnswer | null = next.length ? { selected: next } : null;
    const r = await saveAction(session.session_id, itemId, answer, false);
    if (!r.ok) setErr(r.error ?? null);
  };

  const saveText = async (itemId: string, max: number) => {
    if (!part1Open) return;
    const v = (texts[itemId] ?? "").trim();
    const r = await saveAction(session.session_id, itemId, v ? { text: v.slice(0, max) } : null, false);
    if (!r.ok) setErr(r.error ?? null);
  };

  const slot = slots.find((s) => s.seq === active) ?? slots[0];
  const w = work[slot.seq];
  const slotOpen = !closed[slot.seq] && due[slot.seq] > now;
  const anyOpen = slots.some((s) => !closed[s.seq] && due[s.seq] > now);
  const projectLater = slots.some((s) => isProject(s) && !closed[s.seq] && due[s.seq] > now) && part1Due <= now + 60_000;
  const total = slots.reduce((a, s) => a + (Number(s.marks) || 0), 0);

  return (
    <div className="space-y-4">
      <div className="sticky top-0 z-10 flex flex-wrap items-center gap-4 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
        <span className="badge">{session.level}</span>
        {session.test_only && <span className="badge !bg-amber-100 !text-amber-800">{t("exam.testOnly")}</span>}
        <span className="text-xs text-slate-500">{saving ? t("prac.saving") : savedAt ? t("prac.saved", { time: new Date(savedAt).toLocaleTimeString(dl) }) : ""}</span>
        <div className="ml-auto flex items-center gap-3">
          <span className="text-xs text-slate-500">{nextDue < deadline ? t("prac.nextDue") : t("prac.timeLeft")}</span>
          <span className={`font-mono text-lg font-semibold ${nextDue - now < 10 * 60_000 ? "text-red-600" : ""}`} role="timer" aria-label={t("prac.timeLeft")}>{fmt(nextDue - now)}</span>
          <button type="button" className="btn-ghost" onClick={() => { slots.forEach((s) => dirty.current.add(s.seq)); void saveAll(); }}>{t("prac.saveNow")}</button>
          <button type="button" className="btn" disabled={submitting}
            onClick={() => {
              if (!declaration) { setErr(t("prac.needDeclaration")); return; }
              if (window.confirm(t(projectLater ? "prac.confirmPartial" : "prac.confirm"))) doSubmit(true);
            }}>
            {submitting ? t("prac.submitting") : t(projectLater ? "prac.submitPartial" : "prac.submit")}
          </button>
        </div>
      </div>
      {err && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}

      {session.mcq.length > 0 && (
        <section className="card space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-semibold">{t("prac.partA")}</h2>
            {!part1Open && <span className="badge !bg-slate-200 !text-slate-700">{t("prac.part1Closed")}</span>}
          </div>
          <p className="text-xs text-slate-500">{t("prac.partALead")}</p>
          {session.mcq.map((it, n) => {
            const stem = typeof it.stem === "string" ? null : it.stem;
            const exhibit = stem ? (lang === "en" ? stem.exhibit_en || stem.exhibit_vi : stem.exhibit_vi || stem.exhibit_en) : null;
            const multi = it.item_type === "multi_select";
            const free = FREE.has(it.item_type ?? "");
            const max = it.item_type === "extended_response" ? 6000 : free ? 2000 : 500;
            const comp = it.component_title ? pick(it.component_title, lang) : it.component;
            return (
              <div key={it.item_id} className="space-y-2 border-t border-slate-100 pt-3 first:border-0 first:pt-0">
                {comp && <span className="badge text-xs">{comp}</span>}
                <p className="whitespace-pre-line text-sm font-medium">{n + 1}. {pick(it.stem, lang)}</p>
                {exhibit && <pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded bg-slate-50 p-3 text-xs">{exhibit}</pre>}
                {multi && <p className="text-xs text-slate-500">{t("prac.multiHint")}</p>}
                {free ? (
                  <>
                    <textarea className={`input text-sm ${it.item_type === "extended_response" ? "min-h-48" : "min-h-24"}`} placeholder={t("prac.freePh")}
                      value={texts[it.item_id] ?? ""} maxLength={max} disabled={!part1Open}
                      onChange={(e) => setTexts((x) => ({ ...x, [it.item_id]: e.target.value }))} onBlur={() => void saveText(it.item_id, max)} />
                    <p className="text-right text-xs text-slate-400">{(texts[it.item_id] ?? "").length}/{max}</p>
                  </>
                ) : it.item_type === "fill_blank" || !it.options?.length ? (
                  <input className="input max-w-md text-sm" placeholder={t("prac.fillPh")} value={texts[it.item_id] ?? ""} maxLength={500} disabled={!part1Open}
                    onChange={(e) => setTexts((x) => ({ ...x, [it.item_id]: e.target.value }))} onBlur={() => void saveText(it.item_id, 500)} />
                ) : (
                  <div className="grid gap-2 sm:grid-cols-2">
                    {it.options.map((o) => {
                      const on = mcq[it.item_id]?.includes(o.key);
                      return (
                        <button key={o.key} type="button" disabled={!part1Open} onClick={() => void choose(it.item_id, o.key, multi)}
                          className={`rounded-lg border px-3 py-2 text-left text-sm ${on ? "border-[var(--brand)] bg-[var(--brand-soft)]" : "border-slate-200"}`}>
                          <b>{o.key}.</b> {pick(o.text, lang)}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </section>
      )}

      <div className="flex flex-wrap items-baseline justify-between gap-2 pt-2">
        <h2 className="text-lg font-bold">{t("prac.partB")}</h2>
        {total > 0 && <span className="text-xs text-slate-500">{t("prac.tasksTotal", { n: slots.length, marks: total })}</span>}
      </div>
      {slots.length > 1 && (
        <div role="tablist" className="flex flex-wrap gap-2">
          {slots.map((s) => {
            const done = !!closed[s.seq];
            const late = !done && due[s.seq] <= now;
            return (
              <button key={s.seq} type="button" role="tab" aria-selected={s.seq === slot.seq} onClick={() => { void saveSeq(active); setActive(s.seq); }}
                className={`rounded-lg border px-3 py-2 text-left text-sm ${s.seq === slot.seq ? "border-[var(--brand)] bg-[var(--brand-soft)]" : "border-slate-200 bg-white"}`}>
                <span className="font-semibold">{t("prac.taskN", { n: s.seq })}</span>
                {s.component_title && <span className="ml-1 text-xs text-slate-500">· {pick(s.component_title, lang)}</span>}
                <span className="ml-2 text-xs">{done ? `✓ ${t("prac.taskDone")}` : late ? t("prac.taskLate") : s.marks ? t("prac.marks", { n: s.marks }) : ""}</span>
              </button>
            );
          })}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[1fr_1fr]">
        <div className="space-y-4">
          <TaskBrief task={slot.task ?? session.task} lang={lang} />
          {isProject(slot) && <DefensePanel sessionId={session.session_id} slot={slot} onError={setErr} />}
        </div>

        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
            {slot.marks ? <span className="badge">{t("prac.marks", { n: slot.marks })}</span> : null}
            <span>{t("prac.dueAt", { time: new Date(slot.due_at).toLocaleString(dl) })}</span>
            {slotOpen && <span className="font-mono">({fmt(due[slot.seq] - now)})</span>}
          </div>
          {!slotOpen && (
            <p className="rounded-lg bg-slate-100 px-3 py-2 text-sm text-slate-700">
              {closed[slot.seq] ? t("prac.taskSubmittedNote") : t("prac.taskLateNote")}
            </p>
          )}
          <div className="card space-y-2">
            <label className="block text-sm font-semibold" htmlFor={`answer-${slot.seq}`}>{t("prac.answer")}</label>
            <textarea id={`answer-${slot.seq}`} className="input min-h-72 font-mono text-sm" placeholder={t("prac.answerPh")} value={w.text} readOnly={!slotOpen}
              onChange={(e) => update(slot.seq, { text: e.target.value })} onBlur={() => void saveSeq(slot.seq)} />
          </div>
          <div className="card space-y-2 text-sm">
            <p className="font-semibold">{t("prac.files")}</p>
            <ul className="space-y-1">
              {w.files.map((f) => (
                <li key={f} className="flex items-center gap-2"><span className="truncate">{f.split("/").pop()?.replace(/^\d+-/, "")}</span>
                  {slotOpen && <button type="button" className="text-xs text-red-600" aria-label={t("prac.removeFile")}
                    onClick={() => { update(slot.seq, { files: w.files.filter((x) => x !== f) }); void saveSeq(slot.seq); }}>✕</button>}</li>
              ))}
            </ul>
            {slotOpen && (
              <label className="btn-ghost inline-flex cursor-pointer">
                {uploading ? t("prac.uploading") : t("prac.upload")}
                <input type="file" multiple className="sr-only" disabled={uploading} onChange={(e) => void upload(slot.seq, e.target.files)} />
              </label>
            )}
            <p className="text-xs text-slate-500">{t(isProject(slot) ? "prac.fileHintProject" : "prac.fileHint")}</p>
          </div>
          {anyOpen && (
            <AiSandbox sessionId={session.session_id} onExchange={(q, a) => {
              const target = slotOpen ? slot.seq : slots.find((s) => isOpen(s.seq))?.seq;
              if (target == null) return;
              const stamp = new Date().toLocaleTimeString(dl, { hour: "2-digit", minute: "2-digit" });
              const entry = `[${stamp} · ${t("prac.sbAi")}]\n> ${q.replace(/\n/g, "\n> ")}\n${a.length > 600 ? `${a.slice(0, 600)}…` : a}\n`;
              const cur = latest.current[target].ai_log;
              update(target, { ai_log: (cur ? `${cur}\n` : "") + entry });
            }} />
          )}
          <div className="card space-y-2">
            <label className="block text-sm font-semibold" htmlFor={`ailog-${slot.seq}`}>{t("prac.aiLog")}</label>
            <textarea id={`ailog-${slot.seq}`} className="input min-h-32 text-sm" placeholder={t("prac.aiLogPh")} value={w.ai_log} readOnly={!slotOpen}
              onChange={(e) => update(slot.seq, { ai_log: e.target.value })} onBlur={() => void saveSeq(slot.seq)} />
          </div>
          {slots.length > 1 && slotOpen && (
            <button type="button" className="btn-ghost w-full" onClick={() => { if (window.confirm(t("prac.confirmTask"))) void closeTask(slot.seq); }}>
              {t("prac.submitTask", { n: slot.seq })}
            </button>
          )}
        </div>
      </div>

      <div className="card">
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-1" checked={declaration} onChange={(e) => void saveDeclaration(e.target.checked)} />
          <span>{t("prac.declaration")}</span>
        </label>
      </div>
    </div>
  );
}

function TaskBrief({ task, lang }: { task: TaskContent; lang: "vi" | "en" }) {
  const { t } = useT();
  const deliverables = Array.isArray(task.deliverables) ? (task.deliverables as unknown[]).map((d) => pick(d, lang) || JSON.stringify(d)) : [];
  return (
    <article className="card space-y-3 text-sm">
      <h1 className="text-lg font-bold">{lang === "en" ? task.title_en || task.title_vi : task.title_vi || task.title_en}</h1>
      <Section title={t("prac.scenario")} body={lang === "en" ? task.scenario_en || task.scenario_vi : task.scenario_vi || task.scenario_en} />
      <Section title={t("prac.expected")} body={task.expected_outputs} />
      {deliverables.length > 0 && <div><p className="font-semibold">{t("prac.deliverables")}</p><ul className="list-disc pl-5">{deliverables.map((d, i) => <li key={i}>{d}</li>)}</ul></div>}
      {task.permitted_ai_tools?.length ? <p><b>{t("prac.allowedTools")}:</b> {task.permitted_ai_tools.join(", ")}</p> : null}
      <Section title={t("prac.prohibited")} body={task.prohibited_actions} />
      {task.input_materials_ref && <p><b>{t("prac.materials")}:</b> {task.input_materials_ref}</p>}
    </article>
  );
}

/** L4/L5 project: the candidate proposes a time for the live video defense; exam staff confirm it and send the meeting link. */
function DefensePanel({ sessionId, slot, onError }: { sessionId: string; slot: TaskSlot; onError: (e: string) => void }) {
  const { t, locale } = useT();
  const [status, setStatus] = useState(slot.defense?.status ?? null);
  const [when, setWhen] = useState("");
  const [busy, setBusy] = useState(false);
  const d = slot.defense;
  const dl = dateLocale(locale);
  return (
    <section className="card space-y-2 text-sm">
      <h2 className="font-semibold">{t("prac.dfTitle")}</h2>
      <p className="text-slate-600">{t("prac.dfLead")}</p>
      {d?.scheduled_at && (status === "scheduled" || status === "held") ? (
        <p>
          {t("prac.dfScheduled", { time: new Date(d.scheduled_at).toLocaleString(dl) })}
          {d.meeting_url && /^https:\/\//.test(d.meeting_url) && <> · <a className="text-[var(--brand)] underline" href={d.meeting_url} target="_blank" rel="noreferrer">{t("prac.dfJoin")}</a></>}
        </p>
      ) : (
        <>
          {status === "requested" && <p className="text-emerald-700">{t("prac.dfRequested")}</p>}
          <div className="flex flex-wrap items-end gap-2">
            <label className="text-xs">{t("prac.dfPreferred")}
              <input type="datetime-local" className="input mt-1" value={when} onChange={(e) => setWhen(e.target.value)} />
            </label>
            <button type="button" className="btn-ghost" disabled={!when || busy} onClick={async () => {
              setBusy(true);
              const r = await requestDefenseAction(sessionId, slot.seq, new Date(when).toISOString());
              setBusy(false);
              if (r.ok) setStatus(r.status); else onError(r.error);
            }}>{status === "requested" ? t("prac.dfChange") : t("prac.dfRequest")}</button>
          </div>
        </>
      )}
    </section>
  );
}

function Section({ title, body }: { title: string; body: string | null | undefined }) {
  if (!body) return null;
  return <div><p className="font-semibold">{title}</p><p className="whitespace-pre-line text-slate-700">{body}</p></div>;
}
