import { UUID } from "@/lib/rpc-error";

/** Thrown when a form field is missing or malformed; the person sees the "bad input" message. */
export class BadField extends Error {}

export const text = (f: FormData, k: string, max = 4000) => String(f.get(k) ?? "").trim().slice(0, max);
export const textOrNull = (f: FormData, k: string, max?: number) => text(f, k, max) || null;
export function uuid(f: FormData, k: string): string {
  const v = text(f, k);
  if (!UUID.test(v)) throw new BadField(k);
  return v;
}
export const uuidOrNull = (f: FormData, k: string) => (text(f, k) ? uuid(f, k) : null);
export function oneOf(f: FormData, k: string, allowed: readonly string[]): string {
  const v = text(f, k);
  if (!allowed.includes(v)) throw new BadField(k);
  return v;
}
export const bool = (f: FormData, k: string) => ["1", "on", "true"].includes(text(f, k));
export function num(f: FormData, k: string, min: number, max: number): number {
  const v = Number(text(f, k).replace(",", "."));
  if (!text(f, k) || !Number.isFinite(v) || v < min || v > max) throw new BadField(k);
  return v;
}
export const numOrNull = (f: FormData, k: string, min: number, max: number) => (text(f, k) ? num(f, k, min, max) : null);
export const dateOrNull = (f: FormData, k: string) => {
  const v = text(f, k);
  if (v && !/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new BadField(k);
  return v || null;
};
/** Every value of a repeated field (checkbox group), limited to the allowed list. */
export const many = (f: FormData, k: string, allowed: readonly string[]) => f.getAll(k).map(String).filter((v) => allowed.includes(v));
/** A form that sends its content as one JSON field. */
export function json<T>(f: FormData, k: string, max = 200_000): T {
  const raw = String(f.get(k) ?? "");
  if (!raw || raw.length > max) throw new BadField(k);
  try { return JSON.parse(raw) as T; } catch { throw new BadField(k); }
}
