"use server";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { getT } from "@/i18n/server";
import { rpcError, type ActionResult } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";

export async function saveRoundAction(f: FormData): Promise<ActionResult> {
  await requireRole(["EXAM_OPS", "PRODUCT_OWNER"]);
  const { t } = await getT();
  const text = (k: string) => String(f.get(k) ?? "").trim();
  const time = (k: string) => (text(k) ? `${text(k)}:00+07:00` : "");
  const supabase = await createUserClient();
  const { error } = await supabase.rpc("app_trial_round_save", {
    p_payload: {
      id: text("id"), code: text("code"), title: text("title"), populations: f.getAll("populations").map(String), opens_at: time("opens_at"), closes_at: time("closes_at"),
      access_code: text("access_code"), max_attempts: text("max_attempts"), guardian_mode: text("guardian_mode"),
      require_profile: f.get("require_profile") === "on", is_active: f.get("is_active") === "on",
    },
  });
  if (error) return { error: rpcError(t, error) };
  revalidatePath("/quan-tri/dot-thi-thu");
  return { ok: t("desk.saved") };
}
