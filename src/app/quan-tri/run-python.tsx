"use client";
import { useEffect, useRef, useState } from "react";
import { useT } from "@/i18n/client";

type File = { name: string; url: string };

/** Notebook cells become one script; lines for the notebook program itself (% and !) are dropped. */
function script(name: string, text: string): string {
  if (!name.endsWith(".ipynb")) return text;
  const cells = (JSON.parse(text) as { cells?: { cell_type: string; source: string | string[] }[] }).cells ?? [];
  return cells.filter((c) => c.cell_type === "code").map((c) => [c.source].flat().join("").split("\n").filter((l) => !/^\s*[%!]/.test(l)).join("\n")).join("\n\n");
}

/** Runs one submitted Python file again, with the other text files of the same task next to it. */
export function RunPython({ file, others }: { file: File; others: File[] }) {
  const { t } = useT();
  const [out, setOut] = useState<string | null>(null);
  const [job, setJob] = useState<{ code: string; files: { name: string; text: string }[] } | null>(null);
  const frame = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    if (!job) return;
    const done = (s: string) => { setOut(s); setJob(null); };
    const on = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow) return;
      if (e.data?.ready) frame.current?.contentWindow?.postMessage(job, "*");
      else if (typeof e.data?.python === "string") done(e.data.python || t("pr.runEmpty"));
    };
    addEventListener("message", on);
    const timer = setTimeout(() => done(t("pr.runTimeout")), 60_000);
    return () => { removeEventListener("message", on); clearTimeout(timer); };
  }, [job, t]);

  const start = async () => {
    setOut(null);
    try {
      const read = async (f: File) => {
        const r = await fetch(`${f.url}?raw=1`);
        if (!r.ok) throw new Error(await r.text());
        return r.text();
      };
      const [text, ...rest] = await Promise.all([file, ...others].map(read));
      setJob({ code: script(file.name, text), files: others.map((f, i) => ({ name: f.name, text: rest[i] })) });
    } catch (e) { setOut(e instanceof Error ? e.message : String(e)); }
  };
  return (
    <div className="space-y-2">
      <button type="button" className="btn-ghost !px-3 !py-1 text-xs" disabled={!!job} onClick={() => void start()}>{job ? t("pr.running") : t("pr.run")}</button>
      <p className="text-xs text-slate-500">{t("pr.runNote")}</p>
      {job && <iframe ref={frame} src="/api/chay-ma" sandbox="allow-scripts" title={t("pr.run")} className="hidden" />}
      {out !== null && <pre role="status" className="max-h-80 overflow-auto whitespace-pre-wrap rounded bg-slate-900 p-3 text-xs text-slate-100">{out}</pre>}
    </div>
  );
}
