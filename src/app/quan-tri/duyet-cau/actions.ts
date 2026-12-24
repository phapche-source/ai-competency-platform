"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole, STAFF_ROLES } from "@/lib/auth";
import { createUserClient } from "@/lib/supabase/server";
import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/config";
import { structureErrors } from "@/lib/review/structure-errors";

const Review = z.object({
  code: z.string().min(3).max(80),
  version: z.number().int(),
  revision: z.number().int(),
  reviewType: z.string().nullable(),
  decision: z.enum(["PASS", "PASS_WITH_NOTES", "REQUIRE_CHANGES"]),
  checks: z.record(z.string(), z.boolean()),
  note: z.string().max(4000),
  target: z.string().nullable(),
});

type Translate = Awaited<ReturnType<typeof getT>>["t"];
const ERR: [RegExp, string, (m: RegExpMatchArray) => Record<string, string>][] = [
  [/sod_violation/, "SOD_ITEM", () => ({})],
  [/insufficient_privilege: requires role (\w+)/, "NEED_ROLE", (m) => ({ role: m[1] })],
  [/insufficient_privilege/, "NO_PERMISSION", () => ({})],
  [/stale_review/, "STALE", () => ({})],
  [/missing_required_review: (\w+)/, "MISSING_REVIEW", (m) => ({ x: m[1] })],
  [/translation_release_gate/, "TRANSLATION_GATE", () => ({})],
  [/pilot_release_gate/, "PILOT_GATE", () => ({})],
  [/transition_not_allowed: (\S+) -> (\S+)/, "TRANSITION", (m) => ({ a: m[1], b: m[2] })],
  [/note_required/, "NOTE_REQUIRED", () => ({})],
  [/incomplete_checks|checks_not_all_true/, "CHECKS", () => ({})],
];
function explain(t: Translate, msg: string) {
  for (const [re, code, vars] of ERR) { const m = msg.match(re); if (m) return t(`adm.err.${code}` as MessageKey, vars(m)); }
  return structureErrors(t, msg) ?? msg;
}

export async function reviewAction(input: z.infer<typeof Review>) {
  await requireRole(STAFF_ROLES);
  const { t } = await getT();
  const vi = (m: string) => explain(t, m);
  const p = Review.safeParse(input);
  if (!p.success) return { error: t("adm.err.BAD_DATA") };
  const r = p.data;
  if (r.decision === "REQUIRE_CHANGES" && !r.note.trim()) return { error: t("adm.err.NOTE_REQUIRED") };
  const supabase = await createUserClient();

  if (r.reviewType) {
    const { data, error } = await supabase.rpc("vthrive_item_review_submit", {
      p_item_code: r.code, p_review_type: r.reviewType, p_decision: r.decision,
      p_reviewed_version: r.version, p_reviewed_revision: r.revision,
      p_target_state: null, p_checks: r.checks, p_note: r.note || null,
    });
    if (error) return { error: vi(error.message) };
    const res = data as { ok?: boolean; equivalence?: { ok?: boolean; error?: string }; validation?: { error?: string } };
    if (res?.ok === false) return { error: vi(res.equivalence?.error ?? res.validation?.error ?? t("adm.err.REVIEW_SAVE")) };
  }
  if (r.target) {
    const { error } = await supabase.rpc("vthrive_item_lifecycle_transition", {
      p_item_code: r.code, p_to_state: r.target, p_reason: r.note || null,
    });
    if (error) return { error: r.reviewType ? t("adm.err.REVIEW_NOT_MOVED", { msg: vi(error.message) }) : vi(error.message) };
  }
  revalidatePath("/quan-tri/duyet-cau");
  return { ok: true };
}

export async function sendToReviewAction(codes: string[]) {
  await requireRole(STAFF_ROLES);
  const { t } = await getT();
  const vi = (m: string) => explain(t, m);
  const list = z.array(z.string().min(3).max(80)).max(200).safeParse(codes);
  if (!list.success) return { error: t("adm.err.BAD_LIST") };
  const supabase = await createUserClient();
  const failed: string[] = [];
  for (const code of list.data) {
    const { error } = await supabase.rpc("vthrive_item_lifecycle_transition", { p_item_code: code, p_to_state: "SME_REVIEW", p_reason: "Gửi thẩm định" });
    if (error) failed.push(`${code}: ${vi(error.message)}`);
  }
  revalidatePath("/quan-tri/duyet-cau");
  return { sent: list.data.length - failed.length, failed };
}
