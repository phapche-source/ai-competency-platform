"use server";
import { act, field, fields } from "@/lib/rpc";

/* The database functions check the role, the second person and the reason. */
const PATH = "/quan-tri/bao-cao";
export async function addCostAction(f: FormData) { return act("app_cost_save", { p_month: field(f, "month"), p_category: field(f, "category"), p_amount: Number(field(f, "amount").replace(/\D/g, "")) || null, p_note: field(f, "note") }, PATH); }
export async function removeCostAction(f: FormData) { return act("app_cost_remove", { p_id: field(f, "id") }, PATH); }
export async function requestExportAction(f: FormData) { return act("app_research_request", { p: fields(f, ["title", "purpose", "framework_code", "date_from", "date_to", "include_test"]) }, PATH); }
export async function decideExportAction(f: FormData) { return act("app_research_decide", { p_id: field(f, "id"), p_ok: field(f, "ok") === "1", p_note: field(f, "note") }, PATH); }
export async function snoozeAlertAction(f: FormData) { return act("app_data_alert_snooze", { p_code: field(f, "code"), p_days: Number(field(f, "days")) || 1, p_note: field(f, "note") }, PATH); }
export async function saveRuleAction(f: FormData) { const v = field(f, "threshold").replace(",", "."); return act("app_data_alert_rule_save", { p_code: field(f, "code"), p_threshold: v === "" || Number.isNaN(Number(v)) ? null : Number(v), p_enabled: field(f, "enabled") === "on" }, PATH); }
