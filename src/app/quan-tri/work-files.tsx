"use client";
import { useState } from "react";
import { useT } from "@/i18n/client";

/** Submitted files, opened inside the page. `mark` is printed across the viewer so a photo of the screen can be traced. */
export function WorkFiles({ sessionId, seq, files, mark }: { sessionId: string; seq: number | null; files: string[]; mark: string }) {
  const { t } = useT();
  const [open, setOpen] = useState<number | null>(null);
  if (!files.length) return null;
  const name = (f: string) => f.split("/").pop()?.replace(/^\d+-/, "") ?? f;
  const src = `/api/bai-lam/${sessionId}/${seq ?? 0}/${open}`;
  const kind = open === null ? "" : name(files[open]).toLowerCase().split(".").pop() ?? "";
  return (
    <div className="space-y-2 text-sm">
      <p className="font-semibold">{t("adm.rtFiles")}</p>
      <div className="flex flex-wrap gap-2">
        {files.map((f, i) => (
          <button key={f} type="button" aria-expanded={open === i} className={`btn-ghost !px-3 !py-1 text-xs ${open === i ? "!border-[var(--brand)]" : ""}`} onClick={() => setOpen(open === i ? null : i)}>{name(f)}</button>
        ))}
      </div>
      {open !== null && (
        <div className="relative overflow-hidden rounded-lg border border-slate-200 bg-white" onContextMenu={(e) => e.preventDefault()}>
          {["png", "jpg", "jpeg", "webp", "gif"].includes(kind)
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={src} alt={name(files[open])} className="mx-auto max-h-[70vh]" draggable={false} />
            : ["mp4", "webm", "mov"].includes(kind) ? <video src={src} controls controlsList="nodownload" className="max-h-[70vh] w-full" />
            : ["mp3", "wav", "m4a"].includes(kind) ? <audio src={src} controls controlsList="nodownload" className="w-full" />
            : <iframe key={open} src={kind === "pdf" ? `${src}#toolbar=0` : src} title={name(files[open])} className="h-[70vh] w-full" />}
          <p aria-hidden className="pointer-events-none absolute bottom-3 right-6 select-none text-lg font-semibold text-slate-900/20">{mark}</p>
        </div>
      )}
      <p className="text-xs text-slate-500">{t("mr.fileNote")}</p>
    </div>
  );
}
