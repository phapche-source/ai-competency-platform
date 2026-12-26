"use server";
import { revalidatePath } from "next/cache";
import { getT } from "@/i18n/server";
import { field, rpc } from "@/lib/rpc";
import type { ActionResult } from "@/lib/rpc-error";
import { parseRoster } from "./roster-xlsx";

export async function importCohortAction(f: FormData): Promise<ActionResult> {
  const { t } = await getT();
  const file = f.get("file");
  if (!(file instanceof File) || !file.size || file.size > 5 * 1024 * 1024) return { error: t("ops.badFile") };
  const parsed = await file.arrayBuffer().then(parseRoster).catch(() => null);
  if (!parsed) return { error: t("ops.badFile") };
  if (parsed.missing.length) return { error: t("ops.missingCols", { list: parsed.missing.join(", ") }) };
  const { data, error } = await rpc<{ added: number; updated: number; bad: { row: number }[] }>("app_partner_cohort_import", { p_cohort: field(f, "cohort_id"), p_rows: parsed.rows });
  if (error || !data) return { error: error ?? undefined };
  revalidatePath("/doi-tac", "layout");
  return { ok: t("pt.clImported", { added: data.added, updated: data.updated }) + (data.bad.length ? t("pt.clBad", { rows: data.bad.map((b) => b.row).join(", ") }) : "") };
}
