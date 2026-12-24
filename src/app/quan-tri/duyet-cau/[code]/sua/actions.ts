"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getT } from "@/i18n/server";
import { BANK_EDITORS, requireRole } from "@/lib/auth";
import { structureErrors } from "@/lib/review/structure-errors";
import { createUserClient } from "@/lib/supabase/server";
import { COGNITIVE, LIVE_STATES, type EditableItem } from "./shared";

const Text = z.string().trim().max(6000);
const Both = z.object({ vi: Text, en: Text });
const Item = z.object({
  code: z.string().min(3).max(80), revision: z.number().int(), stem: Both,
  options: z.array(z.object({ key: z.enum(["A", "B", "C", "D"]), text: Both, why: Text })).length(4),
  correct: z.enum(["A", "B", "C", "D"]), rationale: Both,
  difficulty: z.enum(["EASY", "MEDIUM", "HARD"]), cognitive: z.enum(COGNITIVE as [string, ...string[]]).or(z.literal("")),
  license: z.string().trim().max(300), policy: z.string().trim().max(80),
});
type Obj = Record<string, unknown>;
const obj = (x: unknown): Obj => (x && typeof x === "object" && !Array.isArray(x) ? (x as Obj) : {});
/** Keeps other languages and extra fields, and leaves out a language that is empty. */
const merge = (old: unknown, v: { vi: string; en: string }): Obj => {
  const out: Obj = { ...obj(old), ...v };
  for (const l of ["vi", "en"]) if (!out[l]) delete out[l];
  return out;
};

export async function saveItemAction(input: EditableItem) {
  await requireRole(BANK_EDITORS);
  const { t } = await getT();
  const p = Item.safeParse(input);
  if (!p.success) return { error: t("adm.err.BAD_DATA") };
  const v = p.data;
  const supabase = await createUserClient();
  const { data: cur } = await supabase.from("items").select("status,stem,options,answer_key,rationale").eq("item_code", v.code).maybeSingle();
  if (!cur) return { error: t("adm.err.BAD_PARAM") };
  const old = Array.isArray(cur.options) ? (cur.options as Obj[]) : [];

  const { data, error } = await supabase.rpc("vthrive_item_save", {
    p_item_code: v.code, p_expected_revision: v.revision, p_create_new_version: LIVE_STATES.includes(cur.status),
    p_payload: {
      stem: merge(cur.stem, v.stem),
      options: v.options.map((o) => {
        const prev: Obj = { ...old.find((x) => x.key === o.key) };
        // An older spelling of the same field.
        delete prev.textVi; delete prev.textEn;
        return { ...prev, key: o.key, text: merge(prev.text, o.text), rationale: { ...obj(prev.rationale), vi: o.why } };
      }),
      answer_key: { ...obj(cur.answer_key), correct: [v.correct] },
      rationale: merge(cur.rationale, v.rationale),
      difficulty_class: v.difficulty, cognitive_demand: v.cognitive, source_license: v.license, ai_assistance_policy_code: v.policy,
    },
  });
  if (error) {
    if (/conflict:/.test(error.message)) return { error: t("ops.itConflict") };
    if (/insufficient_privilege/.test(error.message)) return { error: t("ops.itNoRight") };
    return { error: structureErrors(t, error.message) ?? error.message };
  }
  revalidatePath("/quan-tri/duyet-cau", "layout");
  const r = data as { version: number; revision: number };
  return { ok: t("ops.itSaved", { v: r.version, r: r.revision }), revision: r.revision };
}
