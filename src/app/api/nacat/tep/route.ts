import { createHash, randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";
import type { MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { getSessionUser } from "@/lib/auth";
import { reply, sameOrigin, UUID } from "@/lib/exam/api";
import { FILE_TYPES, MAX_FILE } from "@/lib/nacat/types";
import { rpcError } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";

/** The first bytes must agree with the declared type; text types have no signature. */
function looksRight(type: string, b: Buffer) {
  const h = b.subarray(0, 12).toString("latin1");
  if (type === "application/pdf") return h.startsWith("%PDF");
  if (type === "image/png") return h.startsWith("\x89PNG");
  if (type === "image/jpeg") return h.startsWith("\xff\xd8\xff");
  if (type === "image/webp") return h.startsWith("RIFF") && h.endsWith("WEBP");
  if (type.includes("openxmlformats")) return h.startsWith("PK");
  return !b.subarray(0, 4096).includes(0);
}

/** One piece of evidence for a NACAT-O round: the file (if any) goes to the private store, then the record is written. */
export async function POST(req: NextRequest) {
  const { t } = await getT();
  const bad = (code: string, status = 400) => reply({ error: t(`nacat.e.${code}` as MessageKey) }, status);
  if (!sameOrigin(req)) return bad("BAD_PARAM");
  if (!(await getSessionUser())) return bad("NOT_AUTHORIZED", 401);
  if (Number(req.headers.get("content-length") ?? 0) > MAX_FILE + 200_000) return bad("BAD_FILE", 413);
  const form = await req.formData().catch(() => null);
  const round = String(form?.get("round") ?? "");
  let data: Record<string, unknown> | null = null;
  try { data = JSON.parse(String(form?.get("data"))); } catch { /* answered below */ }
  if (!UUID.test(round) || !data || typeof data !== "object") return bad("BAD_PARAM");

  const supabase = await createUserClient();
  delete data.file_path;
  if (data.storage_kind === "FILE") {
    // Refused here so that such a file is never stored, not even for a moment.
    if (data.classification === "STATE_SECRET") return bad("SECRET_NO_FILE");
    if (data.classification === "CONFIDENTIAL" && data.is_redacted !== true) return bad("REDACT_FIRST");
    if (data.is_redacted === true && !String(data.redaction_note ?? "").trim()) return bad("REDACTION_NOTE");
    if (!Array.isArray(data.indicator_ids) || !data.indicator_ids.length) return bad("INDICATOR_REQUIRED");
    const file = form?.get("file");
    if (!(file instanceof File) || !file.size || file.size > MAX_FILE || !FILE_TYPES.includes(file.type)) return bad("BAD_FILE");
    const bytes = Buffer.from(await file.arrayBuffer());
    if (!looksRight(file.type, bytes)) return bad("BAD_FILE");
    const { data: r } = await supabase.rpc("nacato_round", { p_round: round });
    if (!r) return bad("NOT_AUTHORIZED", 403);
    const safe = file.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").replace(/[^\w.-]+/g, "-").slice(-80);
    const path = `${r.round.org_id}/${round}/${randomUUID()}-${safe}`;
    const up = await supabase.storage.from("nacato-evidence").upload(path, bytes, { contentType: file.type });
    if (up.error) { console.error(`[nacat upload] ${up.error.message}`); return bad("WRONG_STAGE", 403); }
    Object.assign(data, { file_path: path, file_name: file.name, file_size: file.size, sha256: createHash("sha256").update(bytes).digest("hex") });
  }
  const { data: code, error } = await supabase.rpc("nacato_evidence_add", { p_round: round, p: data });
  if (!error) return reply({ code });
  const key = `nacat.e.${error.message}` as MessageKey;
  const text = t(key, { msg: error.details ?? "" });
  return reply({ error: text !== key ? text : /^2[23]/.test(error.code) ? t("nacat.e.BAD_PARAM") : rpcError(t, error) }, 400);
}
