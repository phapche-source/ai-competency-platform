"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useT } from "@/i18n/client";
import {
  saveItemAction, saveTaskAction, translateItemsAction, translateTasksAction, translateUiChunkAction, type ItemEdit,
} from "./actions";

type Kind = "ui" | "items" | "tasks";
const CHUNK: Record<Kind, number> = { ui: 120, items: 6, tasks: 2 };
const run = (kind: Kind, lang: string, ids: string[]) =>
  kind === "ui" ? translateUiChunkAction(lang, ids) : kind === "items" ? translateItemsAction(lang, ids) : translateTasksAction(lang, ids);

function useErr() {
  const { t } = useT();
  return (e: string) => (e === "NO_KEY" ? t("tl.noKey") : e === "ROLE" ? t("tl.errRole") : t("tl.failed", { msg: e }));
}

/** Runs one language's missing entries through the AI in chunks, two chunks at a time. */
export function TranslateButton({ kind, lang, ids, label }: { kind: Kind; lang: string; ids: string[]; label: string }) {
  const { t } = useT();
  const router = useRouter();
  const errMsg = useErr();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(0);
  const [msg, setMsg] = useState<string | null>(null);
  const chunks: string[][] = [];
  for (let i = 0; i < ids.length; i += CHUNK[kind]) chunks.push(ids.slice(i, i + CHUNK[kind]));

  async function go() {
    setBusy(true); setMsg(null); setDone(0);
    let n = 0, firstErr: string | null = null, next = 0;
    const worker = async () => {
      while (next < chunks.length) {
        const c = chunks[next++];
        const r = await run(kind, lang, c);
        if (r.error) firstErr ??= r.error; else n += r.n ?? 0;
        setDone((d) => d + c.length);
        if (r.error === "NO_KEY" || r.error === "ROLE") return;
      }
    };
    await Promise.all([worker(), worker()]);
    setBusy(false);
    setMsg(firstErr ? errMsg(firstErr) : t("tl.done", { n }));
    router.refresh();
  }

  return (
    <div className="mt-1 space-y-1">
      <button type="button" className="btn-ghost !px-2 !py-1 text-xs" disabled={busy || !ids.length} onClick={go}>
        {busy ? t("tl.running", { done, total: ids.length }) : `${label} (${ids.length})`}
      </button>
      {msg && <p className="text-xs text-slate-600">{msg}</p>}
    </div>
  );
}

/** Interface for every added language, three languages at a time. */
export function TranslateAllUi({ jobs }: { jobs: { lang: string; keys: string[] }[] }) {
  const { t } = useT();
  const router = useRouter();
  const errMsg = useErr();
  const total = jobs.reduce((s, j) => s + j.keys.length, 0);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(0);
  const [msg, setMsg] = useState<string | null>(null);
  if (!total) return null;

  async function go() {
    setBusy(true); setMsg(null); setDone(0);
    const queue = jobs.flatMap((j) => {
      const out: { lang: string; keys: string[] }[] = [];
      for (let i = 0; i < j.keys.length; i += CHUNK.ui) out.push({ lang: j.lang, keys: j.keys.slice(i, i + CHUNK.ui) });
      return out;
    });
    let n = 0, firstErr: string | null = null, next = 0, stop = false;
    const worker = async () => {
      while (!stop && next < queue.length) {
        const q = queue[next++];
        const r = await translateUiChunkAction(q.lang, q.keys);
        if (r.error) { firstErr ??= r.error; if (r.error === "NO_KEY" || r.error === "ROLE") stop = true; }
        else n += r.n ?? 0;
        setDone((d) => d + q.keys.length);
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    setBusy(false);
    setMsg(firstErr ? errMsg(firstErr) : t("tl.done", { n }));
    router.refresh();
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <button type="button" className="btn" disabled={busy} onClick={go}>
        {busy ? t("tl.running", { done, total }) : t("tl.translateAllUi")}
      </button>
      {msg && <span className="text-sm">{msg}</span>}
    </div>
  );
}

const STATUS_STYLE: Record<string, string> = {
  MISSING: "bg-slate-100 text-slate-600", MACHINE_TRANSLATED: "bg-amber-100 text-amber-800",
  HUMAN_REVIEWED: "bg-sky-100 text-sky-800", APPROVED: "bg-emerald-100 text-emerald-800",
};
function StatusBadge({ s }: { s: string }) {
  const { t } = useT();
  const label = s === "APPROVED" ? t("tl.stApproved") : s === "HUMAN_REVIEWED" ? t("tl.stReviewed") : s === "MACHINE_TRANSLATED" ? t("tl.stDraft") : t("tl.stMissing");
  return <span className={`badge ${STATUS_STYLE[s] ?? ""}`}>{label}</span>;
}

export type ItemRowData = {
  id: string; code: string; stage: string | null; type: string | null; status: string;
  src: ItemEdit; tr: ItemEdit;
};

export function ItemRow({ lang, d, canEdit }: { lang: string; d: ItemRowData; canEdit: boolean }) {
  const { t } = useT();
  const router = useRouter();
  const errMsg = useErr();
  const [v, setV] = useState<ItemEdit>(d.tr);
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const keys = Object.keys(d.src.options);

  const save = (approve: boolean) => start(async () => {
    const r = await saveItemAction(lang, d.id, v, approve);
    setMsg(r.error ? errMsg(r.error) : approve ? t("tl.approved") : t("tl.savedDraft"));
    router.refresh();
  });
  const ai = () => start(async () => {
    const r = await translateItemsAction(lang, [d.id]);
    setMsg(r.error ? errMsg(r.error) : null);
    router.refresh();
  });

  return (
    <div className="card space-y-3">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <b className="font-mono">{d.code}</b>
        {d.stage && <span className="badge">{d.stage}</span>}
        {d.type && <span className="text-slate-500">{d.type}</span>}
        <StatusBadge s={d.status} />
        {canEdit && <button type="button" className="btn-ghost ml-auto !px-2 !py-1" disabled={pending} onClick={ai}>{t("tl.aiOne")}</button>}
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <p className="text-xs font-semibold uppercase text-slate-400">{t("tl.source")}</p>
        <p className="hidden text-xs font-semibold uppercase text-slate-400 md:block">{t("tl.target")}</p>
        <Pair label={t("tl.stem")} src={d.src.stem} value={v.stem} rows={3} disabled={!canEdit} onChange={(x) => setV({ ...v, stem: x })} />
        {d.src.exhibit && <Pair label={t("tl.exhibit")} src={d.src.exhibit} value={v.exhibit} rows={3} disabled={!canEdit} onChange={(x) => setV({ ...v, exhibit: x })} />}
        {keys.map((k) => (
          <Pair key={k} label={t("tl.option", { k })} src={d.src.options[k]} value={v.options[k] ?? ""} rows={1} disabled={!canEdit}
            onChange={(x) => setV({ ...v, options: { ...v.options, [k]: x } })} />
        ))}
      </div>
      {canEdit && (
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="btn-ghost" disabled={pending || !v.stem.trim()} onClick={() => save(false)}>{t("tl.save")}</button>
          <button type="button" className="btn" disabled={pending || !v.stem.trim() || keys.some((k) => !v.options[k]?.trim())} onClick={() => save(true)}>{t("tl.approve")}</button>
          <span className="text-xs text-slate-500">{msg ?? t("tl.approveNote")}</span>
        </div>
      )}
    </div>
  );
}

export type TaskRowData = { code: string; status: string; src: Record<string, string>; tr: Record<string, string> };
const TASK_LABEL = { title: "tl.title2", scenario: "tl.scenario", expected_outputs: "tl.expected", prohibited_actions: "tl.prohibited" } as const;

export function TaskRow({ lang, d, canEdit }: { lang: string; d: TaskRowData; canEdit: boolean }) {
  const { t } = useT();
  const router = useRouter();
  const errMsg = useErr();
  const [v, setV] = useState<Record<string, string>>(d.tr);
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const fields = (Object.keys(TASK_LABEL) as (keyof typeof TASK_LABEL)[]).filter((f) => d.src[f]);

  const save = (approve: boolean) => start(async () => {
    const r = await saveTaskAction(lang, d.code, v, approve);
    setMsg(r.error ? errMsg(r.error) : approve ? t("tl.approved") : t("tl.savedDraft"));
    router.refresh();
  });
  const ai = () => start(async () => {
    const r = await translateTasksAction(lang, [d.code]);
    setMsg(r.error ? errMsg(r.error) : null);
    router.refresh();
  });

  return (
    <div className="card space-y-3">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <b className="font-mono">{d.code}</b>
        <StatusBadge s={d.status} />
        {canEdit && <button type="button" className="btn-ghost ml-auto !px-2 !py-1" disabled={pending} onClick={ai}>{t("tl.aiOne")}</button>}
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        {fields.map((f) => (
          <Pair key={f} label={t(TASK_LABEL[f])} src={d.src[f]} value={v[f] ?? ""} rows={f === "title" ? 1 : 5} disabled={!canEdit}
            onChange={(x) => setV({ ...v, [f]: x })} />
        ))}
      </div>
      {canEdit && (
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="btn-ghost" disabled={pending || !v.title?.trim()} onClick={() => save(false)}>{t("tl.save")}</button>
          <button type="button" className="btn" disabled={pending || fields.some((f) => !v[f]?.trim())} onClick={() => save(true)}>{t("tl.approve")}</button>
          <span className="text-xs text-slate-500">{msg ?? t("tl.approveNote")}</span>
        </div>
      )}
    </div>
  );
}

function Pair({ label, src, value, rows, disabled, onChange }: { label: string; src: string; value: string; rows: number; disabled: boolean; onChange: (v: string) => void }) {
  return (
    <>
      <div className="text-sm">
        <p className="text-xs text-slate-400">{label}</p>
        <p className="whitespace-pre-line">{src}</p>
      </div>
      <label className="text-sm">
        <span className="text-xs text-slate-400 md:hidden">{label}</span>
        {rows > 1
          ? <textarea className="input w-full" rows={rows} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)} />
          : <input className="input w-full" value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)} />}
      </label>
    </>
  );
}
