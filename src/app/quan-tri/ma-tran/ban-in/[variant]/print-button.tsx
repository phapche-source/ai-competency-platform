"use client";
import { useT } from "@/i18n/client";
export function PrintButton() {
  const { t } = useT();
  return <button type="button" className="btn text-sm print:hidden" onClick={() => window.print()}>{t("acad.fm.print")}</button>;
}
