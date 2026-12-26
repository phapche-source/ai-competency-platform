"use server";
import { randomUUID } from "node:crypto";
import ExcelJS from "exceljs";
import JSZip from "jszip";
import { revalidatePath } from "next/cache";
import { callRpc, orNull, payload, readRpc, text } from "@/lib/admin-rpc";
import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/config";
import { rpcError, type ActionResult } from "@/lib/rpc-error";
import { changedColumns, COLUMNS, fromRow, readContent, say, toRow, type Answer, type BankItem, type Key, type Options, type Row } from "@/lib/bank/content";
import { findDuplicates, type TextRow } from "@/lib/bank/duplicates";
import { fromQti } from "@/lib/bank/qti";
import { createUserClient } from "@/lib/supabase/server";

const PATH = "/quan-tri/kho-cau";
const num = (f: FormData, k: string) => (text(f, k) ? Number(text(f, k)) : null);

export async function bulkEdit(f: FormData): Promise<ActionResult> {
  const { t } = await getT();
  const ids = f.getAll("ids").map(String), what = text(f, "$what");
  if (!ids.length) return { error: t("acad.pickFirst") };
  if (what === "anchorOn" || what === "anchorOff") {
    return callRpc("app_anchor_set", { p_ids: ids, p_on: what === "anchorOn", p_group: orNull(f, "anchor_group"), p_note: text(f, "reason") }, PATH);
  }
  const fields = Object.fromEntries(["c", "l", "d", "cognitive", "seconds", "stage", "family", "stimulus", "ai", "outcome", "security", "due", "license"].map((k) => [k, text(f, `set_${k}`)]).filter(([, v]) => v));
  if (!Object.keys(fields).length) return { error: t("acad.bk.nothing") };
  const r = await readRpc<{ done: number; skipped: { code: string; why: string }[] }>("app_item_bulk", { p_ids: ids, p_fields: fields, p_reason: text(f, "reason") });
  if (r.error !== undefined) return { error: r.error };
  revalidatePath(PATH, "layout");
  const bad = r.data.skipped.slice(0, 3).map((x) => `${x.code}: ${rpcError(t, { message: x.why })}`).join(" ");
  return r.data.skipped.length ? { error: `${t("acad.partDone", { n: r.data.done, m: r.data.skipped.length })} ${bad}` } : { ok: t("acad.allDone", { n: r.data.done }) };
}
export const addFlag = async (f: FormData) => callRpc("app_item_flag", { p_item: text(f, "id"), p_kind: text(f, "kind"), p_note: text(f, "note") }, PATH);
export const clearFlag = async (f: FormData) => callRpc("app_item_flag_clear", { p_flag: text(f, "id"), p_note: text(f, "note") }, PATH);

export type Draft = { id: string | null; revision: number | null; type: string; f: string; c: string; l: number; d: string; cognitive: string; seconds: string; stage: string; stimulus: string; license: string; note: string; stem: { vi: string; en: string }; options: Options; key: Key; rationale: { vi: string; en: string } };
export async function composeItem(d: Draft): Promise<ActionResult & { code?: string }> {
  const key = d.type === "fill_blank" ? { ...d.key, accepted: (d.key.accepted ?? []).map((x) => x.trim()).filter(Boolean) } : d.key;
  const r = await readRpc<{ code: string }>("app_item_compose", { p: { ...d, key } });
  if (r.error !== undefined) return { error: r.error };
  revalidatePath(PATH, "layout");
  return { ok: (await getT()).t("acad.bk.savedAs", { code: r.data.code }), code: r.data.code };
}
export const tryAnswer = async (type: string, options: Options, key: Key, answer: Answer) => readRpc<boolean | null>("app_item_try", { p_type: type, p_options: options, p_key: key, p_answer: answer });

// ---------------------------------------------------------------- source material
const MEDIA: Record<string, { kind: string; magic: (b: Buffer) => boolean }> = {
  "image/png": { kind: "IMAGE", magic: (b) => b.subarray(1, 4).toString() === "PNG" }, "image/jpeg": { kind: "IMAGE", magic: (b) => b[0] === 0xff && b[1] === 0xd8 }, "image/webp": { kind: "IMAGE", magic: (b) => b.subarray(8, 12).toString() === "WEBP" },
  "audio/mpeg": { kind: "AUDIO", magic: (b) => b.subarray(0, 3).toString() === "ID3" || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0) }, "audio/wav": { kind: "AUDIO", magic: (b) => b.subarray(8, 12).toString() === "WAVE" },
  "audio/mp4": { kind: "AUDIO", magic: (b) => b.subarray(4, 8).toString() === "ftyp" }, "video/mp4": { kind: "VIDEO", magic: (b) => b.subarray(4, 8).toString() === "ftyp" },
};
export async function saveStimulus(f: FormData): Promise<ActionResult> {
  const { t } = await getT();
  const p: Record<string, string> = payload(f), file = f.get("file");
  delete p.file;
  if (file instanceof File && file.size) {
    const spec = MEDIA[file.type];
    if (!spec || spec.kind !== p.kind) return { error: t("acad.src.badType") };
    if (file.size > 20_000_000) return { error: t("acad.src.tooBig") };
    const bytes = Buffer.from(await file.arrayBuffer());
    if (!spec.magic(bytes)) return { error: t("acad.src.badType") };
    const path = `${randomUUID()}.${file.type.split("/")[1].replace("mpeg", "mp3")}`;
    const { error } = await (await createUserClient()).storage.from("bank-media").upload(path, bytes, { contentType: file.type });
    if (error) return { error: error.message };
    p.file_path = path; p.mime = file.type;
  }
  return callRpc("app_stimulus_save", { p }, PATH);
}
export const stepStimulus = async (f: FormData) => callRpc("app_stimulus_step", { p_id: text(f, "id"), p_to: text(f, "to") }, PATH);
export const saveViva = async (f: FormData) => callRpc("app_viva_save", { p: { ...payload(f), populations: f.getAll("pop").join(",") } }, PATH);
export const stepViva = async (f: FormData) => callRpc("app_viva_step", { p_id: text(f, "id"), p_to: text(f, "to"), p_note: orNull(f, "note") }, PATH);

// ---------------------------------------------------------------- duplicates
export async function scanDuplicates(f: FormData): Promise<ActionResult> {
  const { t } = await getT();
  const limit = Math.min(0.95, Math.max(0.4, Number(text(f, "limit")) || 0.6)), rows: TextRow[] = [];
  for (let from = 0; from < 40_000; from += 2000) {
    const r = await readRpc<TextRow[]>("app_item_texts", { p_offset: from });
    if (r.error !== undefined) return { error: r.error };
    rows.push(...r.data);
    if (r.data.length < 2000) break;
  }
  const pairs = findDuplicates(rows, limit).slice(0, 5000);
  const r = await readRpc<number>("app_dup_save", { p_pairs: pairs });
  if (r.error !== undefined) return { error: r.error };
  revalidatePath(PATH, "layout");
  return { ok: t("acad.dp.scanned", { n: rows.length, p: pairs.length, x: r.data }) };
}
export const decideDuplicate = async (f: FormData) => callRpc("app_dup_decide", { p_id: text(f, "id"), p_decision: text(f, "to"), p_note: orNull(f, "note") }, PATH);

// ---------------------------------------------------------------- import
export type Diff = { code: string; error?: string; changes: { column: string; before: string; after: string }[] };
export type ImportView = { error?: string; ok?: string; rows?: { code: string; text: string; errors: string[] }[]; diff?: Diff[]; total?: number; bad?: number };
const cell = (c: ExcelJS.Cell) => { const v = c.value; return v && typeof v === "object" && "richText" in v ? v.richText.map((x) => x.text).join("") : c.text; };

async function readTable(bytes: ArrayBuffer): Promise<Row[]> {
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(bytes);
  const sheet = book.worksheets[0], names: string[] = [], rows: Row[] = [];
  let head = 0;
  sheet?.eachRow((row, n) => {
    if (!head) { if (cell(row.getCell(1)).trim() === "code") { head = n; row.eachCell((c, i) => { names[i] = cell(c).trim(); }); } return; }
    const r: Row = {};
    names.forEach((name, i) => { if ((COLUMNS as readonly string[]).includes(name)) r[name] = cell(row.getCell(i)).trim(); });
    if (r.code || r.stem_vi) rows.push(r);
  });
  return rows;
}
/** Reads a ZIP of QTI items. Limits the number and size of files, so a small archive cannot unpack into something huge. */
async function readZip(bytes: ArrayBuffer): Promise<{ items: BankItem[]; skipped: string[] }> {
  const zip = await JSZip.loadAsync(bytes), items: BankItem[] = [], skipped: string[] = [];
  const files = Object.values(zip.files).filter((x) => !x.dir && /\.xml$/i.test(x.name) && !/imsmanifest\.xml$/i.test(x.name));
  if (files.length > 2000) throw new Error("too many");
  type Meta = { f: string; c: string; l: number; d?: string; stem_en?: string };
  const metaFile = zip.file("aivac-metadata.json");
  let total = 0;
  const read = async (x: JSZip.JSZipObject) => { const s = await x.async("string"); total += s.length; if (total > 50_000_000) throw new Error("too big"); return s; };
  const meta = metaFile ? (JSON.parse(await read(metaFile)) as Record<string, Meta>) : {};
  for (const x of files) {
    const i = fromQti(await read(x));
    if (!i) { skipped.push(x.name); continue; }
    const m = Object.hasOwn(meta, i.code) ? meta[i.code] : null;
    if (m) Object.assign(i, { f: m.f, c: m.c, l: m.l, d: m.d ?? null, stem: { ...i.stem, ...(m.stem_en ? { en: m.stem_en } : {}) } });
    items.push(i);
  }
  return { items, skipped };
}

export async function importItems(f: FormData): Promise<ImportView> {
  const { t } = await getT();
  const file = f.get("file"), kind = text(f, "kind") === "UPDATE" ? "UPDATE" : "NEW";
  if (!(file instanceof File) || !file.size) return { error: t("acad.ext.needFile") };
  if (file.size > 10_000_000) return { error: t("acad.im.tooBig") };
  const bytes = await file.arrayBuffer(), name = file.name.toLowerCase();
  let items: BankItem[] = [], rows: Row[] = [], skipped: string[] = [], format = "XLSX";
  try {
    if (name.endsWith(".xlsx")) { rows = await readTable(bytes); items = rows.map((r) => fromRow(r)); }
    else if (name.endsWith(".zip")) { format = "QTI_ZIP"; ({ items, skipped } = await readZip(bytes)); }
    else if (name.endsWith(".xml")) { format = "QTI"; const i = fromQti(Buffer.from(bytes).toString("utf8")); if (i) items = [i]; }
    else if (name.endsWith(".json")) {
      format = "JSON";
      const j = JSON.parse(Buffer.from(bytes).toString("utf8")) as { items?: BankItem[] } | BankItem[];
      items = (Array.isArray(j) ? j : j.items ?? []).map((x) => ({ ...x, ...readContent(x) }));
    }
  } catch { return { error: t("acad.im.unreadable") }; }
  if (!items.length || items.length > 2000) return { error: t("acad.im.unreadable") };
  const fill = (v: string | null | undefined, k: string) => v || text(f, k) || undefined;

  if (kind === "UPDATE") {
    if (format !== "XLSX") return { error: t("acad.im.updateXlsx") };
    const cur = await readRpc<{ code: string; type: string; status: string; revision: number; stem: unknown; options: unknown; key: unknown; rationale: unknown; d: string | null; l: number }[]>("app_items_current", { p_codes: rows.map((r) => r.code) });
    if (cur.error !== undefined) return { error: cur.error };
    const byCode = new Map(cur.data.map((c) => [c.code, c]));
    const diff: Diff[] = [], send: Record<string, unknown>[] = [];
    for (const r of rows) {
      const c = byCode.get(r.code);
      if (!c) { diff.push({ code: r.code, error: t("acad.e.ITEM_NOT_FOUND"), changes: [] }); continue; }
      const now: BankItem = { ...readContent(c), code: c.code, revision: c.revision, f: r.f, c: r.c, l: c.l, d: c.d, status: c.status };
      const before = toRow(now), columns = changedColumns(before, r);
      if (!columns.length) continue;
      const stale = Number(r.revision) !== c.revision, locked = !["DRAFT", "REVISION"].includes(c.status);
      diff.push({ code: r.code, error: locked ? t("acad.e.ITEM_LOCKED") : stale ? t("acad.e.ITEM_CHANGED") : undefined, changes: columns.map((k) => ({ column: k, before: before[k] ?? "", after: r[k] ?? "" })) });
      if (locked || stale) continue;
      const next = fromRow({ ...r, type: c.type }, Array.isArray(now.options) ? now.options.map((o) => o.key) : undefined), has = (re: RegExp) => columns.some((k) => re.test(k));
      send.push({ code: r.code, revision: c.revision, f: r.f, c: r.c, l: String(next.l || c.l), type: c.type, d: r.d, ...(has(/^stem/) ? { stem: { ...now.stem, ...next.stem } } : {}), ...(has(/^[A-H]_|other/) ? { options: next.options } : {}), ...(has(/^key$/) ? { key: next.key } : {}), ...(has(/^rationale/) ? { rationale: { ...now.rationale, ...next.rationale } } : {}) });
    }
    if (!diff.length) return { ok: t("acad.im.noChange") };
    if (text(f, "commit") !== "1") return { diff, total: rows.length, bad: diff.filter((d) => d.error).length };
    if (!send.length) return { error: t("acad.im.nothingValid"), diff };
    const r = await readRpc<{ id?: string; bad: number; total: number }>("app_import_submit", { p_kind: "UPDATE", p_format: format, p_file: file.name, p_rows: send });
    if (r.error !== undefined) return { error: r.error };
    revalidatePath(PATH, "layout");
    return r.data.id ? { ok: t("acad.im.sent", { n: r.data.total - r.data.bad }) } : { error: t("acad.im.nothingValid") };
  }
  const send = items.map((i) => ({ code: i.code, type: i.type, stem: i.stem, options: i.options, key: i.key, rationale: i.rationale ?? null, d: i.d ?? null, seconds: i.seconds ?? null, f: fill(i.f, "f"), c: fill(i.c, "c"), l: String(i.l || text(f, "l")), license: text(f, "license"), note: file.name }));
  const r = await readRpc<{ id?: string; bad: number; total: number; rows: { code: string; stem: { vi?: string }; errors: string[] }[] }>("app_import_submit", { p_kind: "NEW", p_format: format, p_file: file.name, p_rows: send });
  if (r.error !== undefined) return { error: r.error };
  revalidatePath(PATH, "layout");
  const bad = r.data.rows.filter((x) => x.errors.length).map((x) => ({ code: x.code, text: say(x.stem).slice(0, 120), errors: x.errors.map((e) => t(`acad.e.${e}` as MessageKey)) }));
  const lost = skipped.map((s) => ({ code: s, text: "", errors: [t("acad.im.unsupported")] }));
  return { ...(r.data.id ? { ok: t("acad.im.sent", { n: r.data.total - r.data.bad }) } : { error: t("acad.im.nothingValid") }), rows: [...bad, ...lost] };
}
export const decideImport = async (f: FormData) => callRpc("app_import_decide", { p_id: text(f, "id"), p_to: text(f, "to"), p_note: orNull(f, "note") }, PATH);

// ---------------------------------------------------------------- export, leaks, targets, queue
export const requestExport = async (f: FormData) => callRpc("app_export_request", { p_filter: payload(f), p_format: text(f, "format"), p_keys: f.has("keys"), p_reason: text(f, "reason") }, PATH);
export const decideExport = async (f: FormData) => callRpc("app_export_decide", { p_id: text(f, "id"), p_ok: text(f, "to") === "APPROVED", p_note: orNull(f, "note") }, PATH);
export const reportLeak = async (f: FormData) => callRpc("app_leak_report", { p: payload(f) }, PATH);
export const stepLeak = async (f: FormData) => callRpc("app_leak_step", { p_id: text(f, "id"), p_to: text(f, "to"), p_note: text(f, "note"), p_outcome: orNull(f, "outcome") }, PATH);
export async function saveTargets(f: FormData): Promise<ActionResult> {
  const rows = [...f.entries()].filter(([k, v]) => k.startsWith("t:") && String(v).trim() !== "").map(([k, v]) => { const [, c, l] = k.split(":"); return { c, l, t: Number(v) }; });
  return callRpc("app_bank_target_save", { p_f: text(f, "f"), p_rows: rows }, PATH);
}
export const saveStageDays = async (f: FormData) => callRpc("app_stage_days_save", { p_status: text(f, "status"), p_days: num(f, "days") }, PATH);
