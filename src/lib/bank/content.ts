/** The shape of an item's content for every item type, shared by the composer, preview, import and export. */
export type Lang2 = { vi?: string; en?: string };
export type Opt = { key: string; text: Lang2 };
export type Region = { key: string; x: number; y: number; w: number; h: number };
export type Options = Opt[] | { left: Opt[]; right: Opt[] } | { stimulus: string; regions: Region[] } | null;
export type Key = Partial<{ correct: string[]; correct_order: string[]; statements: { id: string; value: boolean }[]; pairs: [string, string][]; accepted: string[]; guide: string; criteria: { title: string; max: number }[] }>;
export type Answer = Partial<{ selected: string[]; statements: { id: string; value: boolean }[]; order: string[]; pairs: [string, string][]; text: string; x: number; y: number }>;
export type Content = { type: string; stem: Lang2; options: Options; key: Key; rationale?: Lang2 | null };
export type BankItem = Content & { code: string; revision?: number; f: string; c: string; l: number; d?: string | null; status?: string; seconds?: number | null; stimulus?: string | null };

export const CHOICE = ["mcq", "multi_select"], LISTED = ["mcq", "multi_select", "true_false", "ordering"];
export const AUTO_TYPES = ["mcq", "multi_select", "true_false", "ordering", "matching", "fill_blank", "hotspot"];
export const OPEN_TYPES = ["short_response", "extended_response", "case_based", "scenario_based", "data_based", "code_or_artifact", "performance", "portfolio_evidence", "oral_response"];
export const ITEM_TYPES = [...AUTO_TYPES, ...OPEN_TYPES];
export const DIFFICULTIES = ["EASY", "MEDIUM", "HARD"];

/** Older rows keep option text as textVi/textEn; newer ones as text.vi/text.en. */
type RawOpt = { key?: unknown; id?: unknown; text?: Lang2 | string; textVi?: string; textEn?: string };
const opt = (o: RawOpt): Opt => ({ key: String(o.key ?? o.id ?? ""), text: typeof o.text === "string" ? { vi: o.text } : { vi: o.text?.vi ?? o.textVi, en: o.text?.en ?? o.textEn } });
export function readOptions(raw: unknown): Options {
  if (Array.isArray(raw)) return raw.map(opt);
  if (raw && typeof raw === "object") {
    const o = raw as { left?: RawOpt[]; right?: RawOpt[]; stimulus?: string; regions?: Region[] };
    if (o.left || o.right) return { left: (o.left ?? []).map(opt), right: (o.right ?? []).map(opt) };
    if (o.regions) return { stimulus: o.stimulus ?? "", regions: o.regions };
  }
  return null;
}
export const readContent = (r: { type: string; stem: unknown; options: unknown; key?: unknown; rationale?: unknown }): Content =>
  ({ type: r.type, stem: (r.stem ?? {}) as Lang2, options: readOptions(r.options), key: (r.key ?? {}) as Key, rationale: (r.rationale ?? null) as Lang2 | null });
export const say = (t: Lang2 | null | undefined, lang: "vi" | "en" = "vi") => (lang === "vi" ? t?.vi || t?.en : t?.en || t?.vi) ?? "";

// ---------------------------------------------------------------- one item as one spreadsheet row, and back
const LETTERS = ["A", "B", "C", "D", "E", "F", "G", "H"];
export const COLUMNS = ["code", "revision", "f", "c", "l", "d", "type", "status", "stem_vi", "stem_en", ...LETTERS.flatMap((x) => [`${x}_vi`, `${x}_en`]), "key", "rationale_vi", "rationale_en", "other_options"] as const;
export type Row = Record<string, string>;

export function toRow(i: BankItem): Row {
  const list = Array.isArray(i.options) ? i.options : [];
  const r: Row = {
    code: i.code, revision: String(i.revision ?? ""), f: i.f, c: i.c, l: String(i.l), d: i.d ?? "", type: i.type, status: i.status ?? "", stem_vi: i.stem.vi ?? "", stem_en: i.stem.en ?? "",
    key: Object.keys(i.key).length ? keyToText(i.type, i.key) : "", rationale_vi: i.rationale?.vi ?? "", rationale_en: i.rationale?.en ?? "", other_options: i.options && !Array.isArray(i.options) ? JSON.stringify(i.options) : "",
  };
  list.forEach((o, n) => { if (LETTERS[n]) { r[`${LETTERS[n]}_vi`] = o.text.vi ?? ""; r[`${LETTERS[n]}_en`] = o.text.en ?? ""; } });
  return r;
}
function keyToText(type: string, k: Key) {
  if (CHOICE.includes(type)) return (k.correct ?? []).join(",");
  if (type === "ordering") return (k.correct_order ?? []).join(",");
  if (type === "fill_blank") return (k.accepted ?? k.correct ?? []).join(" | ");
  return JSON.stringify(k);
}
function keyFromText(type: string, s: string): Key {
  if (!s) return {};
  const list = s.split(",").map((x) => x.trim()).filter(Boolean);
  if (CHOICE.includes(type)) return { correct: list };
  if (type === "ordering") return { correct_order: list };
  if (type === "fill_blank") { const a = s.split("|").map((x) => x.trim()).filter(Boolean); return { accepted: a, correct: a.slice(0, 1) }; }
  try { return JSON.parse(s) as Key; } catch { return {}; }
}
/** `keys` are the option keys the item has now: older items use a, b, c or 1, 2, 3 instead of letters. */
export function fromRow(r: Row, keys?: string[]): BankItem {
  const type = r.type || "mcq";
  let options: Options = LETTERS.flatMap((x, n): Opt[] => (r[`${x}_vi`] || r[`${x}_en`] ? [{ key: keys?.[n] ?? (type === "true_false" ? String(n + 1) : x), text: lang(r[`${x}_vi`], r[`${x}_en`]) }] : []));
  if (r.other_options) try { options = readOptions(JSON.parse(r.other_options)); } catch { options = null; }
  if (Array.isArray(options) && !options.length) options = null;
  const rationale = lang(r.rationale_vi, r.rationale_en);
  return { code: r.code ?? "", revision: r.revision ? Number(r.revision) : undefined, f: r.f ?? "", c: r.c ?? "", l: Number(r.l) || 0, d: r.d || null, type, stem: lang(r.stem_vi, r.stem_en), options, key: keyFromText(type, r.key ?? ""), rationale: Object.keys(rationale).length ? rationale : null };
}
const lang = (vi?: string, en?: string): Lang2 => ({ ...(vi ? { vi } : {}), ...(en ? { en } : {}) });

/** Columns whose value differs, for the re-import comparison. Empty key and rationale columns mean "not in this file". */
export function changedColumns(now: Row, next: Row): string[] {
  const norm = (s?: string) => (s ?? "").normalize("NFC").replace(/\r\n/g, "\n").trim();
  return COLUMNS.filter((c) => !["code", "revision", "status", "f", "c", "type"].includes(c)).filter((c) => (!["key", "rationale_vi", "rationale_en"].includes(c) || norm(next[c])) && norm(now[c]) !== norm(next[c]));
}
