"use server";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { act, field, fields, rpc } from "@/lib/rpc";
import type { ActionResult } from "@/lib/rpc-error";
import type { Quiz } from "./types";

/* Every rule (who, what, when) is checked again inside the database functions. */
const HOME = "/hoc-tap";

export async function enrolAction(f: FormData) { return act("app_learn_enrol", { p_path: field(f, "id"), p_on: field(f, "on") === "1" }, HOME); }
export async function lessonDoneAction(f: FormData) { return act("app_learn_lesson_done", { p_lesson: field(f, "id"), p_done: field(f, "on") === "1" }, HOME); }

export async function startQuizAction(f: FormData): Promise<ActionResult> {
  if (!(await getSessionUser())) redirect("/dang-nhap?next=/hoc-tap");
  const { data, error } = await rpc<string>("app_quiz_start", { p_purpose: field(f, "purpose"), p_framework: field(f, "framework"), p_module: field(f, "module") || null });
  if (error || !data) return { error: error ?? undefined };
  redirect(`/hoc-tap/bai/${data}`);
}
export async function answerAction(id: string, item: string, key: string) { return rpc<Quiz>("app_quiz_answer", { p_id: id, p_item: item, p_key: key }); }
export async function finishAction(id: string) { return rpc<Quiz>("app_quiz_finish", { p_id: id }); }

export async function saveEntryAction(f: FormData) { return act("app_portfolio_save", { p: fields(f, ["id", "title", "entry_type", "description", "evidence_ref", "ai_declaration"]) }, HOME); }
export async function deleteEntryAction(f: FormData) { return act("app_portfolio_delete", { p_id: field(f, "id") }, HOME); }
export async function shareEntryAction(f: FormData) { return act("app_portfolio_share", { p_id: field(f, "id"), p_days: Number(field(f, "days")) || 7 }, HOME); }
export async function unshareEntryAction(f: FormData) { return act("app_portfolio_unshare", { p_share: field(f, "id") }, HOME); }

export async function saveRplAction(f: FormData) {
  const evidence = [...f.entries()].filter(([k, v]) => k.startsWith("ev:") && v === "on").map(([k]) => { const [, domain_code, entry_id] = k.split(":"); return { domain_code, entry_id }; });
  return act("app_rpl_save", { p: { ...fields(f, ["id", "framework_code", "level_code", "statement"]), evidence, submit: field(f, "submit") === "1" } }, HOME);
}
export async function withdrawRplAction(f: FormData) { return act("app_rpl_withdraw", { p_id: field(f, "id") }, HOME); }

const STAFF = "/quan-tri/cong-nhan";
export async function claimRplAction(f: FormData) { return act("app_rpl_claim", { p_id: field(f, "id") }, STAFF); }
export async function reviewRplAction(f: FormData) {
  const ratings = Object.fromEntries([...f.entries()].filter(([k]) => k.startsWith("r:")).map(([k, v]) => [k.slice(2), String(v)]));
  return act("app_rpl_review", { p_id: field(f, "id"), p_ratings: ratings, p_recommendation: field(f, "recommendation") || null, p_comment: field(f, "comment") }, STAFF);
}
export async function decideRplAction(f: FormData) { return act("app_rpl_decide", { p_id: field(f, "id"), p_outcome: field(f, "outcome"), p_note: field(f, "note") }, STAFF); }
