/**
 * Automatic checks run on every AI-drafted item before an examiner sees it.
 * They catch the flaws found in earlier banks (e.g. the key being the longest
 * option) and near-duplicates of items already in the bank.
 */
export type QualityFlag = "KEY_LONGEST" | "LENGTH_SPREAD" | "BANNED_PHRASE" | "NEAR_DUPLICATE" | "NEGATIVE_STEM" | "VI_MISSING";

type Opt = { key: string; text_en: string; text_vi: string };
type Item = { stem_en: string; stem_vi: string; options: Opt[]; correct: string };

const words = (s: string) => s.toLowerCase().normalize("NFC").replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter((w) => w.length > 2);

export function similarity(a: string, b: string) {
  const A = new Set(words(a)), B = new Set(words(b));
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const w of A) if (B.has(w)) inter++;
  return inter / (A.size + B.size - inter);
}

export function checkItem(it: Item, bankStems: string[]): { flags: QualityFlag[]; maxSimilarity: number } {
  const flags: QualityFlag[] = [];
  const len = it.options.map((o) => o.text_en.length);
  const keyLen = it.options.find((o) => o.key === it.correct)?.text_en.length ?? 0;
  const others = len.filter((_, i) => it.options[i].key !== it.correct);
  if (others.length && keyLen > Math.max(...others) * 1.1) flags.push("KEY_LONGEST");
  if (Math.max(...len) > Math.min(...len) * 2.2) flags.push("LENGTH_SPREAD");
  const all = [it.stem_en, ...it.options.map((o) => o.text_en)].join(" ").toLowerCase();
  if (/all of the above|none of the above|both a and b|tất cả các đáp án|không đáp án nào/.test(all)) flags.push("BANNED_PHRASE");
  if (/\b(not|except)\b/.test(it.stem_en) && !/\b(NOT|EXCEPT)\b/.test(it.stem_en)) flags.push("NEGATIVE_STEM");
  if (!it.stem_vi.trim() || it.options.some((o) => !o.text_vi.trim())) flags.push("VI_MISSING");
  const maxSimilarity = bankStems.reduce((m, s) => Math.max(m, similarity(it.stem_en, s)), 0);
  if (maxSimilarity >= 0.6) flags.push("NEAR_DUPLICATE");
  return { flags, maxSimilarity };
}
