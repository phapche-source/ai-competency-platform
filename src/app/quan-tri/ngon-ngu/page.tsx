import Link from "next/link";
import { requireRole, STAFF_ROLES, hasAnyRole } from "@/lib/auth";
import { getT } from "@/i18n/server";
import { LOCALE_LABEL, LOCALE_ENGLISH } from "@/i18n/config";
import { candidateMessages, shipped } from "@/i18n/ui-bundle";
import { allRows } from "@/lib/supabase/all-rows";
import { createUserClient } from "@/lib/supabase/server";
import { ADDED_LOCALES, countTr, TRANSLATORS, uiKeysDone } from "@/lib/translation/store";
import { TranslateAllUi, TranslateButton } from "./client";

export const metadata = { title: "Ngôn ngữ · AIVAC" };

export default async function LanguagesPage() {
  const user = await requireRole(STAFF_ROLES);
  const canEdit = hasAnyRole(user, TRANSLATORS);
  const { t } = await getT();
  const db = await createUserClient();

  const locales = await db.from("locales").select("locale_code, is_active");
  const ready = !locales.error && (locales.data ?? []).filter((l: { is_active: boolean }) => l.is_active).length >= 15;

  const allKeys = Object.keys(candidateMessages());
  const [items, tasks] = await Promise.all([
    allRows<{ id: string }>((a, b) => db.from("items").select("id").neq("status", "RETIRED").order("id").range(a, b)),
    db.from("practical_tasks").select("task_code").limit(1000),
  ]);
  const itemIds = items.map((r) => r.id);
  const taskCodes = (tasks.data ?? []).map((r: { task_code: string }) => r.task_code);

  const rows = ready ? await Promise.all(ADDED_LOCALES.map(async (l) => {
    const [dbDone, ship, itTotal, itOk, tkTotal, tkOk] = await Promise.all([
      uiKeysDone(l), shipped(l), countTr("item", "stem", l), countTr("item", "stem", l, "APPROVED"),
      countTr("task", "title", l), countTr("task", "title", l, "APPROVED"),
    ]);
    const done = new Set([...dbDone, ...Object.keys(ship)]);
    return { l, missingUi: allKeys.filter((k) => !done.has(k)), uiDone: allKeys.filter((k) => done.has(k)).length, itTotal, itOk, tkTotal, tkOk };
  })) : [];

  // Untranslated items/tasks per language are computed on the review page; here the buttons work on everything missing.
  const noKey = !process.env.ANTHROPIC_API_KEY;

  return (
    <div className="space-y-4">
      <div className="card space-y-2">
        <h1 className="text-xl font-bold">{t("tl.title")}</h1>
        <p className="text-sm text-slate-600">{t("tl.lead")}</p>
        <p className="text-xs text-slate-500">{t("tl.uiNote")}</p>
        {!ready && <p className="rounded bg-amber-50 px-3 py-2 text-sm text-amber-800">{t("tl.notReady")}</p>}
        {noKey && <p className="rounded bg-amber-50 px-3 py-2 text-sm text-amber-800">{t("tl.noKey")}</p>}
        {!canEdit && <p className="rounded bg-slate-50 px-3 py-2 text-sm text-slate-600">{t("tl.errRole")}</p>}
        {ready && canEdit && !noKey && (
          <TranslateAllUi jobs={rows.filter((r) => r.missingUi.length).map((r) => ({ lang: r.l, keys: r.missingUi }))} />
        )}
      </div>

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs uppercase text-slate-500">
              <th className="py-2">{t("tl.language")}</th><th>{t("tl.ui")}</th><th>{t("tl.items")}</th><th>{t("tl.tasks")}</th><th />
            </tr>
          </thead>
          <tbody>
            <tr className="border-t"><td className="py-2">Tiếng Việt · English</td><td colSpan={4} className="text-slate-500">{t("tl.builtIn")}</td></tr>
            {rows.map((r) => (
              <tr key={r.l} className="border-t align-top">
                <td className="py-2"><b>{LOCALE_LABEL[r.l]}</b><div className="text-xs text-slate-500">{LOCALE_ENGLISH[r.l]}</div></td>
                <td className="py-2">
                  {r.uiDone}/{allKeys.length}
                  {canEdit && !noKey && r.missingUi.length > 0 && <TranslateButton kind="ui" lang={r.l} ids={r.missingUi} label={t("tl.translateUi")} />}
                </td>
                <td className="py-2">{r.itOk} / {r.itTotal} / {itemIds.length}</td>
                <td className="py-2">{r.tkOk} / {r.tkTotal} / {taskCodes.length}</td>
                <td className="py-2"><Link className="btn-ghost !px-2 !py-1 text-xs" href={`/quan-tri/ngon-ngu/${r.l}`}>{t("tl.review")}</Link></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
