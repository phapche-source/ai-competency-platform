"use client";
import { contentLang } from "@/i18n/config";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import type { ExamAnswer, ExamItem, ExamSession } from "@/lib/exam/theory";
import { useT } from "@/i18n/client";
import { saveAction, submitAction } from "../actions";

/** "tr" = the candidate's own language (approved translation), falling back to English. */
type Lang = "vi" | "en" | "tr";
type SaveState = "idle" | "saving" | "saved" | "error";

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

export function ExamRunner({ session, serverNow }: { session: ExamSession; serverNow: number }) {
  const items = useMemo(() => [...session.items].sort((a, b) => a.position - b.position), [session.items]);
  const [idx, setIdx] = useState(0);
  const { t, locale } = useT();
  const tr = session.translations;
  const hasTr = Boolean(tr && Object.keys(tr).length);
  const [lang, setLang] = useState<Lang>(hasTr ? "tr" : contentLang(locale));
  const base: "vi" | "en" = lang === "vi" ? "vi" : "en";
  const [answers, setAnswers] = useState<Record<string, ExamAnswer | null>>(
    () => Object.fromEntries(items.map((i) => [i.item_id, i.answer ?? null])));
  const [flags, setFlags] = useState<Record<string, boolean>>(
    () => Object.fromEntries(items.map((i) => [i.item_id, i.is_flagged])));
  const [save, setSave] = useState<SaveState>("idle");
  const [saveErr, setSaveErr] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [submitErr, setSubmitErr] = useState<string | null>(null);
  const [submitting, startSubmit] = useTransition();

  // Clock: trust the server's deadline, correct for the client's clock skew.
  const skew = useRef(serverNow - Date.now());
  const deadline = new Date(session.deadline).getTime();
  const [left, setLeft] = useState(() => deadline - (Date.now() + skew.current));
  const autoSubmitted = useRef(false);

  // Unsaved changes are retried in order; the latest value per item wins.
  const pending = useRef(new Map<string, { answer: ExamAnswer | null; flagged: boolean }>());
  const flushing = useRef(false);

  const flush = useCallback(async () => {
    if (flushing.current) return;
    flushing.current = true;
    try {
      while (pending.current.size) {
        const [itemId, v] = pending.current.entries().next().value!;
        setSave("saving");
        const r = await saveAction(session.session_id, itemId, v.answer, v.flagged);
        if (!r.ok) {
          setSave("error");
          setSaveErr(r.error ?? null);
          return; // keep it queued; retried by the interval below
        }
        const latest = pending.current.get(itemId);
        if (latest === v) pending.current.delete(itemId);
      }
      setSave("saved");
      setSaveErr(null);
    } finally {
      flushing.current = false;
    }
  }, [session.session_id]);

  const queue = useCallback((itemId: string, answer: ExamAnswer | null, flagged: boolean) => {
    pending.current.set(itemId, { answer, flagged });
    void flush();
  }, [flush]);

  const doSubmit = useCallback(() => {
    startSubmit(async () => {
      await flush();
      const r = await submitAction(session.session_id);
      if (r?.error) setSubmitErr(r.error);
    });
  }, [flush, session.session_id]);

  useEffect(() => {
    const t = setInterval(() => {
      const l = deadline - (Date.now() + skew.current);
      setLeft(l);
      if (pending.current.size && !flushing.current) void flush();
      if (l <= 0 && !autoSubmitted.current) {
        autoSubmitted.current = true;
        doSubmit();
      }
    }, 1000);
    return () => clearInterval(t);
  }, [deadline, flush, doSubmit]);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (pending.current.size) e.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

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
    else sel = cur[0] === key ? [] : [key];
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
      if (confirm || e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.metaKey || e.ctrlKey) return;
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
        <span className="text-sm">{t("exam.answered", { n: answered, total: items.length })}{flagged ? <> · {t("exam.flaggedCount", { n: flagged })}</> : null}</span>
        <span className="text-xs text-slate-500" aria-live="polite">
          {save === "saving" ? t("exam.saving") : save === "saved" ? t("exam.saved") : save === "error" ? <span className="text-red-600">{t("exam.saveRetry")}{saveErr ? `: ${saveErr}` : ""}</span> : ""}
        </span>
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

      <div className="grid gap-4 lg:grid-cols-[1fr_260px]">
        <article className="card space-y-4">
          <div className="flex items-center justify-between text-sm text-slate-500">
            <span>{t("exam.question", { n: idx + 1, total: items.length })}</span>
            <button type="button" onClick={toggleFlag} className={`rounded px-2 py-1 ${flags[item.item_id] ? "bg-amber-100 text-amber-800" : "hover:bg-slate-100"}`}>
              {flags[item.item_id] ? t("exam.flagged") : t("exam.flag")}
            </button>
          </div>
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
          <p className="text-xs text-slate-400">{t("exam.shortcuts")}</p>
        </article>

        <nav className="card h-fit" aria-label={t("exam.listAria")}>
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
              <button type="button" className="btn" onClick={doSubmit} disabled={submitting}>{submitting ? t("exam.submitting") : t("exam.submit")}</button>
            </div>
          </div>
        </div>
      )}
      {submitting && !confirm && <p className="text-sm text-slate-500">{t("exam.autoSubmitting")}</p>}
    </div>
  );
}
