import Link from "next/link";
import { getT } from "@/i18n/server";

export const PAGE_SIZE = 50;

/** The page asked for in the URL, kept within what exists. */
export function pageNumber(value: string | undefined, total: number) {
  return Math.min(Math.max(1, Math.trunc(Number(value)) || 1), Math.max(1, Math.ceil(total / PAGE_SIZE)));
}

/** Previous and next links that keep the current filters. */
export async function Pager({ page, total, query }: { page: number; total: number; query: Record<string, string | undefined> }) {
  const pages = Math.ceil(total / PAGE_SIZE);
  if (pages < 2) return null;
  const { t } = await getT();
  const href = (p: number) => `?${new URLSearchParams({ ...(Object.fromEntries(Object.entries(query).filter(([, v]) => v)) as Record<string, string>), p: String(p) })}`;
  return (
    <nav className="flex items-center justify-center gap-3 text-sm">
      {page > 1 && <Link className="btn-ghost" href={href(page - 1)}>{t("adm.prev")}</Link>}
      <span className="text-slate-500">{t("tl.page", { n: page, total: pages })}</span>
      {page < pages && <Link className="btn-ghost" href={href(page + 1)}>{t("adm.next")}</Link>}
    </nav>
  );
}
