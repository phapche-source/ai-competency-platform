"use server";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { getT } from "@/i18n/server";
import { rpcError, type ActionResult } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";
import { scan } from "@/lib/work/scan";

/** Checks the next files nobody has opened yet, so that the first marker does not have to find the problem. */
export async function checkFilesAction(): Promise<ActionResult> {
  await requireRole(["EXAM_OPS", "EXAM_BOARD"]);
  const [{ t }, supabase] = await Promise.all([getT(), createUserClient()]);
  const { data, error } = await supabase.rpc("app_file_board");
  if (error) return { error: rpcError(t, error) };
  let done = 0, held = 0;
  for (const path of (data as { unchecked: string[] }).unchecked.slice(0, 20)) {
    const file = await supabase.storage.from("practical-submissions").download(path.replace(/^practical-submissions\//, ""));
    if (!file.data) continue;
    const r = await scan(path, await file.data.arrayBuffer());
    const saved = await supabase.rpc("app_file_record", { p_path: path, p_size: r.size, p_sha256: r.sha256, p_verdict: r.verdict, p_findings: r.findings });
    if (saved.error) return { error: rpcError(t, saved.error) };
    done++;
    if (r.verdict === "BLOCKED") held++;
  }
  revalidatePath("/quan-tri/tep");
  return { ok: t("pr.checkedNow", { n: done, b: held }), refreshed: done > 0 };
}
