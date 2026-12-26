"use server";
import { createHash, randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import type { MessageKey, Vars } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { examCall } from "@/lib/exam/theory";
import { nlsError, PROGRAM_CODES } from "@/lib/nls/api";
import { KINDS } from "@/lib/nls/types";
import { parseDigitalRoster, parseItems } from "@/lib/nls/xlsx";
import { UUID, type ActionResult } from "@/lib/rpc-error";
import {
  BANK_APPROVE, BANK_AUTHOR, BLUEPRINT_EDIT, CONFIG_ROLES, EVENT_EDIT, RATE, VNEID_ROLES, type BlueprintTask, type Cell, type Criterion, type ImportCheck,
} from "./shared";

const HOME = "/quan-tri/nang-luc-so";
const MAX_FILE = 5 * 1024 * 1024;
const str = (f: FormData, k: string, max = 300) => String(f.get(k) ?? "").trim().slice(0, max);
const num = (f: FormData, k: string) => { const n = Number(str(f, k).replace(",", ".")); return Number.isFinite(n) ? n : null; };

/** Runs one database function and answers in the reader's language. */
async function run<T>(roles: string[], rpc: string, args: Record<string, unknown>, ok: (r: T) => [MessageKey, Vars?]): Promise<ActionResult> {
  await requireRole(roles);
  try {
    const r = await examCall<T>(rpc, args);
    revalidatePath(HOME, "layout");
    const { t } = await getT();
    return { ok: t(...ok(r)) };
  } catch (e) {
    return { error: await nlsError(e) };
  }
}
const badParam = async (): Promise<ActionResult> => ({ error: (await getT()).t("exam.errParam") });

export async function saveProgramAction(f: FormData) {
  const gates = str(f, "gates", 2000).split(/\n+/).filter((l) => l.trim()).map((l) => {
    const [code, min] = l.split(/[,;\s]+/).filter(Boolean);
    return { code, min: Number(min) || 0 };
  });
  return run(CONFIG_ROLES, "ap_program_save", { p: {
    code: str(f, "code"), status: str(f, "status"), vneid_mode: str(f, "vneid_mode"), snapshot_seconds: num(f, "snapshot_seconds"), item_target: num(f, "item_target"), task_target: num(f, "task_target"),
    scoring: {
      weights: { EASY: num(f, "EASY"), MEDIUM: num(f, "MEDIUM"), HARD: num(f, "HARD") }, theory_max: num(f, "theory_max"), practical_max: num(f, "practical_max"),
      level_pass: num(f, "level_pass"), gates, provisional: f.get("provisional") === "on",
    },
  } }, () => ["nlm.saved"]);
}
export async function vneidModeAction(f: FormData) { return run(VNEID_ROLES, "ap_vneid_mode", { p_mode: str(f, "mode") }, () => ["nlm.saved"]); }

type FileCheck = { error?: string; check?: ImportCheck };
async function readUpload<T>(f: FormData, parse: (d: ArrayBuffer) => Promise<{ rows: T[]; missing: string[] }>): Promise<{ error: string } | { rows: T[] }> {
  const { t } = await getT();
  const file = f.get("file");
  if (!(file instanceof File) || !file.size || file.size > MAX_FILE) return { error: t("nlm.badFile") };
  const parsed = await file.arrayBuffer().then(parse).catch(() => null);
  if (!parsed) return { error: t("nlm.badFile") };
  if (parsed.missing.length) return { error: t("nlm.missingCols", { list: parsed.missing.join(", ") }) };
  return parsed.rows.length ? { rows: parsed.rows } : { error: t("nlm.noRows") };
}
async function checked(call: () => Promise<ImportCheck>): Promise<FileCheck> {
  try {
    const check = await call();
    if (check.saved) revalidatePath(HOME, "layout");
    // Error codes become sentences here, so the browser needs no list of codes.
    const errors = await Promise.all(check.errors.map(async (e) => ({ ...e, error: await nlsError(new Error(e.error)) })));
    return { check: { ...check, errors } };
  } catch (e) {
    return { error: await nlsError(e) };
  }
}
export async function importItemsAction(f: FormData): Promise<FileCheck> {
  await requireRole(BANK_AUTHOR);
  if (!PROGRAM_CODES.includes(str(f, "program"))) return badParam();
  const file = await readUpload(f, parseItems);
  return "error" in file ? file : checked(() => examCall("ap_items_import", { p_program: str(f, "program"), p_rows: file.rows, p_commit: f.get("commit") === "1" }));
}
export async function importRosterAction(f: FormData): Promise<FileCheck> {
  await requireRole(EVENT_EDIT);
  if (!UUID.test(str(f, "event"))) return badParam();
  const file = await readUpload(f, parseDigitalRoster);
  return "error" in file ? file : checked(() => examCall("ap_roster_import", { p_event: str(f, "event"), p_rows: file.rows, p_commit: f.get("commit") === "1" }));
}

export async function bankStatusAction(f: FormData) {
  const ids = f.getAll("id").map(String), to = str(f, "to"), kind = str(f, "kind");
  if (!ids.length || !ids.every((i) => UUID.test(i)) || !["item", "task"].includes(kind)) return badParam();
  return run<number>([...BANK_AUTHOR, ...BANK_APPROVE], "ap_bank_status", { p_kind: kind, p_ids: ids, p_to: to, p_note: str(f, "note", 1000) || null }, (n) => ["nlm.moved", { n }]);
}
export async function saveTaskAction(f: FormData) {
  const titles = f.getAll("c_title").map(String), max = f.getAll("c_max").map(Number), guide = f.getAll("c_guide").map(String);
  const rubric: Criterion[] = titles.map((title, i) => ({ title: title.slice(0, 300), max: max[i] || 0, guide: guide[i] ?? "" }));
  return run<string>(BANK_AUTHOR, "ap_task_save", { p: {
    id: str(f, "id"), program: str(f, "program"), title: str(f, "title"), scenario: str(f, "scenario", 20_000), outputs: str(f, "outputs", 4000), topics: f.getAll("topics").map(String),
    level: str(f, "level"), branch: str(f, "branch"), ai_mode: str(f, "ai_mode"), portfolio: f.get("portfolio") === "on", rubric,
  } }, (code) => ["nlm.savedCode", { code }]);
}

export type BlueprintPayload = { id: string | null; program: string; title: string; kind: string; branch: string; minutes: number; practical_minutes: number; cells: Cell[]; tasks: BlueprintTask[] };
export async function saveBlueprintAction(p: BlueprintPayload) {
  if (!PROGRAM_CODES.includes(p?.program) || !(KINDS as string[]).includes(p.kind) || !Array.isArray(p.cells) || p.cells.length > 1000 || !p.title?.trim()) return badParam();
  return run<string>(BLUEPRINT_EDIT, "ap_blueprint_save", { p }, (code) => ["nlm.savedCode", { code }]);
}
export async function blueprintStatusAction(f: FormData) {
  return UUID.test(str(f, "id")) ? run(BLUEPRINT_EDIT, "ap_blueprint_status", { p_id: str(f, "id"), p_to: str(f, "to") }, () => ["nlm.saved"]) : badParam();
}

export async function saveEventAction(f: FormData) {
  const time = (k: string) => (str(f, k) ? `${str(f, k)}:00+07:00` : null);
  if (!time("starts_at") || !time("ends_at")) return badParam();
  return run<string>(EVENT_EDIT, "ap_event_save", { p: {
    id: str(f, "id"), program: str(f, "program"), kind: str(f, "kind"), name: str(f, "name"), org: str(f, "org"), province: str(f, "province"), starts_at: time("starts_at"), ends_at: time("ends_at"), status: str(f, "status") || null,
  } }, (code) => (str(f, "id") ? ["nlm.saved"] : ["nlm.evCreated", { code }]));
}
/** The key is made here and shown once; the database keeps only its hash. */
export async function addKeyAction(f: FormData) {
  const key = randomBytes(32).toString("base64url");
  return run(VNEID_ROLES, "ap_api_key_add", { p_org: str(f, "org"), p_hash: createHash("sha256").update(key).digest("hex"), p_last4: key.slice(-4) }, () => ["nlm.apiOnce", { key }]);
}
export async function keyOffAction(f: FormData) { return UUID.test(str(f, "id")) ? run(VNEID_ROLES, "ap_api_key_off", { p_id: str(f, "id") }, () => ["nlm.saved"]) : badParam(); }

export async function rateAction(f: FormData) {
  if (!UUID.test(str(f, "task"))) return badParam();
  const scores = Object.fromEntries([...f.keys()].filter((k) => k.startsWith("s_")).map((k) => [k.slice(2), num(f, k)]));
  return run<{ percent: number }>(RATE, "ap_rate", { p_task: str(f, "task"), p_scores: scores, p_note: str(f, "note", 4000) || null }, (r) => ["nlm.mkSaved", { n: r.percent }]);
}
export async function signAction(f: FormData) { return UUID.test(str(f, "id")) ? run<number>(["EXAM_BOARD"], "ap_sign", { p_session: str(f, "id") }, (n) => ["nlm.signed", { n }]) : badParam(); }
export async function issueAction(f: FormData) { return UUID.test(str(f, "id")) ? run<string>(["EXAM_BOARD", "PRODUCT_OWNER"], "ap_issue", { p_session: str(f, "id") }, (code) => ["nlm.issued", { code }]) : badParam(); }
export async function revokeAction(f: FormData) { return run(["EXAM_BOARD"], "ap_revoke", { p_code: str(f, "code", 60), p_reason: str(f, "reason", 1000) }, () => ["nlm.saved"]); }
