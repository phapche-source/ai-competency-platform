import "server-only";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { MAX_ROSTER, PROGRAM, type Confirmed, type Preview } from "@/app/quan-tri/don-vi/shared";
import { getT } from "@/i18n/server";
import { rpc } from "@/lib/rpc";
import { UUID } from "@/lib/rpc-error";
import { parseRoster, type RosterRow } from "./roster-xlsx";

/** Checks a list (an Excel file, or a class already in the portal) against one exam shift. Nothing is booked yet. */
export async function previewBatch(form: FormData, org: string | null): Promise<{ error?: string; preview?: Preview }> {
  const { t } = await getT();
  const [slot, framework, cohort] = ["slot", "framework", "cohort"].map((k) => String(form.get(k) ?? ""));
  if (!UUID.test(slot) || !PROGRAM[framework]) return { error: t("ops.badInput") };

  let rows: RosterRow[], fileName: string;
  if (UUID.test(cohort)) {
    const r = await rpc<RosterRow[]>("app_partner_cohort_roster", { p_cohort: cohort });
    if (r.error) return { error: r.error };
    rows = r.data ?? [];
    fileName = String(form.get("cohort_name") ?? "").slice(0, 200);
  } else {
    const file = form.get("file");
    if (!(file instanceof File) || !file.size) return { error: t(org ? "ops.badInput" : "pt.rgNeed") };
    const parsed = file.size > 5 * 1024 * 1024 ? null : await file.arrayBuffer().then(parseRoster).catch(() => null);
    if (!parsed) return { error: t("ops.badFile") };
    if (parsed.missing.length) return { error: t("ops.missingCols", { list: parsed.missing.join(", ") }) };
    rows = parsed.rows;
    fileName = file.name.slice(0, 200);
  }
  if (!rows.length) return { error: t("ops.noRows") };
  if (rows.length > MAX_ROSTER) return { error: t("ops.tooMany", { n: MAX_ROSTER }) };

  const { data, error } = await rpc<Preview>("aivac_partner_batch_preview", {
    p_payload: { ...(org ? { org_id: org } : {}), session_id: slot, framework_code: framework, program_code: PROGRAM[framework], file_name: fileName, idempotency_key: randomUUID(), rows },
  });
  return error || !data ? { error: error ?? undefined } : { preview: data };
}

export async function confirmBatch(batchId: string, path: string): Promise<{ error?: string; done?: Confirmed }> {
  if (!UUID.test(batchId)) return { error: (await getT()).t("adm.err.BAD_PARAM") };
  const { data, error } = await rpc<Confirmed>("aivac_partner_batch_confirm", { p_batch_id: batchId });
  if (error || !data) return { error: error ?? undefined };
  revalidatePath(path, "layout");
  return { done: data };
}
