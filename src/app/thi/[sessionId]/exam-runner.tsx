"use client";
import { contentLang } from "@/i18n/config";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ExamAnswer, ExamItem, ExamSession } from "@/lib/exam/theory";
import { useT } from "@/i18n/client";
import { postJson, readStored, storedAt } from "@/lib/exam/outbox";
import { useOutbox } from "@/lib/exam/use-outbox";
import { useExamClock } from "@/components/exam-clock";
import { ConnectionNotice, SaveStatus } from "@/components/save-status";
import { OfflinePack, ReadAloud, useRoom } from "@/components/exam-room";

/** "tr" = the candidate's own language (approved translation), falling back to English. */
type Lang = "vi" | "en" | "tr";

function pick(t: unknown, lang: Lang): string {
  if (!t) return "";
  if (typeof t === "string") return t;
  const o = t as Record<string, string | undefined>;
  return (lang === "vi" ? o.vi || o.en : o.en || o.vi) ?? "";
}

type Mode = "single" | "multi" | "tf";
function modeOf(it: ExamItem): Mode {
  const t = (it.item_type ?? "").toLowerCase();
  if (t.includes("true_false") || t.includes("truefalse")) return "tf";
  if (t.includes("multi")) return "multi";
  return "single";
}
function selectedOf(a: ExamAnswer | null | undefined): string[] {
  return a && "selected" in a ? a.selected : [];
}
function tfOf(a: ExamAnswer | null | undefined): Map<string, boolean> {
  return new Map(a && "statements" in a ? a.statements.map((s) => [String(s.id), s.value]) : []);
}
function isAnswered(a: ExamAnswer | null | undefined) {
  return Boolean(a && ("selected" in a ? a.selected.length : "statements" in a ? a.statements.length : a.text.trim()));
}

function fmt(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return (h ? `${h}:` : "") + `${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
}

type Change = { answer: ExamAnswer | null; flagged: boolean };
type SubmitReply = { ok: boolean; next?: string; outcome?: string; error?: string };
const posKey = (id: string) => `aivac-pos:${id}`;

/** `api` = where answers are saved and handed in; other programmes use their own address. */
export function ExamRunner({ session, api = "/api/thi" }: { session: ExamSession; api?: string }) {
  const { t, locale } = useT();
  const clock = useExamClock();
  const id = session.session_id;
  const items = useMemo(() => [...session.items].sort((a, b) => a.position - b.position), [session.items]);
  // Changes the server has not confirmed yet (after a reload or a lost connection) win over the saved ones.
  const [unsent] = useState(() => readStored<Change>(id));
  const [idx, setIdx] = useState(() => {
    try { return Math.min(items.length - 1, Math.max(0, Number(sessionStorage.getItem(posKey(id))) || 0)); } catch { return 0; }
  });
  useEffect(() => { try { sessionStorage.setItem(posKey(id), String(idx)); } catch { /* storage blocked */ } }, [id, idx]);
  const tr = session.translations;
  const hasTr = Boolean(tr && Object.keys(tr).length);
  const [lang, setLang] = useState<Lang>(hasTr ? "tr" : contentLang(locale));
  const base: "vi" | "en" = lang === "vi" ? "vi" : "en";
  const [answers, setAnswers] = useState<Record<string, ExamAnswer | null>>(
    () => Object.fromEntries(items.map((i) => [i.item_id, unsent[i.item_id] ? unsent[i.item_id].answer : i.answer ?? null])));
  const [flags, setFlags] = useState<Record<string, boolean>>(
    () => Object.fromEntries(items.map((i) => [i.item_id, unsent[i.item_id]?.flagged ?? i.is_flagged])));
  const [confirm, setConfirm] = useState(false);
  const [submitErr, setSubmitErr] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const submitRef = useRef<(auto: boolean) => void>(() => {});

  const { box, state: save } = useOutbox<Change>(id, `${api}/${id}/luu`, {
    onServerTime: clock.sync,
    onResult: (r) => { if (r.outcome === "closed") submitRef.current(true); },
  });

  const room = useRoom();
  // The room state carries extra time and pauses granted after the paper was opened.
  const deadline = new Date(room?.state?.deadline ?? session.deadline).getTime();
  const paused = !!room?.state?.paused_at;
  const [left, setLeft] = useState(() => deadline - clock.now());

  // When each answer was given, for the file the candidate can hand over if the network never returns.
  const given = useRef(new Map<string, number>());
  const queue = useCallback((itemId: string, answer: ExamAnswer | null, flagged: boolean) => {
    given.current.set(itemId, clock.now());
    box.put(itemId, { answer, flagged });
  }, [box, clock]);
  const setWork = room?.setWork;
  useEffect(() => {
    const at = storedAt(id);
    for (const k of Object.keys(unsent)) if (!given.current.has(k)) given.current.set(k, at);
    setWork?.(() => ({ tasks: [], items: [...given.current].map(([k, ms]) => ({ id: k, answer: answers[k] ?? null, flagged: flags[k] ?? false, at: new Date(ms).toISOString() })) }));
  }, [setWork, answers, flags, id, unsent]);
  const refresh = room?.refresh;

  /**
   * Hands the exam in: first every unsent answer, then the submit itself. When the time is over it
   * keeps trying until the server answers; when the candidate presses the button it gives up after
   * a while and says so, and the answers stay queued.
   */
  const busy = useRef(false);
  const autoSubmitted = useRef(false);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const doSubmit = useCallback(async (auto: boolean) => {
    if (busy.current) return;
    busy.current = true;
    setSubmitting(true); setSubmitErr(null);
    for (let n = 0; alive.current && (auto || n < 3); n++) {
      if (auto) {
        // Time may have been added, or the exam paused, since the last answer from the server.
        const s = await refresh?.();
        if (s?.status === "in_progress" && s.deadline && (s.paused_at || new Date(s.deadline).getTime() > clock.now() + 1500)) { autoSubmitted.current = false; setSubmitErr(null); break; }
      }
      if (n) await new Promise((r) => setTimeout(r, Math.min(10_000, 1000 * 2 ** Math.min(n, 4)) * (0.7 + Math.random() * 0.6)));
      // After the deadline the server accepts no more answers, so there is no point in waiting for them.
      const sent = await box.drain(deadline > clock.now() ? 12_000 : 3_000);
      if (!sent && deadline > clock.now()) { setSubmitErr(t("room.submitWaiting", { n: box.size })); continue; }
      const r = await postJson<SubmitReply>(`${api}/${id}/nop`, {}, 60_000).catch((): SubmitReply => ({ ok: false, error: t("room.submitOffline") }));
      if (r.ok && r.next) {
        box.clear();
        try { sessionStorage.removeItem(posKey(id)); } catch { /* storage blocked */ }
        window.location.assign(r.next);
        return;
      }
      setSubmitErr(r.error ?? t("exam.errSubmit"));
    }
    busy.current = false;
    if (alive.current) setSubmitting(false);
  }, [api, box, clock, deadline, id, refresh, t]);
  useEffect(() => { submitRef.current = (auto) => void doSubmit(auto); }, [doSubmit]);

  useEffect(() => {
    if (paused) return; // the clock stands still on screen and on the server
    const timer = setInterval(() => {
      const l = deadline - clock.now();
      setLeft(l);
      if (l <= 0 && !autoSubmitted.current && !busy.current) {
        autoSubmitted.current = true;
        void doSubmit(true);
      }
    }, 500);
    return () => clearInterval(timer);
  }, [deadline, clock, doSubmit, paused]);

  const item = items[idx];
  const mode = modeOf(item);
  const setAnswer = useCallback((next: ExamAnswer | null) => {
    setAnswers((a) => ({ ...a, [item.item_id]: next }));
    queue(item.item_id, next, flags[item.item_id] ?? false);
  }, [flags, item, queue]);

  const choose = useCallback((key: string) => {
    const cur = selectedOf(answers[item.item_id]);
    let sel: string[];
    if (mode === "multi") sel = cur.includes(key) ? cur.filter((k) => k !== key) : [...cur, key].sort();
    else sel = [key]; // tapping the same choice again must not clear it
    setAnswer(sel.length ? { selected: sel } : null);
  }, [answers, item, mode, setAnswer]);

  const judge = useCallback((key: string, value: boolean) => {
    const m = tfOf(answers[item.item_id]);
    if (m.get(key) === value) m.delete(key); else m.set(key, value);
    const statements = [...m.entries()].map(([id, v]) => ({ id: /^\d+$/.test(id) ? Number(id) : id, value: v }));
    setAnswer(statements.length ? { statements } : null);
  }, [answers, item, setAnswer]);

  const toggleFlag = useCallback(() => {
    const f = !flags[item.item_id];
    setFlags((x) => ({ ...x, [item.item_id]: f }));
    queue(item.item_id, answers[item.item_id] ?? null, f);
  }, [answers, flags, item, queue]);

  // Keyboard: A–D or 1–4 to answer, ←/→ to move, F to flag.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (confirm || paused || e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.metaKey || e.ctrlKey) return;
      const k = e.key.toUpperCase();
      const keys = (item.options ?? []).map((o) => o.key);
      if (mode !== "tf" && keys.includes(k)) choose(k);
      else if (mode !== "tf" && /^[1-9]$/.test(k) && keys[Number(k) - 1]) choose(keys[Number(k) - 1]);
      else if (e.key === "ArrowRight") setIdx((i) => Math.min(items.length - 1, i + 1));
      else if (e.key === "ArrowLeft") setIdx((i) => Math.max(0, i - 1));
      else if (k === "F") toggleFlag();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [choose, toggleFlag, item, items.length, confirm, mode]);

  const answered = items.filter((i) => isAnswered(answers[i.item_id])).length;
  const flagged = items.filter((i) => flags[i.item_id]).length;
  const low = left < 5 * 60 * 1000;
  const stem = item.stem as Record<string, string | undefined> | string;
  const itemTr = lang === "tr" ? tr?.[item.item_id] : undefined;
  const stemText = itemTr?.stem || pick(item.stem, base);
  const exhibit = itemTr?.exhibit || (typeof stem === "string" ? "" : (base === "vi" ? stem.exhibit_vi || stem.exhibit_en : stem.exhibit_en || stem.exhibit_vi) ?? "");
  const optText = (o: { text: unknown }, i: number) => itemTr?.options?.[i] || pick(o.text, base);

  return (
    <div className="space-y-4">
      <div className="sticky top-0 z-10 flex flex-wrap items-center gap-4 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
        <span className="badge">{session.population}</span>
        {session.test_only && <span className="badge !bg-amber-100 !text-amber-800">{t("exam.testOnly")}</span>}
        {session.test_only === false && <span className="badge !bg-blue-100 !text-blue-800">{t("gate.officialMode")}</span>}
        <span className="text-sm">{t("exam.answered", { n: answered, total: items.length })}{flagged ? <> · {t("exam.flaggedCount", { n: flagged })}</> : null}</span>
        <SaveStatus state={save} />
        <div className="ml-auto flex items-center gap-3">
          <label className="flex items-center gap-1 text-xs text-slate-500">
            <span className="hidden sm:inline">{t("exam.contentLang")}</span>
            <select value={lang} onChange={(e) => setLang(e.target.value as Lang)} className="rounded border border-slate-300 px-1.5 py-1 text-xs">
              {hasTr && <option value="tr">{session.translationLabel}</option>}
              <option value="en">English</option>
              <option value="vi">Tiếng Việt</option>
            </select>
          </label>
          <span className={`font-mono text-lg font-semibold ${low ? "text-red-600" : ""}`} role="timer" aria-label={t("exam.timeLeft")}>{fmt(left)}</span>
          <button type="button" className="btn" onClick={() => setConfirm(true)} disabled={submitting}>{t("exam.submit")}</button>
        </div>
      </div>

      <ConnectionNotice state={save} />
      <OfflinePack show={save.status === "offline"} />

      <div className="grid gap-4 lg:grid-cols-[1fr_260px]">
        <article className="card space-y-4">
          <div className="flex items-center justify-between text-sm text-slate-500">
            <span>{t("exam.question", { n: idx + 1, total: items.length })}</span>
            <button type="button" onClick={toggleFlag} className={`rounded px-2 py-1 ${flags[item.item_id] ? "bg-amber-100 text-amber-800" : "hover:bg-slate-100"}`}>
              {flags[item.item_id] ? t("exam.flagged") : t("exam.flag")}
            </button>
          </div>
          <ReadAloud lang={itemTr ? locale : base} text={[stemText, exhibit, ...(item.options ?? []).map((o, i) => `${o.key}. ${optText(o, i)}`)].filter(Boolean).join("\n")} />
          <p className="whitespace-pre-line text-base leading-relaxed">{stemText}</p>
          {exhibit && <pre className="whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-sm">{exhibit}</pre>}
          {mode === "multi" && <p className="text-xs font-medium text-slate-500">{t("exam.chooseAll")}</p>}
          {mode === "tf" ? (
            <div className="space-y-2">
              {(item.options ?? []).map((o, oi) => {
                const v = tfOf(answers[item.item_id]).get(String(o.key));
                return (
                  <div key={o.key} className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 px-4 py-3 text-sm">
                    <span className="flex-1">{optText(o, oi)}</span>
                    {([true, false] as const).map((b) => (
                      <button key={String(b)} type="button" aria-pressed={v === b} onClick={() => judge(String(o.key), b)}
                        className={`rounded-lg border px-3 py-1 ${v === b ? "border-[var(--brand)] bg-[var(--brand)] text-white" : "border-slate-300"}`}>
                        {b ? t("exam.true") : t("exam.false")}
                      </button>
                    ))}
                  </div>
                );
              })}
            </div>
          ) : (
          <div className="space-y-2" role={mode === "multi" ? "group" : "radiogroup"}>
            {(item.options ?? []).map((o, oi) => {
              const on = selectedOf(answers[item.item_id]).includes(o.key);
              return (
                <button key={o.key} type="button" role={mode === "multi" ? "checkbox" : "radio"} aria-checked={on} onClick={() => choose(o.key)}
                  className={`flex w-full items-start gap-3 rounded-lg border px-4 py-3 text-left text-sm transition ${on ? "border-[var(--brand)] bg-[var(--brand-soft)]" : "border-slate-200 hover:border-slate-400"}`}>
                  <span className={`flex h-6 w-6 shrink-0 items-center justify-center ${mode === "multi" ? "rounded" : "rounded-full"} border text-xs font-semibold ${on ? "border-[var(--brand)] bg-[var(--brand)] text-white" : "border-slate-300"}`}>{o.key}</span>
                  <span>{optText(o, oi)}</span>
                </button>
              );
            })}
          </div>
          )}
          <div className="flex justify-between pt-2">
            <button type="button" className="btn-ghost" disabled={idx === 0} onClick={() => setIdx(idx - 1)}>{t("exam.prevQ")}</button>
            <button type="button" className="btn-ghost" disabled={idx === items.length - 1} onClick={() => setIdx(idx + 1)}>{t("exam.nextQ")}</button>
          </div>
          <p className="hidden text-xs text-slate-400 sm:block">{t("exam.shortcuts")}</p>
        </article>

        <nav className="card h-fit lg:sticky lg:top-24 lg:max-h-[calc(100vh-19rem)] lg:overflow-y-auto" aria-label={t("exam.listAria")}>
          <p className="mb-2 text-sm font-semibold">{t("exam.list")}</p>
          <div className="grid grid-cols-8 gap-1 lg:grid-cols-6">
            {items.map((it, i) => (
              <button key={it.item_id} type="button" onClick={() => setIdx(i)} aria-label={t("exam.questionAria", { n: i + 1 })}
                className={`relative h-8 rounded text-xs font-medium ${i === idx ? "ring-2 ring-[var(--brand)]" : ""} ${isAnswered(answers[it.item_id]) ? "bg-[var(--brand)] text-white" : "bg-slate-100 text-slate-600"}`}>
                {i + 1}
                {flags[it.item_id] && <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-amber-500" />}
              </button>
            ))}
          </div>
          <div className="mt-3 space-y-1 text-xs text-slate-500">
            <p><span className="mr-1 inline-block h-3 w-3 rounded bg-[var(--brand)] align-middle" /> {t("exam.legendAnswered")}</p>
            <p><span className="mr-1 inline-block h-3 w-3 rounded bg-slate-100 align-middle" /> {t("exam.legendEmpty")}</p>
            <p><span className="mr-1 inline-block h-2 w-2 rounded-full bg-amber-500 align-middle" /> {t("exam.legendFlag")}</p>
          </div>
        </nav>
      </div>

      {confirm && (
        <div className="fixed inset-0 z-20 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true">
          <div className="card max-w-md space-y-3">
            <h2 className="text-lg font-semibold">{t("exam.confirmTitle")}</h2>
            <p className="text-sm text-slate-600">
              {t("exam.confirmText", { answered, total: items.length })}
              {items.length - answered ? ` ${t("exam.unanswered", { n: items.length - answered })}` : ""}
              {flagged ? ` ${t("exam.flaggedNote", { n: flagged })}` : ""}
            </p>
            {submitErr && <p className="rounded bg-red-50 px-3 py-2 text-sm text-red-700">{submitErr}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-ghost" onClick={() => setConfirm(false)} disabled={submitting}>{t("exam.keepGoing")}</button>
              <button type="button" className="btn" onClick={() => void doSubmit(false)} disabled={submitting}>{submitting ? t("exam.submitting") : t("exam.submit")}</button>
            </div>
          </div>
        </div>
      )}
      {submitting && !confirm && (
        <div className="fixed inset-0 z-20 flex items-center justify-center bg-black/40 p-4" role="alertdialog" aria-modal="true">
          <div className="card max-w-md space-y-2 text-center">
            <p className="font-semibold">{t("exam.autoSubmitting")}</p>
            {submitErr && <p className="text-sm text-amber-800">{submitErr} {t("room.retrying")}</p>}
            <OfflinePack show={!!submitErr && save.status === "offline"} />
          </div>
        </div>
      )}
    </div>
  );
}
