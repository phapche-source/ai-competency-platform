"use server";
import { field, rpcAction } from "@/lib/rpc-action";
import { DATA_VIEW } from "./shared";

export async function answerRequestAction(form: FormData) {
  return rpcAction(DATA_VIEW, "/quan-tri/du-lieu", "app_data_request_update", { p_id: field(form, "id"), p_status: field(form, "status"), p_answer: field(form, "answer", 4000) });
}

const OWNER = ["PRODUCT_OWNER"];
const int = (form: FormData, name: string) => { const n = Number(field(form, name, 9)); return Number.isInteger(n) ? n : null; };

export async function saveClassAction(form: FormData) {
  return rpcAction(DATA_VIEW, "/quan-tri/du-lieu", "app_data_class_save", { p: Object.fromEntries(["code", "name", "examples", "level", "stored_in", "who_can_see", "retention_code"].map((k) => [k, field(form, k)])) });
}
export async function saveRetentionAction(form: FormData) {
  return rpcAction(DATA_VIEW, "/quan-tri/du-lieu", "app_retention_save", { p_id: field(form, "id"), p_days: int(form, "days"), p_basis: field(form, "basis"), p_method: field(form, "method") });
}
export async function approveRetentionAction(form: FormData) {
  return rpcAction(OWNER, "/quan-tri/du-lieu", "app_retention_approve", { p_id: field(form, "id"), p_days: int(form, "days") });
}
export async function autoRetentionAction(form: FormData) {
  return rpcAction(OWNER, "/quan-tri/du-lieu", "app_retention_auto", { p_on: form.get("on") === "1" });
}
export async function runRetentionAction(form: FormData) {
  return rpcAction(DATA_VIEW, "/quan-tri/du-lieu", "app_retention_run", { p_id: field(form, "id"), p_confirm: int(form, "count") });
}
export async function placeHoldAction(form: FormData) {
  return rpcAction([...DATA_VIEW, "EXAM_BOARD"], "/quan-tri/du-lieu", "app_hold_place", { p_subject: field(form, "subject", 200), p_reason: field(form, "reason", 1000) });
}
export async function releaseHoldAction(form: FormData) {
  return rpcAction(DATA_VIEW, "/quan-tri/du-lieu", "app_hold_release", { p_id: field(form, "id"), p_reason: field(form, "reason", 1000) });
}
export async function saveComplianceAction(form: FormData) {
  return rpcAction(DATA_VIEW, "/quan-tri/du-lieu", "vthrive_compliance_register_upsert", {
    p_payload: Object.fromEntries(["id", "document_title", "document_type", "version", "effective_from", "obligations", "status", "review_due_at", "notes"].map((k) => [k, field(form, k, 4000) ?? ""])),
  });
}
