import type { NextRequest } from "next/server";
import { failure, reply, sameOrigin, UUID } from "@/lib/exam/api";
import { getSessionUser } from "@/lib/auth";
import { getT } from "@/i18n/server";
import { uploadSubmissionFile } from "@/lib/exam/practical";
import { validSeq } from "@/lib/exam/validate";

const MAX_FILE = 20 * 1024 * 1024;
const TYPES = /^(application\/(pdf|zip|x-zip-compressed|msword|vnd\.openxmlformats-officedocument\.[\w.]+|vnd\.ms-excel|vnd\.ms-powerpoint)|image\/(png|jpeg|webp)|text\/(plain|csv|markdown)|video\/(mp4|webm|quicktime))$/;

/** One file attached to a practical task. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await params;
  if (!UUID.test(sessionId) || !sameOrigin(req)) return reply({ error: "BAD_REQUEST" }, 400);
  const { t } = await getT();
  const user = await getSessionUser();
  if (!user) return reply({ ok: false, outcome: "auth", error: t("exam.errors.NOT_AUTHENTICATED") });
  if (Number(req.headers.get("content-length") ?? 0) > MAX_FILE + 100_000) return reply({ ok: false, outcome: "drop", error: t("prac.fileHint") });
  const form = await req.formData().catch(() => null);
  const seq = Number(form?.get("seq"));
  const file = form?.get("file");
  if (!validSeq(seq) || !(file instanceof File) || !file.size || file.size > MAX_FILE || !TYPES.test(file.type))
    return reply({ ok: false, outcome: "drop", error: t("prac.fileHint") });
  try {
    return reply({ ok: true, path: await uploadSubmissionFile(user.id, sessionId, seq, file) });
  } catch (e) {
    return failure(e, "exam.errSave");
  }
}
