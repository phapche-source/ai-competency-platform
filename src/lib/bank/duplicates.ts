/** Finds pairs of items whose stems share most of their words. Fast enough for tens of thousands of items. */
export type TextRow = [id: string, stem: string, options: string | null];
const words = (s: string) => [...new Set(s.toLowerCase().normalize("NFC").replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter((w) => w.length > 1))];

export function findDuplicates(rows: TextRow[], threshold = 0.6): [string, string, number][] {
  const sets = rows.map((r) => words(r[1]));
  const freq = new Map<string, number>();
  for (const s of sets) for (const w of s) freq.set(w, (freq.get(w) ?? 0) + 1);
  // Rarest words first: two sets with overlap >= threshold must share a word among their first few rare words.
  for (const s of sets) s.sort((a, b) => freq.get(a)! - freq.get(b)! || (a < b ? -1 : 1));
  const index = new Map<string, number[]>(), out: [string, string, number][] = [];
  const order = rows.map((_, i) => i).filter((i) => sets[i].length > 2).sort((a, b) => sets[a].length - sets[b].length);
  for (const i of order) {
    const a = sets[i], prefix = a.length - Math.ceil(threshold * a.length) + 1, seen = new Set<number>(), A = new Set(a);
    for (const w of a.slice(0, prefix)) {
      const hits = index.get(w);
      for (const j of hits ?? []) {
        if (seen.has(j) || sets[j].length < threshold * a.length) continue;
        seen.add(j);
        let n = 0;
        for (const x of sets[j]) if (A.has(x)) n++;
        const score = n / (a.length + sets[j].length - n);
        if (score < threshold) continue;
        // Same stem with other options is a sibling, not a copy: options count for a third.
        const oa = new Set(words(rows[i][2] ?? "")), ob = words(rows[j][2] ?? "");
        const share = oa.size + ob.length ? (() => { const m = ob.filter((x) => oa.has(x)).length; return m / (oa.size + ob.length - m); })() : 1;
        out.push([rows[i][0], rows[j][0], Math.round((score * 2 + share) / 3 * 1e4) / 1e4]);
      }
      if (hits) hits.push(i); else index.set(w, [i]);
    }
  }
  return out.sort((x, y) => y[2] - x[2]);
}
