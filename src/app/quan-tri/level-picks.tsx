import type { Criterion } from "@/lib/ops/shared";

/** One level select per criterion; the server reads them as lv:<code>. */
export function LevelPicks({ criteria, pick }: { criteria: Criterion[]; pick: string }) {
  return (
    <div className="space-y-2">
      {criteria.map((c) => (
        <label key={c.code} className="block">{c.code} · {c.title}
          <select name={`lv:${c.code}`} required defaultValue="" className="input mt-1">
            <option value="" disabled>{pick}</option>
            {c.levels.map((l) => <option key={l.level_code} value={l.level_code}>{l.level_code} ({l.score}) · {l.descriptor.slice(0, 160)}</option>)}
          </select>
        </label>
      ))}
    </div>
  );
}
