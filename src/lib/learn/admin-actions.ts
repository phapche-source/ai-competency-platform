"use server";
import { revalidatePath } from "next/cache";
import { getT } from "@/i18n/server";
import { requireRole } from "@/lib/auth";
import { act, field, fields, rpc } from "@/lib/rpc";
import type { ActionResult } from "@/lib/rpc-error";
import { readPackage } from "./package-zip";
import { LEARN_EDITORS } from "./types";

const PATH = "/quan-tri/hoc-lieu";
const lines = (f: FormData, k: string) => field(f, k).split(/\r?\n/).map((x) => x.trim()).filter(Boolean);

export async function saveModuleAction(f: FormData): Promise<ActionResult> {
  return act("app_learn_module_save", {
    p: { ...fields(f, ["id", "code", "title_vi", "title_en", "hours", "sources", "licence", "review_date"]), domains: f.getAll("domains"), frameworks: f.getAll("frameworks"), levels: f.getAll("levels"),
      competencies: field(f, "competencies").split(/[,\s]+/).filter(Boolean), outcomes: lines(f, "outcomes"), activities: lines(f, "activities") },
  }, PATH);
}
export async function saveLessonAction(f: FormData) { return act("app_learn_lesson_save", { p: fields(f, ["id", "module_id", "title_vi", "title_en", "body_vi", "body_en", "video_url", "package_id", "minutes", "position"]) }, PATH); }
export async function savePathAction(f: FormData) {
  return act("app_learn_path_save", { p: { ...fields(f, ["id", "code", "name_vi", "name_en", "description_vi", "description_en", "framework_code", "level_code"]), module_ids: f.getAll("module_ids") } }, PATH);
}
export async function saveItemAction(f: FormData) {
  const options = ["A", "B", "C", "D"].map((key) => ({ key, vi: field(f, `vi_${key}`), en: field(f, `en_${key}`) })).filter((o) => o.vi);
  return act("app_learn_item_save", { p: { ...fields(f, ["id", "purpose", "domain_code", "level_code", "module_id", "stem_vi", "stem_en", "answer_key", "explain_vi", "explain_en"]), frameworks: f.getAll("frameworks"), options } }, PATH);
}
export async function statusAction(f: FormData) {
  return act("app_learn_status", { p_kind: field(f, "kind"), p_ids: f.getAll("ids").map(String), p_status: field(f, "status") }, PATH);
}

export async function importPackageAction(f: FormData): Promise<ActionResult> {
  await requireRole(LEARN_EDITORS);
  const { t } = await getT();
  const file = f.get("file");
  if (!(file instanceof File) || !file.size) return { error: t("ln.e.BAD_PACKAGE") };
  const pkg = file.size > 20 * 1024 * 1024 ? "TOO_BIG" : await readPackage(await file.arrayBuffer());
  if (pkg === "TOO_BIG") return { error: t("ln.e.PACKAGE_TOO_BIG") };
  if (!pkg) return { error: t("ln.e.BAD_PACKAGE") };
  const begin = await rpc<string>("app_learn_package_begin", { p: { title: field(f, "title") || file.name.replace(/\.zip$/i, ""), kind: pkg.kind, entry: pkg.entry, activity_id: pkg.activityId } });
  if (begin.error || !begin.data) return { error: begin.error ?? undefined };
  // A few at a time: quick for many small files, gentle on the database.
  for (let i = 0; i < pkg.files.length; i += 6) {
    const done = await Promise.all(pkg.files.slice(i, i + 6).map((x) => rpc("app_learn_package_file", { p_id: begin.data, p_path: x.path, p_mime: x.mime, p_base64: x.body.toString("base64") })));
    const bad = done.find((x) => x.error);
    if (bad) { await rpc("app_learn_package_drop", { p_id: begin.data }); return { error: bad.error ?? undefined }; }
  }
  revalidatePath(PATH, "layout");
  return { ok: t("ln.pkDone", { kind: pkg.kind, n: pkg.files.length }) };
}
