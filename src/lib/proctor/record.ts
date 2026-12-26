import "server-only";
import { cookies } from "next/headers";
import { getSessionUser } from "@/lib/auth";
import { createUserClient } from "@/lib/supabase/server";
import { matchAgainstReference } from "@/lib/proctor/face-match";
import { isProctorEvent, PROCTOR_EVENTS, type SnapshotKind } from "@/lib/proctor/types";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_JPEG = 1_500_000;
const KINDS: SnapshotKind[] = ["checkin", "periodic", "event"];

/** Database functions that store the records; each exam programme has its own pair with the same arguments. */
export type ProctorRpc = { snapshot: string; log: string };
const EXAM_RPC: ProctorRpc = { snapshot: "app_proctor_snapshot", log: "app_proctor_log" };

export type ProctorResult = { ok: true; id?: string; score?: number | null } | { ok: false; error: string; notReady?: boolean };

function notReady(msg: string) {
  return /does not exist|could not find the function|Bucket not found|relation .* does not exist/i.test(msg);
}

async function uploadJpeg(userId: string, sessionId: string, kind: SnapshotKind, file: Blob) {
  const supabase = await createUserClient();
  const path = `${userId}/${sessionId}/${Date.now()}-${kind}-${Math.random().toString(36).slice(2, 8)}.jpg`;
  const { error } = await supabase.storage.from("proctoring").upload(path, file, { contentType: "image/jpeg", upsert: false });
  if (error) throw new Error(error.message);
  return path;
}

/** Save a webcam photo (check-in, periodic or event evidence) for an exam session. */
export async function recordSnapshot(form: FormData, rpc: ProctorRpc = EXAM_RPC): Promise<ProctorResult> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "NOT_AUTHENTICATED" };
  const sessionId = String(form.get("sessionId") ?? "");
  const kind = String(form.get("kind") ?? "") as SnapshotKind;
  const file = form.get("photo");
  const faces = Number(form.get("faces") ?? -1);
  const detail = safeJson(form.get("detail"));
  if (!UUID.test(sessionId) || !KINDS.includes(kind) || !(file instanceof Blob) || file.size > MAX_JPEG || file.type !== "image/jpeg")
    return { ok: false, error: "BAD_INPUT" };
  try {
    const [path, match] = await Promise.all([
      uploadJpeg(user.id, sessionId, kind, file),
      kind === "event" || detail?.biometric === false ? Promise.resolve({ score: null, faces: null }) : matchAgainstReference(file),
    ]);
    const supabase = await createUserClient();
    const browserFaces = Number.isInteger(faces) && faces >= 0 ? faces : null;
    const { data, error } = await supabase.rpc(rpc.snapshot, {
      p_session_id: sessionId, p_kind: kind, p_storage_path: path,
      p_face_count: match.faces ?? browserFaces,
      p_match_score: match.score, // Amazon Rekognition similarity 0..1; NULL = not compared
      p_detail: { ...(detail ?? {}), match: { provider: "rekognition", ...match }, browser_faces: browserFaces },
    });
    if (error) throw new Error(error.message);
    if (kind === "checkin") {
      (await cookies()).set(`ci_${sessionId}`, "1", { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 6 });
    }
    return { ok: true, id: String(data ?? ""), score: match.score };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (kind === "checkin" && notReady(msg)) {
      // DB side of proctoring not installed yet: let the candidate continue, but remember it.
      (await cookies()).set(`ci_${sessionId}`, "pending", { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 6 });
    }
    console.error("[proctor]", msg);
    return { ok: false, error: msg.slice(0, 200), notReady: notReady(msg) };
  }
}

/** Record one proctoring event, optionally with a photo as evidence. */
export async function recordEvent(form: FormData, rpc: ProctorRpc = EXAM_RPC): Promise<ProctorResult> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "NOT_AUTHENTICATED" };
  const sessionId = String(form.get("sessionId") ?? "");
  const type = form.get("type");
  if (!UUID.test(sessionId) || !isProctorEvent(type)) return { ok: false, error: "BAD_INPUT" };
  const detail = safeJson(form.get("detail")) ?? {};
  const photo = form.get("photo");
  try {
    if (photo instanceof Blob && photo.size && photo.size <= MAX_JPEG && photo.type === "image/jpeg") {
      const path = await uploadJpeg(user.id, sessionId, "event", photo);
      const supabase = await createUserClient();
      await supabase.rpc(rpc.snapshot, {
        p_session_id: sessionId, p_kind: "event", p_storage_path: path, p_face_count: null, p_match_score: null, p_detail: { event: type },
      });
      detail.snapshot_path = path;
    }
    const supabase = await createUserClient();
    const { data, error } = await supabase.rpc(rpc.log, {
      p_session_id: sessionId, p_event_type: type,
      // Practical mode downgrades allowed actions (tab switch, copy/paste) to info; never upgrades.
      p_severity: detail.severity === "info" ? "info" : PROCTOR_EVENTS[type], p_detail: detail,
    });
    if (error) throw new Error(error.message);
    return { ok: true, id: String(data ?? "") };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("[proctor]", msg);
    return { ok: false, error: msg.slice(0, 200), notReady: notReady(msg) };
  }
}

function safeJson(v: FormDataEntryValue | null): Record<string, unknown> | null {
  if (typeof v !== "string" || v.length > 4000) return null;
  try {
    const o = JSON.parse(v);
    return o && typeof o === "object" && !Array.isArray(o) ? o : null;
  } catch {
    return null;
  }
}
