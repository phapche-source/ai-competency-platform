"use client";
import { useT } from "@/i18n/client";

/** A cell that starts like a formula is kept as text when the file is opened in a spreadsheet. */
const cell = (v: string) => `"${(/^[=+\-@\t\r]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`;

export function DossierTools({ name, rows }: { name: string; rows: string[][] }) {
  const { t } = useT();
  return (
    <div className="flex flex-wrap gap-2 print:hidden">
      <button type="button" className="btn" onClick={() => window.print()}>{t("ew.dsPrint")}</button>
      <button type="button" className="btn-ghost" onClick={() => {
        const url = URL.createObjectURL(new Blob(["\ufeff", rows.map((r) => r.map(cell).join(",")).join("\r\n")], { type: "text/csv" }));
        const a = document.createElement("a");
        a.href = url; a.download = name; a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }}>{t("ew.dsCsv")}</button>
    </div>
  );
}
