"use server";
import { redirect } from "next/navigation";
import { act, field, fields, rpc } from "@/lib/rpc";
import type { ActionResult } from "@/lib/rpc-error";

/* The public pages are rebuilt too, hence "/". The database checks the role and the second person. */
const DOC = ["id", "kind", "slug", "framework_code", "sort", "title_vi", "title_en", "body_vi", "body_en"];
export async function saveDocAction(f: FormData) { return act("app_site_doc_save", { p: fields(f, DOC) }, "/"); }
export async function createDocAction(f: FormData): Promise<ActionResult> {
  const { data, error } = await rpc<string>("app_site_doc_save", { p: fields(f, DOC) });
  if (error || !data) return { error: error ?? undefined };
  redirect(`/quan-tri/cong-khai/${data}`);
}
export async function publishDocAction(f: FormData) { return act("app_site_doc_publish", { p_id: field(f, "id"), p_note: field(f, "note") }, "/"); }
export async function retireDocAction(f: FormData) { return act("app_site_doc_retire", { p_id: field(f, "id") }, "/"); }
export async function restoreDocAction(f: FormData) { return act("app_site_doc_restore", { p_id: field(f, "id"), p_version: Number(field(f, "version")) }, "/"); }
