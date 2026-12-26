"use client";
import { useT } from "@/i18n/client";

/** Shown at once while the next page is being prepared. */
export default function Loading() {
  const { t } = useT();
  return (
    <div className="mx-auto max-w-4xl space-y-4" role="status" aria-label={t("sys.loading")}>
      <div className="skeleton h-8 w-2/3" />
      <div className="skeleton h-4 w-full" />
      <div className="skeleton h-4 w-5/6" />
      <div className="grid gap-4 pt-4 sm:grid-cols-2">
        <div className="skeleton h-36" /><div className="skeleton h-36" />
      </div>
      <p className="text-sm text-slate-500">{t("sys.loading")}</p>
    </div>
  );
}
