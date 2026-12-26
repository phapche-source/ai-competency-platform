import type { ExamAnswer } from "./theory";
import type { SavePayload } from "./practical";

export function validAnswer(a: unknown): a is ExamAnswer | null {
  if (a === null) return true;
  if (typeof a !== "object") return false;
  const o = a as Record<string, unknown>;
  if (Array.isArray(o.selected)) return o.selected.length <= 10 && o.selected.every((k) => typeof k === "string" && /^[A-Z0-9]{1,3}$/.test(k));
  if (typeof o.text === "string") return o.text.length <= 6000;
  if (Array.isArray(o.statements))
    return o.statements.length <= 20 && o.statements.every((s) => s && typeof s === "object" && typeof (s as { value: unknown }).value === "boolean");
  return false;
}

/** Files a candidate may attach to a practical task. */
export const MAX_FILE = 20 * 1024 * 1024;
export const FILE_TYPES = /^(application\/(pdf|zip|x-zip-compressed|msword|vnd\.openxmlformats-officedocument\.[\w.]+|vnd\.ms-excel|vnd\.ms-powerpoint)|image\/(png|jpeg|webp)|text\/(plain|csv|markdown)|video\/(mp4|webm|quicktime))$/;

export const validSeq = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= 20;

export function validPayload(x: unknown): x is SavePayload {
  if (!x || typeof x !== "object") return false;
  const o = x as Record<string, unknown>;
  if (o.declaration !== undefined && typeof o.declaration !== "boolean") return false;
  if (o.seq !== undefined && !validSeq(o.seq)) return false;
  if (o.text !== undefined && (typeof o.text !== "string" || o.text.length > 60_000)) return false;
  if (o.ai_log !== undefined && (typeof o.ai_log !== "string" || o.ai_log.length > 60_000)) return false;
  if (o.files !== undefined && (!Array.isArray(o.files) || o.files.length > 20 || !o.files.every((f) => typeof f === "string" && f.length < 300))) return false;
  if ((o.text !== undefined || o.files !== undefined || o.ai_log !== undefined) && o.seq === undefined) return false;
  return true;
}
