"use server";
import { requireRole } from "@/lib/auth";
import { getT } from "@/i18n/server";
import { callRpc, orNull, readRpc, text } from "@/lib/admin-rpc";
import { signedImage } from "@/lib/candidate/profile";
import { UUID, type ActionResult } from "@/lib/rpc-error";
import { WATCH_VIEW, type LiveData, type Photos } from "./shared";

const PATH = "/quan-tri/giam-sat";
const call = async (fn: string, args: Record<string, unknown>) => { await requireRole(WATCH_VIEW); return callRpc(fn, args, PATH); };
const id = (v: string | null) => (v && UUID.test(v) ? v : null);

export async function liveAction(place: string): Promise<LiveData | { error: string }> {
  await requireRole(WATCH_VIEW);
  const [kind, value] = place.split(":");
  const r = await readRpc<LiveData>("app_live_sessions", { p_slot: kind === "slot" ? id(value) : null, p_round: kind === "round" ? id(value) : null, p_limit: 300 });
  return r.error !== undefined ? { error: r.error } : r.data;
}
export async function messageAction(f: FormData): Promise<ActionResult> {
  return call("app_session_message", { p_session: id(text(f, "session")), p_kind: text(f, "kind"), p_body: text(f, "body") });
}
export async function holdAction(f: FormData): Promise<ActionResult> {
  await requireRole(WATCH_VIEW);
  const kind = text(f, "kind");
  const [{ t }, r] = await Promise.all([getT(), readRpc<{ applied: boolean }>("app_session_hold_request", { p_session: id(text(f, "session")), p_kind: kind, p_minutes: kind === "EXTEND" ? Number(text(f, "minutes")) || 0 : null, p_reason: text(f, "reason") })]);
  return r.error !== undefined ? { error: r.error } : { ok: t(r.data.applied ? "ew.holdDone" : "ew.holdAsked") };
}
export async function decideHoldAction(f: FormData): Promise<ActionResult> {
  return call("app_session_hold_decide", { p_id: id(text(f, "id")), p_approve: text(f, "yes") === "1", p_note: orNull(f, "note") });
}
export async function resumeAction(f: FormData): Promise<ActionResult> {
  return call("app_session_resume", { p_session: id(text(f, "session")) });
}
export async function noteAction(f: FormData): Promise<ActionResult> {
  return call("app_session_note_add", { p_session: id(text(f, "session")), p_body: text(f, "body") });
}
export async function handleAlertsAction(f: FormData): Promise<ActionResult> {
  return call("app_alert_handle", { p_ids: f.getAll("event").map(String).filter((x) => UUID.test(x)), p_result: text(f, "result"), p_note: orNull(f, "note") });
}
export async function openIncidentAction(f: FormData): Promise<ActionResult> {
  return call("app_incident_open", {
    p_session: id(text(f, "session")), p_type: text(f, "type"), p_severity: text(f, "severity"), p_note: text(f, "note"),
    p_events: f.getAll("event").map(String).filter((x) => UUID.test(x)), p_case: text(f, "case") === "1",
  });
}
/** Opening the photos writes who looked, when and why. The links work for ten minutes. */
export async function openPhotosAction(session: string, reason: string): Promise<{ error: string } | { reference: string | null; photos: Photos["photos"] }> {
  await requireRole(WATCH_VIEW);
  const r = await readRpc<Photos>("app_media_open", { p_session: id(session), p_reason: reason.trim() || null });
  if (r.error !== undefined) return { error: r.error };
  const [reference, ...urls] = await Promise.all([signedImage(r.data.reference, 600), ...r.data.photos.map((p) => signedImage(p.path.startsWith("proctoring/") ? p.path : `proctoring/${p.path}`, 600))]);
  return { reference, photos: r.data.photos.map((p, i) => ({ ...p, path: "", url: urls[i] })) };
}
export async function releaseFileAction(f: FormData): Promise<ActionResult> {
  return call("app_file_release", { p_path: text(f, "path"), p_note: text(f, "note") });
}
export async function importPackageAction(f: FormData): Promise<ActionResult> {
  const file = f.get("file");
  const { t } = await getT();
  if (!(file instanceof File) || !file.size || file.size > 4_000_000) return { error: t("desk.e.BAD_PACKAGE") };
  let pack: unknown;
  try { pack = JSON.parse(await file.text()); } catch { return { error: t("desk.e.BAD_PACKAGE") }; }
  return call("app_offline_import", { p_package: pack, p_reason: text(f, "reason") });
}
export async function decidePackageAction(f: FormData): Promise<ActionResult> {
  return call("app_offline_decide", { p_id: id(text(f, "id")), p_approve: text(f, "yes") === "1", p_note: text(f, "note") });
}
