import type { NextRequest } from "next/server";
import { failure, reply, sameOrigin, UUID } from "@/lib/exam/api";
import { getSessionUser } from "@/lib/auth";
import { getT } from "@/i18n/server";
import { uploadSubmissionFile } from "@/lib/exam/practical";
import { checkFile } from "@/lib/exam/file-check";
import { examCall } from "@/lib/exam/theory";
import { MAX_FILE, FILE_TYPES, validSeq } from "@/lib/exam/validate";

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
  if (!validSeq(seq) || !(file instanceof File) || !file.size || file.size > MAX_FILE || !FILE_TYPES.test(file.type))
    return reply({ ok: false, outcome: "drop", error: t("prac.fileHint") });
  try {
    const check = checkFile(Buffer.from(await file.arrayBuffer()), file.type, file.name);
    const why = check.reasons.map((r) => t(`live.file.${r}`)).join(" ");
    // A damaged file is not kept: the candidate can send it again at once.
    if (check.verdict === "BROKEN") return reply({ ok: false, outcome: "drop", error: `${t("live.fileBroken", { name: file.name })} ${why}` });
    const path = await uploadSubmissionFile(user.id, sessionId, seq, file);
    await examCall("app_file_check_save", {
      p_session: sessionId, p_seq: seq, p_path: path, p_name: file.name, p_size: file.size, p_sha256: check.sha256, p_verdict: check.verdict, p_reasons: check.reasons,
    });
    if (check.verdict === "SUSPECT") return reply({ ok: false, outcome: "drop", error: `${t("live.fileHeld", { name: file.name })} ${why}` });
    return reply({ ok: true, path });
  } catch (e) {
    return failure(e, "exam.errSave");
  }
}
