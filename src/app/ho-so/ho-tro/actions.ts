"use server";
import { revalidatePath } from "next/cache";
import { getSessionUser } from "@/lib/auth";
import { examErrorText, getT } from "@/i18n/server";
import { examCall } from "@/lib/exam/theory";
import { createUserClient } from "@/lib/supabase/server";
import { UUID, type ActionResult } from "@/lib/rpc-error";

const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" };

export async function sendSupportAction(f: FormData): Promise<ActionResult> {
  const { t } = await getT();
  const user = await getSessionUser();
  if (!user) return { error: t("exam.errors.NOT_AUTHENTICATED") };
  const doc = f.get("document");
  let path: string | null = null;
  if (doc instanceof File && doc.size) {
    if (!EXT[doc.type] || doc.size > 5 * 1024 * 1024) return { error: t("aid.docHint") };
    path = `${user.id}/support-${Date.now()}.${EXT[doc.type]}`;
    const { error } = await (await createUserClient()).storage.from("candidate-documents").upload(path, doc, { contentType: doc.type });
    if (error) return { error: t("common.error") };
  }
  const on = (k: string) => f.get(k) === "on";
  try {
    await examCall("app_accommodation_request", {
      p_supports: { extra_percent: on("extra") ? Number(f.get("extra_percent")) || 25 : null, large_text: on("large_text"), read_aloud: on("read_aloud"), captions: on("captions"), venue_note: String(f.get("venue_note") ?? "") },
      p_details: String(f.get("details") ?? ""), p_document: path, p_consent: on("consent"),
    });
  } catch (e) {
    return { error: await examErrorText(e, "exam.errSave") };
  }
  revalidatePath("/ho-so/ho-tro");
  return { ok: t("aid.sent") };
}

export async function withdrawSupportAction(f: FormData): Promise<ActionResult> {
  const { t } = await getT();
  const id = String(f.get("id") ?? "");
  if (!UUID.test(id)) return { error: t("exam.errParam") };
  try {
    await examCall("app_accommodation_withdraw", { p_id: id });
  } catch (e) {
    return { error: await examErrorText(e, "exam.errSave") };
  }
  revalidatePath("/ho-so/ho-tro");
  return { ok: t("aid.withdrawn") };
}
