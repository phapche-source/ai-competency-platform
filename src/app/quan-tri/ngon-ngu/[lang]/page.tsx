import Link from "next/link";
import { notFound } from "next/navigation";
import { hasAnyRole, requireRole, STAFF_ROLES } from "@/lib/auth";
import { getT } from "@/i18n/server";
import { isLocale, LOCALE_LABEL } from "@/i18n/config";
import { allRows } from "@/lib/supabase/all-rows";
import { createUserClient } from "@/lib/supabase/server";
import {
  ADDED_LOCALES, itemSource, loadTranslations, statusOf, taskSource, TASK_FIELDS, TRANSLATORS, type TaskSourceRow, type TrRow,
} from "@/lib/translation/store";
import { ItemRow, TaskRow, TranslateButton, type ItemRowData, type TaskRowData } from "../client";

const PAGE = 20;
const FILTERS = ["all", "missing", "draft", "approved"] as const;

function matches(f: string, status: string) {
  if (f === "missing") return status === "MISSING";
  if (f === "draft") return status === "MACHINE_TRANSLATED" || status === "HUMAN_REVIEWED";
  if (f === "approved") return status === "APPROVED";
  return true;
}

export default async function LanguageReviewPage({ params, searchParams }: {
  params: Promise<{ lang: string }>;
  searchParams: Promise<{ tab?: string; f?: string; stage?: string; q?: string; p?: string }>;
}) {
  const { lang } = await params;
  if (!isLocale(lang) || !(ADDED_LOCALES as string[]).includes(lang)) notFound();
  const sp = await searchParams;
  const tab = sp.tab === "tasks" ? "tasks" : "items";
  const f = (FILTERS as readonly string[]).includes(sp.f ?? "") ? sp.f! : "all";
  const q = (sp.q ?? "").trim().toLowerCase();
  const stage = sp.stage ?? "";
  const page = Math.max(1, Number(sp.p) || 1);

  const user = await requireRole(STAFF_ROLES);
  const canEdit = hasAnyRole(user, TRANSLATORS);
  const { t } = await getT();
  const db = await createUserClient();
  const noKey = !process.env.ANTHROPIC_API_KEY;

  let missingIds: string[] = [];
  let itemRows: ItemRowData[] = [];
  let taskRows: TaskRowData[] = [];
  let total = 0;

  if (tab === "items") {
    const items = await allRows((a, b) => db.from("items")
      .select("id, item_code, stage_code, item_type, stem, options").neq("status", "RETIRED").order("item_code").range(a, b));
    const tr = await loadTranslations("item", items.map((i) => i.id), lang);
    const all = items.map((it) => {
      const rows = tr.get(it.id) ?? [];
      const st = statusOf(rows.filter((r) => r.field_name === "stem").length ? rows : []);
      return { it, rows, st };
    });
    missingIds = all.filter((x) => x.st === "MISSING" && itemSource(x.it).stem).map((x) => x.it.id);
    const filtered = all.filter((x) => matches(f, x.st)
      && (!stage || (x.it.stage_code ?? "") === stage)
      && (!q || x.it.item_code?.toLowerCase().includes(q) || itemSource(x.it).stem.toLowerCase().includes(q)));
    total = filtered.length;
    itemRows = filtered.slice((page - 1) * PAGE, page * PAGE).map(({ it, rows, st }) => {
      const get = (field: string) => rows.find((r: TrRow) => r.field_name === field);
      const opts = get("options")?.content_jsonb;
      return {
        id: it.id, code: it.item_code ?? it.id.slice(0, 8), stage: it.stage_code, type: it.item_type, status: st,
        src: itemSource(it),
        tr: {
          stem: get("stem")?.content ?? "", exhibit: get("exhibit")?.content ?? "",
          options: opts && typeof opts === "object" ? (opts as Record<string, string>) : {},
        },
      };
    });
  } else {
    const { data } = await db.from("practical_tasks")
      .select("id, task_code, title_en, title_vi, scenario_en, scenario_vi, expected_outputs, prohibited_actions").order("task_code").limit(1000);
    const tasks = (data ?? []) as TaskSourceRow[];
    const tr = await loadTranslations("task", tasks.map((x) => x.task_code), lang);
    const all = tasks.map((tk) => ({ tk, rows: tr.get(tk.task_code) ?? [], st: statusOf(tr.get(tk.task_code) ?? []) }));
    missingIds = all.filter((x) => x.st === "MISSING").map((x) => x.tk.task_code);
    const filtered = all.filter((x) => matches(f, x.st)
      && (!q || x.tk.task_code.toLowerCase().includes(q) || taskSource(x.tk).title.toLowerCase().includes(q)));
    total = filtered.length;
    taskRows = filtered.slice((page - 1) * PAGE, page * PAGE).map(({ tk, rows, st }) => ({
      code: tk.task_code, status: st, src: taskSource(tk),
      tr: Object.fromEntries(TASK_FIELDS.map((fl) => [fl, rows.find((r) => r.field_name === fl)?.content ?? ""])),
    }));
  }

  const pages = Math.max(1, Math.ceil(total / PAGE));
  const href = (o: Record<string, string | number>) => {
    const p = new URLSearchParams({ tab, f, ...(stage ? { stage } : {}), ...(q ? { q } : {}), p: String(page), ...Object.fromEntries(Object.entries(o).map(([k, v]) => [k, String(v)])) });
    return `/quan-tri/ngon-ngu/${lang}?${p}`;
  };
  const fLabel = { all: t("tl.fAll"), missing: t("tl.fMissing"), draft: t("tl.fDraft"), approved: t("tl.fApproved") };

  return (
    <div className="space-y-4">
      <Link href="/quan-tri/ngon-ngu" className="text-sm text-slate-500 hover:underline">{t("tl.back")}</Link>
      <div className="card space-y-3">
        <h1 className="text-xl font-bold">{t("tl.reviewTitle", { lang: LOCALE_LABEL[lang] })}</h1>
        <div className="flex flex-wrap gap-2">
          <Link className={tab === "items" ? "btn" : "btn-ghost"} href={`/quan-tri/ngon-ngu/${lang}?tab=items`}>{t("tl.tabItems")}</Link>
          <Link className={tab === "tasks" ? "btn" : "btn-ghost"} href={`/quan-tri/ngon-ngu/${lang}?tab=tasks`}>{t("tl.tabTasks")}</Link>
        </div>
        {noKey && <p className="rounded bg-amber-50 px-3 py-2 text-sm text-amber-800">{t("tl.noKey")}</p>}
        {!canEdit && <p className="rounded bg-slate-50 px-3 py-2 text-sm text-slate-600">{t("tl.errRole")}</p>}
        {canEdit && !noKey && missingIds.length > 0 && (
          <TranslateButton kind={tab} lang={lang} ids={missingIds} label={tab === "items" ? t("tl.translateItems") : t("tl.translateTasks")} />
        )}
        <form className="flex flex-wrap items-end gap-2 text-sm" action={`/quan-tri/ngon-ngu/${lang}`}>
          <input type="hidden" name="tab" value={tab} />
          <select name="f" defaultValue={f} className="input !w-auto">
            {FILTERS.map((x) => <option key={x} value={x}>{fLabel[x]}</option>)}
          </select>
          {tab === "items" && (
            <select name="stage" defaultValue={stage} className="input !w-auto" aria-label={t("tl.stage")}>
              <option value="">{t("tl.stage")}: {t("tl.fAll")}</option>
              <option value="THEORY">THEORY</option>
              <option value="PRACTICAL">PRACTICAL</option>
            </select>
          )}
          <input name="q" defaultValue={sp.q ?? ""} placeholder={t("tl.search")} className="input !w-56" />
          <button className="btn-ghost">{t("tl.filter")}</button>
        </form>
      </div>

      {total === 0 && <p className="card text-sm text-slate-500">{t("tl.empty")}</p>}
      {itemRows.map((d) => <ItemRow key={`${d.id}-${d.status}-${d.tr.stem.length}`} lang={lang} d={d} canEdit={canEdit} />)}
      {taskRows.map((d) => <TaskRow key={`${d.code}-${d.status}-${(d.tr.title ?? "").length}`} lang={lang} d={d} canEdit={canEdit} />)}

      {pages > 1 && (
        <div className="flex items-center justify-center gap-3 text-sm">
          {page > 1 && <Link className="btn-ghost" href={href({ p: page - 1 })}>{t("common.prev")}</Link>}
          <span>{t("tl.page", { n: page, total: pages })}</span>
          {page < pages && <Link className="btn-ghost" href={href({ p: page + 1 })}>{t("common.next")}</Link>}
        </div>
      )}
    </div>
  );
}
