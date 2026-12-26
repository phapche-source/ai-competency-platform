"use client";
import { dateLocale, contentLang } from "@/i18n/config";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useT } from "@/i18n/client";
import type { PracticalSession, TaskContent, TaskSlot, TaskWork } from "@/lib/exam/practical";
import type { ExamAnswer } from "@/lib/exam/theory";
import { sandboxAllowed } from "@/lib/exam/room";
import { postJson, readStored, storedAt } from "@/lib/exam/outbox";
import { useOutbox } from "@/lib/exam/use-outbox";
import { useExamClock } from "@/components/exam-clock";
import { ConnectionNotice, SaveStatus } from "@/components/save-status";
import { OfflinePack, ReadAloud, useRoom } from "@/components/exam-room";
import { Milestones } from "./milestones";
import { AiSandbox } from "./ai-sandbox";
import { requestDefenseAction } from "../actions";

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
const TYPING_MS = 2500;
const partKey = (id: string) => `aivac-part:${id}`;

type Change = { answer: ExamAnswer | null; flagged: boolean };
type TaskChange = { seq?: number; declaration?: boolean } & Partial<TaskWork>;
type Reply = { ok: boolean; at?: string; next?: string; path?: string; outcome?: string; error?: string };

export function PracticalRunner({ session, slots }: { session: PracticalSession; slots: TaskSlot[] }) {
  const { t, locale } = useT();
  const clock = useExamClock();
  const lang = contentLang(locale);
  const dl = dateLocale(locale);
  const id = session.session_id;

  // Work the server has not confirmed yet (after a reload or a lost connection) wins over the saved version.
  const [unsent] = useState(() => ({ answers: readStored<Change>(id), tasks: readStored<TaskChange>(`${id}:tasks`) }));
  const [work, setWork] = useState<Record<number, TaskWork>>(() => Object.fromEntries(slots.map((s) => {
    const u = s.status === "submitted" ? undefined : unsent.tasks[`task-${s.seq}`];
    return [s.seq, {
      text: u?.text ?? s.submission?.text ?? "", files: u?.files ?? s.submission?.files ?? [], ai_log: u?.ai_log ?? s.submission?.ai_log ?? "",
    }];
  })));
  const [closed, setClosed] = useState<Record<number, string>>(() =>
    Object.fromEntries(slots.filter((s) => s.status === "submitted").map((s) => [s.seq, s.submission?.submitted_at ?? "1"])));
  const [active, setActive] = useState(() => slots.find((s) => s.status !== "submitted")?.seq ?? slots[0]?.seq ?? 1);
  const [declaration, setDeclaration] = useState(unsent.tasks.declaration?.declaration ?? !!session.submission?.declaration);
  const [err, setErr] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [asking, setAsking] = useState(false);
  // Each part is its own screen; a reload comes back to the one that was open.
  const [part, setPart] = useState<1 | 2>(() => {
    if (!session.mcq.length) return 2;
    try { return sessionStorage.getItem(partKey(id)) === "2" ? 2 : 1; } catch { return 1; }
  });
  const openPart = (p: 1 | 2) => {
    setPart(p);
    try { sessionStorage.setItem(partKey(id), String(p)); } catch { /* storage blocked */ }
    window.scrollTo(0, 0);
  };
  const [mcq, setMcq] = useState<Record<string, string[]>>(() => Object.fromEntries(session.mcq.map((i) => {
    const a = unsent.answers[i.item_id] ? unsent.answers[i.item_id].answer : i.answer;
    return [i.item_id, a && "selected" in a ? a.selected : []];
  })));
  const [texts, setTexts] = useState<Record<string, string>>(() => Object.fromEntries(session.mcq.map((i) => {
    const a = unsent.answers[i.item_id] ? unsent.answers[i.item_id].answer : i.answer;
    return [i.item_id, a && "text" in a ? a.text : ""];
  })));

  const { box: part1, state: part1State } = useOutbox<Change>(id, `/api/thi/${id}/luu`, { onServerTime: clock.sync });
  const { box: tasks, state: tasksState } = useOutbox<TaskChange>(`${id}:tasks`, `/api/thuc-hanh/${id}/luu`, { onServerTime: clock.sync });
  const rank = { auth: 5, offline: 4, error: 3, saving: 2, saved: 1, idle: 0 } as const;
  const worst = rank[part1State.status] > rank[tasksState.status] ? part1State : tasksState;
  const save = { ...worst, pending: part1State.pending + tasksState.pending };

  const latest = useRef(work);
  const closedRef = useRef(closed);
  useEffect(() => { closedRef.current = closed; }, [closed]);

  const room = useRoom();
  const deadline = new Date(room?.state?.deadline ?? session.deadline).getTime();
  const paused = !!room?.state?.paused_at;
  const refresh = room?.refresh;
  const dueNow = room?.state?.due;
  const [now, setNow] = useState(() => clock.now());
  const due = useMemo(() => Object.fromEntries(slots.map((s) => [s.seq, new Date(dueNow?.[s.seq] ?? s.due_at).getTime()])), [slots, dueNow]);
  const isOpen = useCallback((seq: number) => !closedRef.current[seq] && (due[seq] ?? deadline) > clock.now(), [due, deadline, clock]);
  // Part 1 shares the window of the 2-hour tasks; only the L4/L5 project runs longer.
  const part1Due = Math.min(deadline, ...slots.filter((s) => !isProject(s)).map((s) => due[s.seq]));
  const part1Open = part1Due > now;
  const nextDue = slots.filter((s) => !closed[s.seq] && due[s.seq] > now).map((s) => due[s.seq]).sort((a, b) => a - b)[0] ?? deadline;

  const saveAll = useCallback(() => Promise.all([part1.flushAll(), tasks.flushAll()]), [part1, tasks]);

  /** Everything unsent first, then the submit. At the deadline it keeps trying; after a click it gives up and says so. */
  const busy = useRef(false);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const doSubmit = useCallback(async (decl: boolean, auto: boolean) => {
    if (busy.current) return;
    busy.current = true;
    setSubmitting(true); setErr(null);
    for (let n = 0; alive.current && (auto || n < 3); n++) {
      if (auto) {
        // Time may have been added, or the exam paused, since the last answer from the server.
        const s = await refresh?.();
        if (s?.status === "in_progress" && s.deadline && (s.paused_at || new Date(s.deadline).getTime() > clock.now() + 1500)) { setErr(null); break; }
      }
      if (n) await new Promise((r) => setTimeout(r, Math.min(10_000, 1000 * 2 ** Math.min(n, 4)) * (0.7 + Math.random() * 0.6)));
      const open = deadline > clock.now();
      const sent = (await Promise.all([part1.drain(open ? 12_000 : 3_000), tasks.drain(open ? 12_000 : 3_000)])).every(Boolean);
      if (!sent && open) { setErr(t("room.submitWaiting", { n: part1.size + tasks.size })); continue; }
      const r = await postJson<Reply>(`/api/thuc-hanh/${id}/nop`, { declaration: decl }, 60_000).catch((): Reply => ({ ok: false, error: t("room.submitOffline") }));
      if (r.ok && r.next) {
        part1.clear(); tasks.clear();
        window.location.assign(r.next);
        return;
      }
      setErr(r.error ?? t("exam.errSubmit"));
      if (r.outcome === "drop") break;
    }
    busy.current = false;
    if (alive.current) setSubmitting(false);
  }, [id, deadline, clock, part1, tasks, refresh, t]);

  const closeTask = useCallback(async (seq: number, auto = false) => {
    if (!auto && !(await tasks.drain(12_000))) { setErr(t("room.submitWaiting", { n: tasks.size })); return; }
    const r = await postJson<Reply>(`/api/thuc-hanh/${id}/nop`, { seq }, 60_000).catch((): Reply => ({ ok: false, error: t("room.submitOffline") }));
    if (r.ok) setClosed((c) => ({ ...c, [seq]: r.at ?? "1" }));
    else if (!auto) setErr(r.error ?? t("exam.errSubmit"));
  }, [id, tasks, t]);

  const declRef = useRef(declaration);
  useEffect(() => { declRef.current = declaration; }, [declaration]);
  useEffect(() => {
    if (paused) return; // the clock stands still on screen and on the server
    const autoClosed = new Set<number>();
    const flushed = new Set<number>();
    const timer = setInterval(() => {
      const n = clock.now();
      setNow(n);
      // A task whose window has ended is closed so its raters can start; the session itself closes at the overall deadline.
      for (const s of slots) if (!closedRef.current[s.seq] && !autoClosed.has(s.seq) && due[s.seq] <= n && due[s.seq] < deadline) {
        autoClosed.add(s.seq);
        void (async () => {
          const r = await refresh?.(); // unless time was added a moment ago
          if (!r?.paused_at && new Date(r?.due?.[s.seq] ?? 0).getTime() <= clock.now() + 1500) void closeTask(s.seq, true);
        })();
      }
      // Last save just before each window ends, because nothing can be saved after it.
      for (const s of slots) if (!flushed.has(s.seq) && due[s.seq] - n < 5000) { flushed.add(s.seq); void saveAll(); }
      if (n >= deadline && !busy.current) void doSubmit(declRef.current, true);
    }, 1000);
    return () => clearInterval(timer);
  }, [deadline, due, slots, clock, saveAll, doSubmit, closeTask, paused, refresh]);

  // When each part was last changed, for the file the candidate can hand over if the network never returns.
  const given = useRef(new Map<string, number>());
  const setWorkFile = room?.setWork;
  useEffect(() => {
    for (const k of Object.keys(unsent.answers)) if (!given.current.has(k)) given.current.set(k, storedAt(id));
    for (const v of Object.values(unsent.tasks)) if (v.seq && !given.current.has(`task-${v.seq}`)) given.current.set(`task-${v.seq}`, storedAt(`${id}:tasks`));
    setWorkFile?.(() => {
      const at = (k: string) => new Date(given.current.get(k) ?? 0).toISOString();
      return {
        items: session.mcq.filter((i) => given.current.has(i.item_id)).map((i) => ({
          id: i.item_id, flagged: false, at: at(i.item_id),
          answer: mcq[i.item_id]?.length ? { selected: mcq[i.item_id] } : texts[i.item_id]?.trim() ? { text: texts[i.item_id] } : null,
        })),
        tasks: slots.filter((s) => given.current.has(`task-${s.seq}`)).map((s) => ({ seq: s.seq, text: latest.current[s.seq].text, ai_log: latest.current[s.seq].ai_log, at: at(`task-${s.seq}`) })),
      };
    });
  }, [setWorkFile, id, unsent, session.mcq, mcq, texts, slots]);

  const update = (seq: number, patch: Partial<TaskWork>, delay = TYPING_MS) => {
    if (!isOpen(seq)) return;
    // Written now, not on the next render: two changes in a row must both be kept.
    latest.current = { ...latest.current, [seq]: { ...latest.current[seq], ...patch } };
    setWork(latest.current);
    given.current.set(`task-${seq}`, clock.now());
    tasks.put(`task-${seq}`, { seq, ...latest.current[seq] }, delay);
  };

  const saveDeclaration = (v: boolean) => {
    setDeclaration(v);
    tasks.put("declaration", { declaration: v });
  };

  const upload = async (seq: number, files: FileList | null) => {
    if (!files?.length) return;
    setUploading(true); setErr(null);
    for (const f of Array.from(files)) {
      const fd = new FormData();
      fd.set("seq", String(seq)); fd.set("file", f);
      try {
        const res = await fetch(`/api/thuc-hanh/${id}/tep`, { method: "POST", body: fd, signal: AbortSignal.timeout(180_000) });
        const r = (await res.json()) as Reply;
        if (r.ok && r.path) update(seq, { files: [...latest.current[seq].files, r.path] }, 0);
        else setErr(r.error ?? t("room.uploadFailed", { name: f.name }));
      } catch {
        setErr(t("room.uploadFailed", { name: f.name }));
      }
    }
    setUploading(false);
  };

  const choose = (itemId: string, key: string, multi: boolean) => {
    if (!part1Open) return;
    const cur = mcq[itemId] ?? [];
    const next = multi ? (cur.includes(key) ? cur.filter((k) => k !== key) : [...cur, key].sort()) : [key]; // tapping the same choice again must not clear it
    setMcq((m) => ({ ...m, [itemId]: next }));
    given.current.set(itemId, clock.now());
    part1.put(itemId, { answer: next.length ? { selected: next } : null, flagged: false });
  };

  const typeText = (itemId: string, value: string) => {
    if (!part1Open) return;
    setTexts((x) => ({ ...x, [itemId]: value }));
    given.current.set(itemId, clock.now());
    part1.put(itemId, { answer: value.trim() ? { text: value } : null, flagged: false }, TYPING_MS);
  };

  const slot = slots.find((s) => s.seq === active) ?? slots[0];
  const w = work[slot.seq];
  const slotOpen = !closed[slot.seq] && due[slot.seq] > now;
  const anyOpen = slots.some((s) => !closed[s.seq] && due[s.seq] > now);
  const projectLater = slots.some((s) => isProject(s) && !closed[s.seq] && due[s.seq] > now) && part1Due <= now + 60_000;
  const answered = session.mcq.filter((i) => mcq[i.item_id]?.length || texts[i.item_id]?.trim()).length;
  const empty = slots.filter((s) => !closed[s.seq] && !work[s.seq].text.trim() && !work[s.seq].files.length);
  const total = slots.reduce((a, s) => a + (Number(s.marks) || 0), 0);

  return (
    <div className="space-y-4">
      <div className="sticky top-0 z-10 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
        <span className="badge">{session.level}</span>
        {session.test_only && <span className="badge !bg-amber-100 !text-amber-800">{t("exam.testOnly")}</span>}
        <SaveStatus state={save} />
        <div className="ml-auto flex items-center gap-3">
          <span className="hidden text-xs text-slate-500 sm:inline">{nextDue < deadline ? t("prac.nextDue") : t("prac.timeLeft")}</span>
          <span className={`font-mono text-lg font-semibold ${nextDue - now < 10 * 60_000 ? "text-red-600" : ""}`} role="timer" aria-label={t("prac.timeLeft")}>{fmt(nextDue - now)}</span>
          <button type="button" className="btn-ghost" onClick={() => void saveAll()}>{t("prac.saveNow")}</button>
          <button type="button" className="btn" disabled={submitting}
            onClick={() => { setErr(null); setAsking(true); }}>
            {submitting ? t("prac.submitting") : t(projectLater ? "prac.submitPartial" : "exam.submit")}
          </button>
        </div>
        {session.mcq.length > 0 && (
          <div role="tablist" aria-label={t("prac.title")} className="grid w-full grid-cols-2 gap-2">
            {([1, 2] as const).map((p) => (
              <button key={p} type="button" role="tab" aria-selected={part === p} onClick={() => openPart(p)}
                className={`rounded-lg border px-3 py-2 text-left text-xs font-semibold sm:text-sm ${part === p ? "border-[var(--brand)] bg-[var(--brand-soft)]" : "border-slate-200 bg-white"}`}>
                {t(p === 1 ? "prac.partA" : "prac.partB")}
                <span className="ml-2 whitespace-nowrap font-normal text-slate-500">{p === 1 ? `${answered}/${session.mcq.length}` : `${slots.length - empty.length}/${slots.length}`}</span>
              </button>
            ))}
          </div>
        )}
        {err && !asking && <p role="alert" className="w-full rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}
      </div>
      <ConnectionNotice state={save} />
      <OfflinePack show={save.status === "offline"} />

      {asking && (
        <SubmitDialog onClose={() => { if (!submitting) setAsking(false); }}>
          <h2 id="submit-title" className="text-lg font-bold">{t(projectLater ? "prac.submitPartial" : "prac.submit")}</h2>
          <ul className="space-y-1 rounded-lg bg-slate-50 px-3 py-2 text-sm">
            {session.mcq.length > 0 && <li className={answered < session.mcq.length ? "font-medium text-amber-800" : ""}>{t("prac.partA")}: {answered}/{session.mcq.length}</li>}
            {empty.map((s) => <li key={s.seq} className="font-medium text-amber-800">{t("prac.taskN", { n: s.seq })}: {t("prac.taskEmpty")}</li>)}
          </ul>
          <p className="text-sm text-slate-600">{t(projectLater ? "prac.confirmPartial" : "prac.confirm")}</p>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-1" checked={declaration} disabled={submitting} onChange={(e) => { setErr(null); saveDeclaration(e.target.checked); }} />
            <span>{t("prac.declaration")}</span>
          </label>
          {err && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-ghost" disabled={submitting} onClick={() => setAsking(false)}>{t("common.cancel")}</button>
            <button type="button" className="btn" disabled={submitting} onClick={() => {
              if (!declaration) { setErr(t("prac.needDeclaration")); return; }
              void doSubmit(true, false);
            }}>{submitting ? t("prac.submitting") : t("exam.submit")}</button>
          </div>
        </SubmitDialog>
      )}

      {session.mcq.length > 0 && part === 1 && (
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
                <ReadAloud lang={lang} text={[pick(it.stem, lang), exhibit, ...(it.options ?? []).map((o) => `${o.key}. ${pick(o.text, lang)}`)].filter(Boolean).join("\n")} />
                <p className="whitespace-pre-line text-sm font-medium">{n + 1}. {pick(it.stem, lang)}</p>
                {exhibit && <pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded bg-slate-50 p-3 text-xs">{exhibit}</pre>}
                {multi && <p className="text-xs text-slate-500">{t("prac.multiHint")}</p>}
                {free ? (
                  <>
                    <textarea className={`input text-sm ${it.item_type === "extended_response" ? "min-h-48" : "min-h-24"}`} placeholder={t("prac.freePh")}
                      value={texts[it.item_id] ?? ""} maxLength={max} disabled={!part1Open}
                      onChange={(e) => typeText(it.item_id, e.target.value)} onBlur={() => void part1.flushAll()} />
                    <p className="text-right text-xs text-slate-400">{(texts[it.item_id] ?? "").length}/{max}</p>
                  </>
                ) : it.item_type === "fill_blank" || !it.options?.length ? (
                  <input className="input max-w-md text-sm" placeholder={t("prac.fillPh")} value={texts[it.item_id] ?? ""} maxLength={500} disabled={!part1Open}
                    onChange={(e) => typeText(it.item_id, e.target.value)} onBlur={() => void part1.flushAll()} />
                ) : (
                  <div className="grid gap-2 sm:grid-cols-2">
                    {it.options.map((o) => {
                      const on = mcq[it.item_id]?.includes(o.key);
                      return (
                        <button key={o.key} type="button" disabled={!part1Open} onClick={() => choose(it.item_id, o.key, multi)}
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
          <button type="button" className="btn w-full justify-center sm:w-auto" onClick={() => openPart(2)}>{t("prac.toPart2")}</button>
        </section>
      )}

      {/* Hidden, not removed: the AI chat must survive a look back at Part 1. */}
      <div className={part === 2 ? "space-y-4" : "hidden"}>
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
              <button key={s.seq} type="button" role="tab" aria-selected={s.seq === slot.seq} onClick={() => { void tasks.flushAll(); setActive(s.seq); }}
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
          {(slot.task ?? session.task) && <TaskBrief task={(slot.task ?? session.task)!} lang={lang} />}
          {isProject(slot) && <Milestones sessionId={session.session_id} seq={slot.seq} />}
          {isProject(slot) && <DefensePanel sessionId={session.session_id} slot={slot} onError={setErr} />}
        </div>

        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
            {slot.marks ? <span className="badge">{t("prac.marks", { n: slot.marks })}</span> : null}
            <span>{t("prac.dueAt", { time: new Date(due[slot.seq]).toLocaleString(dl) })}</span>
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
              onChange={(e) => update(slot.seq, { text: e.target.value })} onBlur={() => void tasks.flushAll()} />
          </div>
          <div className="card space-y-2 text-sm">
            <p className="font-semibold">{t("prac.files")}</p>
            <ul className="space-y-1">
              {w.files.map((f) => (
                <li key={f} className="flex items-center gap-2"><span className="truncate">{f.split("/").pop()?.replace(/^\d+-/, "")}</span>
                  {slotOpen && <button type="button" className="text-xs text-red-600" aria-label={t("prac.removeFile")}
                    onClick={() => update(slot.seq, { files: w.files.filter((x) => x !== f) }, 0)}>✕</button>}</li>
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
          {anyOpen && sandboxAllowed(room?.state?.rules.ai_tools) && (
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
              onChange={(e) => update(slot.seq, { ai_log: e.target.value })} onBlur={() => void tasks.flushAll()} />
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
          <input type="checkbox" className="mt-1" checked={declaration} onChange={(e) => saveDeclaration(e.target.checked)} />
          <span>{t("prac.declaration")}</span>
        </label>
      </div>
      {session.mcq.length > 0 && <button type="button" className="btn-ghost" onClick={() => openPart(1)}>{t("prac.toPart1")}</button>}
      </div>
    </div>
  );
}

/** Native dialog: keeps the keyboard inside and closes with Esc. */
function SubmitDialog({ onClose, children }: { onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return (
    <dialog ref={ref} aria-labelledby="submit-title" onCancel={(e) => { e.preventDefault(); onClose(); }}
      className="m-auto w-[calc(100%-2rem)] max-w-lg rounded-2xl p-5 shadow-xl backdrop:bg-slate-900/60">
      <div className="space-y-4">{children}</div>
    </dialog>
  );
}

/** A deliverable is plain text, { vi, en }, or { name, note, format }. */
function deliverable(d: unknown, lang: "vi" | "en"): string {
  const o = (d ?? {}) as { name?: unknown; note?: unknown; format?: unknown };
  return pick(d, lang) || [o.name, o.note, o.format].filter((x) => typeof x === "string" && x).join(" · ");
}

function TaskBrief({ task, lang }: { task: TaskContent; lang: "vi" | "en" }) {
  const { t } = useT();
  const deliverables = Array.isArray(task.deliverables) ? (task.deliverables as unknown[]).map((d) => deliverable(d, lang)).filter(Boolean) : [];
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
              const r = await requestDefenseAction(sessionId, slot.seq, new Date(when).toISOString()).catch(() => ({ ok: false as const, error: t("room.submitOffline") }));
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
