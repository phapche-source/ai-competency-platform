import "server-only";
import type { RpcAction } from "./run";
import { bool, num, oneOf, text, uuid, uuidOrNull } from "./fields";

export const APPEAL_DESK = ["EXAM_BOARD", "EXAM_OPS", "PRODUCT_OWNER", "CHIEF_RATER"];
/** Anyone in these roles may be named as the independent reviewer. */
export const APPEAL_VIEW = [...APPEAL_DESK, "MODERATOR", "RATER", "PSYCHOMETRIC_LEAD", "FAIRNESS_REVIEWER"];
export const INCIDENT_VIEW = ["EXAM_BOARD", "EXAM_OPS", "PRODUCT_OWNER", "CHIEF_RATER", "DPO"];
export const INCIDENT_TYPES = ["IDENTITY_DOUBT", "EXTERNAL_HELP", "ITEM_LEAK", "DEVICE_VIOLATION", "ANSWER_SIMILARITY", "TIMING_ANOMALY", "TECHNICAL_FAULT", "OTHER"] as const;

const DESK = ["/quan-tri/phuc-khao", "/quan-tri/phuc-khao/[id]"];
const CASES = ["/quan-tri/bat-thuong"];
const id = (f: FormData) => uuid(f, "id");

export const appealActions = {
  submit: { roles: null, fn: "app_appeal_submit", paths: ["/phuc-khao"], ok: "cx.ap.sent", args: (f) => ({ p_session_id: uuidOrNull(f, "session"), p_incident_id: uuidOrNull(f, "incident"), p_reason: text(f, "reason") }) },
  withdraw: { roles: null, fn: "app_appeal_withdraw", paths: ["/phuc-khao"], args: (f) => ({ p_appeal_id: id(f) }) },
  reply: { roles: null, fn: "app_incident_reply", paths: ["/phuc-khao"], ok: "cx.ap.replied", args: (f) => ({ p_incident_id: id(f), p_text: text(f, "text") }) },
  receive: { roles: ["EXAM_OPS", "EXAM_BOARD"], fn: "app_appeal_receive", paths: DESK, args: (f) => ({ p_appeal_id: id(f) }) },
  assign: { roles: ["EXAM_BOARD", "EXAM_OPS", "CHIEF_RATER"], fn: "app_appeal_assign", paths: DESK, args: (f) => ({ p_appeal_id: id(f), p_user_id: uuid(f, "user") }) },
  opinion: { roles: APPEAL_VIEW, fn: "app_appeal_opinion", paths: DESK, args: (f) => ({ p_appeal_id: id(f), p_opinion: text(f, "opinion", 8000), p_recommendation: oneOf(f, "recommendation", ["UPHOLD", "OVERTURN", "REJECT"]), p_independent: bool(f, "independent") }) },
  propose: { roles: ["EXAM_BOARD"], fn: "app_appeal_propose", paths: DESK, args: (f) => ({ p_appeal_id: id(f), p_outcome: oneOf(f, "outcome", ["UPHELD_ORIGINAL", "OVERTURNED", "REJECTED"]), p_notes: text(f, "notes") }) },
  confirm: { roles: ["EXAM_BOARD"], fn: "app_appeal_confirm", paths: DESK, args: (f) => ({ p_appeal_id: id(f), p_accept: bool(f, "accept") }) },
  settings: { roles: ["EXAM_BOARD", "PRODUCT_OWNER"], fn: "vthrive_appeal_settings_set", paths: DESK, args: (f) => ({ p_window_days: num(f, "days", 1, 90), p_min_reason_length: num(f, "min", 10, 500) }) },
  incidentOpen: { roles: ["EXAM_OPS", "EXAM_BOARD", "CHIEF_RATER", "PRODUCT_OWNER"], fn: "app_incident_open", paths: CASES, args: (f) => ({ p_session_id: uuid(f, "session"), p_type: oneOf(f, "type", INCIDENT_TYPES), p_severity: oneOf(f, "severity", ["low", "medium", "high"]), p_description: text(f, "description") }) },
  incidentEvidence: { roles: INCIDENT_VIEW, fn: "vthrive_add_integrity_evidence", paths: CASES, args: (f) => ({ p_incident_id: id(f), p_evidence_type: oneOf(f, "type", ["DOCUMENT", "SCREENSHOT", "LOG", "WITNESS", "SYSTEM_LOG", "OTHER"]), p_description: text(f, "description") }) },
  incidentNotify: { roles: ["EXAM_OPS", "EXAM_BOARD", "PRODUCT_OWNER"], fn: "app_incident_notify", paths: CASES, args: (f) => ({ p_incident_id: id(f), p_message: text(f, "message") }) },
  incidentPropose: { roles: ["EXAM_BOARD"], fn: "app_incident_propose", paths: CASES, args: (f) => ({ p_incident_id: id(f), p_status: oneOf(f, "status", ["upheld", "dismissed"]), p_decision: text(f, "decision"), p_void: bool(f, "void") }) },
  incidentConfirm: { roles: ["EXAM_BOARD"], fn: "app_incident_confirm", paths: CASES, args: (f) => ({ p_incident_id: id(f), p_accept: bool(f, "accept") }) },
  anomalyRequest: { roles: ["EXAM_BOARD", "EXAM_OPS"], fn: "app_anomaly_request", paths: CASES, args: (f) => ({ p_slot_id: uuid(f, "slot"), p_action: oneOf(f, "action", ["NOTE", "VOID"]), p_description: text(f, "description") }) },
  anomalyConfirm: { roles: ["EXAM_BOARD"], fn: "app_anomaly_confirm", paths: CASES, args: (f) => ({ p_id: id(f), p_accept: bool(f, "accept") }) },
} satisfies Record<string, RpcAction>;
