import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { pickLang } from "@/i18n/config";
import type { MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { createUserClient } from "@/lib/supabase/server";
import type { NewsItem } from "@/lib/news/store";
import { fmtDate } from "@/components/news-card";
import { NewsEditor, RowActions, RunNow } from "./client";

type Run = { id: string; started_at: string; trigger: string; fetched: number | null; added: number | null; note: string | null };

export default async function Page({ searchParams }: { searchParams: Promise<{ sua?: string; moi?: string }> }) {
  await requireRole(["PRODUCT_OWNER", "TECH_LEAD", "EXECUTIVE"]);
  const [{ locale, t }, db, sp] = await Promise.all([getT(), createUserClient(), searchParams]);
  const { data, error } = await db.rpc("app_news_admin_list", { p_limit: 200 });
  const d = (data as { items: NewsItem[]; runs: Run[]; secret_set: boolean } | null) ?? { items: [], runs: [], secret_set: false };
  const editing = sp.sua ? d.items.find((n) => n.id === sp.sua && n.kind === "AIVAC") ?? null : null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">{t("news.admTitle")}</h1>
        <p className="text-sm text-slate-600">{t("news.admLead")}</p>
      </div>
      {error && <p className="text-sm text-red-600">{error.message}</p>}
      {!d.secret_set && <p className="text-sm text-amber-700">{t("news.admNoSecret")}</p>}

      <div className="flex flex-wrap gap-3">
        <RunNow />
        <Link href="/quan-tri/tin-tuc?moi=1" className="btn-ghost">{t("news.admNew")}</Link>
      </div>

      {(sp.moi || editing) && <NewsEditor key={editing?.id ?? "new"} item={editing} />}

      <div className="card overflow-x-auto">
        <table className="tbl">
          <thead><tr><th>{t("news.admDate")}</th><th>{t("news.admKind")}</th><th>{t("news.fTitleVi")}</th><th>{t("news.admStatus")}</th><th /></tr></thead>
          <tbody>
            {d.items.map((n) => (
              <tr key={n.id}>
                <td className="whitespace-nowrap text-xs">{fmtDate(n.published_at, locale)}</td>
                <td className="text-xs">{n.kind === "AIVAC" ? "AIVAC" : n.source_name}</td>
                <td>
                  {n.status === "PUBLISHED" ? <Link href={`/tin-tuc/${n.id}`} className="hover:text-[var(--brand)]">{pickLang(n.title, locale)}</Link> : pickLang(n.title, locale)}
                  {n.pinned && <span className="badge ml-2 bg-amber-100 text-amber-800">{t("news.pinned")}</span>}
                </td>
                <td className="text-xs">{t(`news.st.${n.status}` as MessageKey)}</td>
                <td className="whitespace-nowrap"><RowActions id={n.id} status={n.status} pinned={n.pinned} editable={n.kind === "AIVAC"} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="card overflow-x-auto">
        <h2 className="mb-2 font-semibold">{t("news.admRuns")}</h2>
        <table className="tbl">
          <thead><tr><th>{t("news.admRunAt")}</th><th>{t("news.admRunTrigger")}</th><th>{t("news.admRunFetched")}</th><th>{t("news.admRunAdded")}</th><th>{t("news.admRunNote")}</th></tr></thead>
          <tbody>
            {d.runs.map((r) => (
              <tr key={r.id}>
                <td className="whitespace-nowrap text-xs">{new Date(r.started_at).toLocaleString(locale === "vi" ? "vi-VN" : "en-GB", { timeZone: "Asia/Ho_Chi_Minh" })}</td>
                <td className="text-xs">{r.trigger}</td><td>{r.fetched ?? "—"}</td><td>{r.added ?? "—"}</td>
                <td className="text-xs text-slate-500">{r.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
