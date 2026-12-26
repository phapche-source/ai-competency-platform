import { notFound } from "next/navigation";
import { PrintButton } from "@/components/print-button";
import { getT } from "@/i18n/server";
import { vnTime } from "@/lib/ops/dates";
import { UUID } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";

type Receipt = {
  code: string; level: string; name: string | null;
  tasks: { seq: number; version: number; text_chars: number; text_sha256: string; submitted_at: string; manifest_sha256: string; files: { name: string; size: number | null; sha256: string | null }[] }[];
};

export default async function ReceiptPage({ params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await params;
  if (!UUID.test(sessionId)) notFound();
  const [{ t, locale }, supabase] = await Promise.all([getT(), createUserClient()]);
  const { data, error } = await supabase.rpc("app_practical_receipt", { p_session_id: sessionId });
  if (error) notFound();
  const d = data as Receipt;
  return (
    <div className="mx-auto max-w-3xl space-y-4 text-sm">
      <h1 className="text-2xl font-bold">{t("pf.receipt")}</h1>
      <p className="text-slate-600">{t("pf.receiptLead")}</p>
      <p>{t("pf.code")}: <b>{d.code}</b>{d.name && <> · {t("pf.name")}: <b>{d.name}</b></>} · {t("pf.level")}: <b>{d.level}</b></p>
      {!d.tasks.length && <p className="card">{t("pf.none")}</p>}
      {d.tasks.map((x) => (
        <section key={`${x.seq}-${x.version}`} className="card space-y-2">
          <h2 className="text-base font-semibold">{t("prac.taskN", { n: x.seq })}{x.version > 1 && ` · ${t("pf.version", { n: x.version })}`}</h2>
          <p>{t("pf.at")}: <b>{vnTime(locale, x.submitted_at)}</b></p>
          <p>{t("pf.text")}: {t("pf.chars", { n: x.text_chars })} <span className="block break-all font-mono text-xs text-slate-500">{x.text_sha256}</span></p>
          {x.files.map((f, i) => <p key={i}>{t("pf.file")}: <b className="break-all">{f.name}</b>{f.size != null && ` · ${(f.size / 1024).toLocaleString(locale === "en" ? "en-GB" : "vi-VN", { maximumFractionDigits: 1 })} KB`}<span className="block break-all font-mono text-xs text-slate-500">{f.sha256 ?? "—"}</span></p>)}
          <p>{t("pf.manifest")}: <span className="break-all font-mono text-xs">{x.manifest_sha256}</span></p>
        </section>
      ))}
      <PrintButton label={t("pf.print")} />
    </div>
  );
}
