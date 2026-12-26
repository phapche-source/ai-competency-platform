"use client";
import { useState, useTransition } from "react";
import { useT } from "@/i18n/client";
import { launchAction } from "@/lib/learn/launch";

/** An imported package in a frame that cannot reach the visitor's session, whatever code the package contains. */
export function PackageFrame({ lesson, pkg }: { lesson?: string; pkg?: string }) {
  const { t } = useT();
  const [run, setRun] = useState<Awaited<ReturnType<typeof launchAction>>>();
  const [pending, start] = useTransition();
  return (
    <div className="space-y-2">
      {!run?.url && <button type="button" className="btn" disabled={pending} onClick={() => start(async () => setRun(await launchAction(lesson ?? null, pkg ?? null)))}>{t(pkg ? "ln.pkTry" : "ln.openPkg")}</button>}
      {run?.error && <p className="text-sm text-red-700">{run.error}</p>}
      {run?.url && <iframe src={run.url} title={run.title} sandbox="allow-scripts allow-forms allow-popups" allow="autoplay; fullscreen" className="h-[70vh] w-full rounded-lg border border-slate-200 bg-white" />}
      {lesson && <p className="text-xs text-slate-500">{t("ln.pkgNote")}</p>}
    </div>
  );
}
