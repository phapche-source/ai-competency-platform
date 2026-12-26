"use server";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { readRpc } from "@/lib/admin-rpc";
import { createUserClient } from "@/lib/supabase/server";

type Expired = { id: string; paths: (string | null)[] };

/** Deletes portrait + CCCD photos of bookings whose exam was more than 12 months ago (retention under Law 91/2025/QH15). */
export async function purgeExpiredAction(): Promise<{ done: number; error?: string }> {
  await requireRole(["DPO", "PRODUCT_OWNER"]);
  const supabase = await createUserClient();
  const { data, error } = await supabase.rpc("app_docs_expired", { p_months: 12 });
  if (error) return { done: 0, error: error.message };
  let done = 0;
  for (const b of (data as Expired[] | null) ?? []) {
    const paths = b.paths.filter((p): p is string => !!p).map((p) => p.replace(/^candidate-documents\//, ""));
    if (paths.length) {
      const rm = await supabase.storage.from("candidate-documents").remove(paths);
      if (rm.error) return { done, error: rm.error.message };
    }
    const mk = await supabase.rpc("app_docs_mark_purged", { p_booking_id: b.id });
    if (mk.error) return { done, error: mk.error.message };
    done++;
  }
  revalidatePath("/quan-tri/luu-tru-anh");
  return { done };
}

/** Deletes monitoring photos past the approved keeping time, up to 200 per press. The database refuses while no time is approved. */
export async function purgePhotosAction(): Promise<{ done: number; error?: string }> {
  await requireRole(["DPO", "PRODUCT_OWNER"]);
  const due = await readRpc<{ rows: { id: string; path: string }[] }>("app_proctor_photos_due", { p_limit: 200 });
  if (due.error !== undefined) return { done: 0, error: due.error };
  if (!due.data.rows.length) return { done: 0 };
  const supabase = await createUserClient();
  const paths = due.data.rows.map((x) => x.path.replace(/^proctoring\//, ""));
  const rm = await supabase.storage.from("proctoring").remove(paths);
  if (rm.error) return { done: 0, error: rm.error.message };
  // Only photos that are really gone are marked: storage skips files it may not delete without an error.
  const gone = new Set((rm.data ?? []).map((x) => x.name));
  const mark = await readRpc<number>("app_proctor_photos_purged", { p_ids: due.data.rows.filter((_, i) => gone.has(paths[i])).map((x) => x.id) });
  revalidatePath("/quan-tri/luu-tru-anh");
  return mark.error !== undefined ? { done: 0, error: mark.error } : { done: mark.data };
}
