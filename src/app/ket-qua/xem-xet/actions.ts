"use server";
import { revalidatePath } from "next/cache";
import { examErrorText, getT } from "@/i18n/server";
import { examCall } from "@/lib/exam/theory";
import { UUID, type ActionResult } from "@/lib/rpc-error";

export async function replyCaseAction(f: FormData): Promise<ActionResult> {
  const { t } = await getT();
  const id = String(f.get("id") ?? "");
  if (!UUID.test(id)) return { error: t("exam.errParam") };
  try {
    await examCall("app_case_reply", { p_id: id, p_body: String(f.get("body") ?? "") });
  } catch (e) {
    return { error: await examErrorText(e, "exam.errSave") };
  }
  revalidatePath("/ket-qua/xem-xet");
  return { ok: t("cs.sent") };
}
