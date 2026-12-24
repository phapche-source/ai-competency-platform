"use server";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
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
