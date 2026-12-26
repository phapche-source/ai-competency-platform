import type { NextRequest } from "next/server";
import { failure, reply, sameOrigin, UUID } from "@/lib/exam/api";
import { getSessionUser } from "@/lib/auth";
import { getT } from "@/i18n/server";
import { uploadPolicy, uploadSubmissionFile } from "@/lib/exam/practical";
import type { MessageKey } from "@/i18n/config";
import { ext } from "@/lib/work/render";
import { scan } from "@/lib/work/scan";
import { validSeq } from "@/lib/exam/validate";

const MAX_FILE = 20 * 1024 * 1024;

/** One file attached to a practical task. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await params;
  if (!UUID.test(sessionId) || !sameOrigin(req)) return reply({ error: "BAD_REQUEST" }, 400);
  const { t } = await getT();
  const user = await getSessionUser();
  if (!user) return reply({ ok: false, outcome: "auth", error: t("exam.errors.NOT_AUTHENTICATED") });
  const policy = await uploadPolicy();
  const max = Math.min(MAX_FILE, policy.max_mb * 1024 * 1024);
  const hint = t("pf.hint", { exts: policy.exts.join(", ").toUpperCase(), mb: policy.max_mb });
  if (Number(req.headers.get("content-length") ?? 0) > max + 100_000) return reply({ ok: false, outcome: "drop", error: hint });
  const form = await req.formData().catch(() => null);
  const seq = Number(form?.get("seq"));
  const file = form?.get("file");
  if (!validSeq(seq) || !(file instanceof File) || !file.size || file.size > max || !policy.exts.includes(ext(file.name)))
    return reply({ ok: false, outcome: "drop", error: hint });
  const checked = await scan(file.name, await file.arrayBuffer());
  if (checked.verdict === "BLOCKED") return reply({ ok: false, outcome: "drop", error: `${file.name}: ${t("pf.refused")} ${t(`pf.f.${checked.findings[0].code}` as MessageKey)}` });
  try {
    return reply({ ok: true, path: await uploadSubmissionFile(user.id, sessionId, seq, file, checked), warn: checked.findings.some((x) => /^(PII|SECRET)/.test(x.code)) ? `${file.name}: ${t("pf.pii")}` : undefined });
  } catch (e) {
    return failure(e, "exam.errSave");
  }
}
