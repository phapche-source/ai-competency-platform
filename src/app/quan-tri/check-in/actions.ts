"use server";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { getT } from "@/i18n/server";
import { createUserClient } from "@/lib/supabase/server";
import { compareFaces } from "@/lib/proctor/face-match";

const ROLES = ["EXAM_OPS", "PRODUCT_OWNER", "EXAM_BOARD"];

/** Camera photo at the desk vs the portrait the candidate submitted for this booking. */
export async function compareAtDeskAction(form: FormData): Promise<{ score: number | null; reason?: string }> {
  await requireRole(ROLES);
  const ref = String(form.get("portrait_ref") ?? "");
  const photo = form.get("photo");
  if (!ref || !(photo instanceof File) || photo.size === 0) return { score: null, reason: "missing" };
  const [bucket, ...rest] = ref.split("/");
  const supabase = await createUserClient();
  const { data } = await supabase.storage.from(bucket).download(rest.join("/"));
  if (!data) return { score: null, reason: "no_reference" };
  const m = await compareFaces(new Uint8Array(await data.arrayBuffer()), new Uint8Array(await photo.arrayBuffer()));
  return { score: m.score, reason: m.reason };
}

export async function decideAction(form: FormData): Promise<{ error?: string; ok?: boolean }> {
  await requireRole(ROLES);
  const supabase = await createUserClient();
  const score = String(form.get("score") ?? "");
  const { error } = await supabase.rpc("app_checkin_decide", {
    p_booking_id: String(form.get("booking_id") ?? ""),
    p_decision: String(form.get("decision") ?? ""),
    p_note: String(form.get("note") ?? "") || null,
    p_face_score: score ? Number(score) : null,
  });
  if (error) {
    const day = error.message.match(/NOT_EXAM_DAY: (\S+)/)?.[1];
    return { error: day ? (await getT()).t("ops.ciNotToday", { date: day }) : error.message };
  }
  revalidatePath("/quan-tri/check-in");
  return { ok: true };
}
