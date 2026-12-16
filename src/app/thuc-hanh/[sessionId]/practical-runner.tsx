"use client";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useT } from "@/i18n/client";
import type { PracticalSession, Submission } from "@/lib/exam/practical";
import type { ExamAnswer } from "@/lib/exam/theory";
import { saveAction } from "@/app/thi/actions";
import { AiSandbox } from "./ai-sandbox";
import { savePracticalAction, submitPracticalAction, uploadPracticalFileAction } from "../actions";

function fmt(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return (h ? `${h}:` : "") + `${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
}
const pick = (o: unknown, lang: "vi" | "en"): string => {
  if (!o) return "";
  if (typeof o === "string") return o;
  const r = o as Record<string, string | undefined>;
  return (lang === "en" ? r.en || r.vi : r.vi || r.en) ?? "";
};

export function PracticalRunner({ session, serverNow }: { session: PracticalSession; serverNow: number }) {
  const { t, locale } = useT();
  const lang = locale === "en" ? "en" : "vi";
  const [sub, setSub] = useState<Submission>(() => ({
    text: session.submission?.text ?? "", files: session.submission?.files ?? [],
    ai_log: session.submission?.ai_log ?? "", declaration: session.submission?.declaration ?? false,
  }));
  const [savedAt, setSavedAt] = useState<string | null>(session.submission?.saved_at ?? null);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [submitting, startSubmit] = useTransition();
  const [mcq, setMcq] = useState<Record<string, string[]>>(() =>
    Object.fromEntries(session.mcq.map((i) => [i.item_id, i.answer && "selected" in i.answer ? i.answer.selected : []])));
  const [texts, setTexts] = useState<Record<string, string>>(() =>
    Object.fromEntries(session.mcq.map((i) => [i.item_id, i.answer && "text" in i.answer ? i.answer.text : ""])));
  const dirty = useRef(false);
  const latest = useRef(sub);
  latest.current = sub;

  const skew = useRef(serverNow - Date.now());
  const deadline = new Date(session.deadline).getTime();
  const [left, setLeft] = useState(() => deadline - (Date.now() + skew.current));

  const save = useCallback(async () => {
    if (!dirty.current) return;
    dirty.current = false;
    setSaving(true);
    const r = await savePracticalAction(session.session_id, latest.current);
    setSaving(false);
    if (r.ok) { setSavedAt(r.at); setErr(null); } else { dirty.current = true; setErr(r.error); }
  }, [session.session_id]);

  const doSubmit = useCallback(() => {
    startSubmit(async () => {
      const r = await submitPracticalAction(session.session_id, latest.current);
      if (r?.error) setErr(r.error);
    });
  }, [session.session_id]);

  useEffect(() => {
    const id = setInterval(() => {
      const l = deadline - (Date.now() + skew.current);
      setLeft(l);
      if (l <= 0) { clearInterval(id); doSubmit(); }
    }, 1000);
    const autosave = setInterval(() => void save(), 20_000);
    return () => { clearInterval(id); clearInterval(autosave); };
  }, [deadline, save, doSubmit]);

  const update = (patch: Partial<Submission>) => { dirty.current = true; setSub((s) => ({ ...s, ...patch })); };

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setUploading(true);
    for (const f of Array.from(files)) {
      const fd = new FormData();
      fd.set("sessionId", session.session_id); fd.set("file", f);
      const r = await uploadPracticalFileAction(fd);
      if (r.ok) update({ files: [...latest.current.files, r.path] }); else setErr(r.error);
    }
    setUploading(false);
    void save();
  };

  const choose = async (itemId: string, key: string, multi: boolean) => {
    const cur = mcq[itemId] ?? [];
    const next = multi ? (cur.includes(key) ? cur.filter((k) => k !== key) : [...cur, key].sort()) : cur[0] === key ? [] : [key];
    setMcq((m) => ({ ...m, [itemId]: next }));
    const answer: ExamAnswer | null = next.length ? { selected: next } : null;
    const r = await saveAction(session.session_id, itemId, answer, false);
    if (!r.ok) setErr(r.error ?? null);
  };

  const saveText = async (itemId: string) => {
    const v = (texts[itemId] ?? "").trim();
    const r = await saveAction(session.session_id, itemId, v ? { text: v.slice(0, 500) } : null, false);
    if (!r.ok) setErr(r.error ?? null);
  };

  const task = session.task;
  const deliverables = Array.isArray(task.deliverables) ? (task.deliverables as unknown[]).map((d) => pick(d, lang) || JSON.stringify(d)) : [];
  return (
    <div className="space-y-4">
      <div className="sticky top-0 z-10 flex flex-wrap items-center gap-4 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
        <span className="badge">{session.level}</span>
        {session.test_only && <span className="badge !bg-amber-100 !text-amber-800">{t("exam.testOnly")}</span>}
        <span className="text-xs text-slate-500">{saving ? t("prac.saving") : savedAt ? t("prac.saved", { time: new Date(savedAt).toLocaleTimeString(lang === "en" ? "en-GB" : "vi-VN") }) : ""}</span>
        <div className="ml-auto flex items-center gap-3">
          <span className={`font-mono text-lg font-semibold ${left < 10 * 60_000 ? "text-red-600" : ""}`} role="timer" aria-label={t("prac.timeLeft")}>{fmt(left)}</span>
          <button type="button" className="btn-ghost" onClick={() => { dirty.current = true; void save(); }}>{t("prac.saveNow")}</button>
          <button type="button" className="btn" disabled={submitting}
            onClick={() => { if (!sub.declaration) { setErr(t("prac.needDeclaration")); return; } if (window.confirm(t("prac.confirm"))) doSubmit(); }}>
            {submitting ? t("prac.submitting") : t("prac.submit")}
          </button>
        </div>
      </div>
      {err && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}

      {session.mcq.length > 0 && (
        <section className="card space-y-4">
          <h2 className="font-semibold">{t("prac.partA")}</h2>
          <p className="text-xs text-slate-500">{t("prac.partALead")}</p>
          {session.mcq.map((it, n) => {
            const stem = typeof it.stem === "string" ? null : it.stem;
            const exhibit = stem ? (lang === "en" ? stem.exhibit_en || stem.exhibit_vi : stem.exhibit_vi || stem.exhibit_en) : null;
            const multi = it.item_type === "multi_select";
            const comp = it.component_title ? pick(it.component_title, lang) : it.component;
            return (
            <div key={it.item_id} className="space-y-2 border-t border-slate-100 pt-3 first:border-0 first:pt-0">
              {comp && <span className="badge text-xs">{comp}</span>}
              <p className="whitespace-pre-line text-sm font-medium">{n + 1}. {pick(it.stem, lang)}</p>
              {exhibit && <pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded bg-slate-50 p-3 text-xs">{exhibit}</pre>}
              {multi && <p className="text-xs text-slate-500">{t("prac.multiHint")}</p>}
              {it.item_type === "fill_blank" || !it.options?.length ? (
                <input className="input max-w-md text-sm" placeholder={t("prac.fillPh")} value={texts[it.item_id] ?? ""} maxLength={500}
                  onChange={(e) => setTexts((x) => ({ ...x, [it.item_id]: e.target.value }))} onBlur={() => void saveText(it.item_id)} />
              ) : (
              <div className="grid gap-2 sm:grid-cols-2">
                {it.options.map((o) => {
                  const on = mcq[it.item_id]?.includes(o.key);
                  return (
                    <button key={o.key} type="button" onClick={() => void choose(it.item_id, o.key, multi)}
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
      <h2 className="pt-2 text-lg font-bold">{t("prac.partB")}</h2>
      <div className="grid gap-4 lg:grid-cols-[1fr_1fr]">
        <article className="card space-y-3 text-sm">
          <h1 className="text-lg font-bold">{lang === "en" ? task.title_en || task.title_vi : task.title_vi || task.title_en}</h1>
          <Section title={t("prac.scenario")} body={lang === "en" ? task.scenario_en || task.scenario_vi : task.scenario_vi || task.scenario_en} />
          <Section title={t("prac.expected")} body={task.expected_outputs} />
          {deliverables.length > 0 && <div><p className="font-semibold">{t("prac.deliverables")}</p><ul className="list-disc pl-5">{deliverables.map((d, i) => <li key={i}>{d}</li>)}</ul></div>}
          {task.permitted_ai_tools?.length ? <p><b>{t("prac.allowedTools")}:</b> {task.permitted_ai_tools.join(", ")}</p> : null}
          <Section title={t("prac.prohibited")} body={task.prohibited_actions} />
          {task.input_materials_ref && <p><b>{t("prac.materials")}:</b> {task.input_materials_ref}</p>}
        </article>

        <div className="space-y-4">
          <div className="card space-y-2">
            <label className="block text-sm font-semibold" htmlFor="answer">{t("prac.answer")}</label>
            <textarea id="answer" className="input min-h-72 font-mono text-sm" placeholder={t("prac.answerPh")} value={sub.text}
              onChange={(e) => update({ text: e.target.value })} onBlur={() => void save()} />
          </div>
          <div className="card space-y-2 text-sm">
            <p className="font-semibold">{t("prac.files")}</p>
            <ul className="space-y-1">
              {sub.files.map((f) => (
                <li key={f} className="flex items-center gap-2"><span className="truncate">{f.split("/").pop()?.replace(/^\d+-/, "")}</span>
                  <button type="button" className="text-xs text-red-600" onClick={() => update({ files: sub.files.filter((x) => x !== f) })}>✕</button></li>
              ))}
            </ul>
            <label className="btn-ghost inline-flex cursor-pointer">
              {uploading ? t("prac.uploading") : t("prac.upload")}
              <input type="file" multiple className="sr-only" disabled={uploading} onChange={(e) => void upload(e.target.files)} />
            </label>
            <p className="text-xs text-slate-500">{t("prac.fileHint")}</p>
          </div>
          <AiSandbox sessionId={session.session_id} onExchange={(q, a) => {
            const stamp = new Date().toLocaleTimeString(lang === "en" ? "en-GB" : "vi-VN", { hour: "2-digit", minute: "2-digit" });
            const entry = `[${stamp} · ${t("prac.sbAi")}]\n> ${q.replace(/\n/g, "\n> ")}\n${a.length > 600 ? `${a.slice(0, 600)}…` : a}\n`;
            update({ ai_log: (latest.current.ai_log ? `${latest.current.ai_log}\n` : "") + entry });
          }} />
          <div className="card space-y-2">
            <label className="block text-sm font-semibold" htmlFor="ailog">{t("prac.aiLog")}</label>
            <textarea id="ailog" className="input min-h-32 text-sm" placeholder={t("prac.aiLogPh")} value={sub.ai_log}
              onChange={(e) => update({ ai_log: e.target.value })} onBlur={() => void save()} />
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" className="mt-1" checked={sub.declaration} onChange={(e) => update({ declaration: e.target.checked })} />
              <span>{t("prac.declaration")}</span>
            </label>
          </div>
        </div>
      </div>

    </div>
  );
}

function Section({ title, body }: { title: string; body: string | null | undefined }) {
  if (!body) return null;
  return <div><p className="font-semibold">{title}</p><p className="whitespace-pre-line text-slate-700">{body}</p></div>;
}
