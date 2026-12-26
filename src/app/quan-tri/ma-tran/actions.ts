"use server";
import { redirect } from "next/navigation";
import { callRpc, orNull, payload, readRpc, text } from "@/lib/admin-rpc";
import type { ActionResult } from "@/lib/rpc-error";

const PATH = "/quan-tri/ma-tran";
export const saveProduct = async (f: FormData) => callRpc("app_product_save", { p: { ...payload(f), populations: f.getAll("pop").join(","), parts: f.getAll("part").join(","), languages: f.getAll("lang").join(",") } }, PATH);
export const stepProduct = async (f: FormData) => callRpc("app_product_step", { p_id: text(f, "id"), p_to: text(f, "to") }, PATH);

export type Cell = { dom: string; l: number; d: string; n: number; a: number };
export const saveBlueprint = async (p: { id: string; title: string; total: number; minutes: number }, cells: Cell[], reason: string): Promise<ActionResult> => callRpc("app_bp_save", { p, p_cells: cells, p_reason: reason }, PATH);
export async function cloneBlueprint(f: FormData): Promise<ActionResult> {
  const r = await readRpc<string>("app_bp_clone", { p_id: text(f, "id"), p_label: text(f, "label"), p_reason: text(f, "reason") });
  if (r.error !== undefined) return { error: r.error };
  redirect(`${PATH}/${r.data}`);
}
export const stepBlueprint = async (f: FormData) => callRpc("app_bp_step", { p_id: text(f, "id"), p_to: text(f, "to"), p_note: orNull(f, "note") }, PATH);

export async function createForm(f: FormData): Promise<ActionResult> {
  const r = await readRpc<string>("app_form_create", { p_bp: text(f, "id") });
  if (r.error !== undefined) return { error: r.error };
  redirect(`${PATH}/de/${r.data}`);
}
export const changeForm = async (f: FormData) => callRpc("app_form_change", { p_form: text(f, "form"), p_add: f.getAll("add").map(String), p_remove: f.getAll("remove").map(String), p_reason: orNull(f, "reason") }, PATH);
export const fillForm = async (f: FormData) => callRpc("app_form_fill", { p_form: text(f, "form") }, PATH);
export const reviewSecurity = async (f: FormData) => callRpc("app_form_security", { p_form: text(f, "form"), p_ok: text(f, "to") === "PASSED", p_checklist: Object.fromEntries(f.getAll("check").map((k) => [String(k), true])), p_note: orNull(f, "note") }, PATH);
export const saveVariant = async (f: FormData) => callRpc("app_variant_save", { p: payload(f) }, PATH);
export const stepVariant = async (f: FormData) => callRpc("app_variant_step", { p_id: text(f, "id"), p_to: text(f, "to") }, PATH);

export const proposeBands = async (f: FormData) => callRpc("app_config_propose", { p_kind: "BANDS", p_ref: "THEORY", p_after: { mins: Object.fromEntries(["L1", "L2", "L3", "L4", "L5"].map((l) => [l, Number(text(f, l))])) }, p_reason: text(f, "reason") }, PATH);
export type Part = { type: string; title_vi: string; title_en: string; n: number; domains: string[] | null; marks: number | null };
export type LevelSpec = { title_vi: string; title_en: string; duration: string | null; total: number | null; part1: number | null; pass: number; topics: string | null; evidence: string; capability: string; parts: Part[] };
export const proposeLevel = async (level: string, spec: LevelSpec, reason: string): Promise<ActionResult> => callRpc("app_config_propose", { p_kind: "PRACTICAL", p_ref: level, p_after: spec, p_reason: reason }, PATH);
export const decideConfig = async (f: FormData) => callRpc("app_config_decide", { p_id: text(f, "id"), p_to: text(f, "to"), p_note: orNull(f, "note") }, PATH);
