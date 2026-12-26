import Link from "next/link";
import { CHECKIN_ROLES, requireRole } from "@/lib/auth";
import { formatExamDate } from "@/lib/booking/types";
import { dateLocale } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { readRpc } from "@/lib/admin-rpc";
import { signedImage } from "@/lib/candidate/profile";
import type { Support } from "@/app/ho-so/ho-tro/shared";
import { supportText } from "../giam-sat/shared";
import { Pager, PAGE_SIZE } from "../pager";
import { DecideSupport } from "./decide-form";

const VIEWS = ["REQUESTED", "APPROVED", "REJECTED"] as const;
type Row = { id: string; name: string | null; status: string; supports: Support; granted: Support | null; details: string | null; document: string | null; created_at: string; decided_by: string | null; note: string | null; valid_until: string | null; next_exam: string | null };

export default async function SupportQueue({ searchParams }: { searchParams: Promise<{ s?: string; p?: string }> }) {
  await requireRole(CHECKIN_ROLES);
  const sp = await searchParams;
  const view = VIEWS.find((v) => v === sp.s) ?? "REQUESTED";
  const page = Math.max(1, Math.trunc(Number(sp.p)) || 1);
  const [{ t, locale }, r] = await Promise.all([getT(), readRpc<{ total: number; rows: Row[] }>("app_accommodation_queue", { p_status: view, p_limit: PAGE_SIZE, p_offset: (page - 1) * PAGE_SIZE })]);
  const docs = await Promise.all((r.data?.rows ?? []).map((x) => signedImage(x.document && `candidate-documents/${x.document}`)));
  return (
    <div className="space-y-4">
      <div><h1 className="text-2xl font-bold">{t("ew.supTitle")}</h1><p className="mt-1 max-w-3xl text-sm text-slate-600">{t("ew.supLead")}</p></div>
      <nav className="flex flex-wrap gap-2 text-sm">{VIEWS.map((v) => <Link key={v} href={`?s=${v}`} className={v === view ? "btn" : "btn-ghost"}>{t(`aid.st.${v}`)}</Link>)}</nav>
      {r.error !== undefined ? <p className="card text-red-700">{r.error}</p> : !r.data.rows.length ? <p className="card text-slate-600">{t("ew.supNone")}</p> : r.data.rows.map((x, i) => (
        <article key={x.id} className="card space-y-3 text-sm">
          <p className="flex flex-wrap gap-2"><b>{x.name}</b><span className="text-slate-500">{new Date(x.created_at).toLocaleDateString(dateLocale(locale), { timeZone: "Asia/Ho_Chi_Minh" })}</span>{x.next_exam && <span className="badge">{t("ew.supNext", { date: formatExamDate(x.next_exam, locale) })}</span>}</p>
          <p>{t("ew.supAsk")}: {supportText(t, x.supports)}</p>
          {x.details && <p className="whitespace-pre-line rounded-lg bg-slate-50 px-3 py-2">{x.details}</p>}
          {docs[i] && <a href={docs[i]!} target="_blank" rel="noreferrer" className="text-[var(--brand)] underline">{t("ew.supDoc")}</a>}
          {x.granted && <p className="text-emerald-800">{t("aid.granted")}: {supportText(t, x.granted)}</p>}
          {x.decided_by && <p className="text-slate-600">{x.decided_by}{x.note ? `: ${x.note}` : ""}</p>}
          {view === "REQUESTED" && <DecideSupport id={x.id} ask={x.supports} />}
        </article>
      ))}
      <Pager page={page} total={r.data?.total ?? 0} query={{ s: view }} />
    </div>
  );
}
