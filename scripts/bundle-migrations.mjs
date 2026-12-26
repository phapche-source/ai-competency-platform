// Joins db/migrations files into one transaction to paste into the Supabase SQL editor, plus the undo bundle in reverse order.
// Usage: node scripts/bundle-migrations.mjs <from-to[,from-to]> <output path without extension>
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const DIR = "db/migrations";
const UNDO = "_quay_lai.sql";
const [ranges, out] = process.argv.slice(2);
if (!ranges || !out) {
  console.error("Usage: node scripts/bundle-migrations.mjs <from-to[,from-to]> <output path>");
  process.exit(1);
}
const spans = ranges.split(",").map((r) => {
  const [a, b] = r.split("-").map(Number);
  return [a, b ?? a];
});
const number = (f) => Number(f.match(/^app_(\d+)_/)?.[1]);
const files = readdirSync(DIR)
  .filter((f) => f.endsWith(".sql") && !f.endsWith(UNDO) && spans.some(([a, b]) => number(f) >= a && number(f) <= b))
  .sort((a, b) => number(a) - number(b) || a.localeCompare(b));

const problems = [];
if (!files.length) problems.push("no migration in range");
const replaced = new Map();
for (const f of files) {
  if (!existsSync(join(DIR, f.replace(/\.sql$/, UNDO)))) problems.push(`${f}: undo file missing`);
  const sql = readFileSync(join(DIR, f), "utf8");
  if (/^\s*(begin|commit|rollback)\s*;/im.test(sql.replace(/\$(\w*)\$[\s\S]*?\$\1\$/g, ""))) problems.push(`${f}: contains begin/commit`);
  for (const [, name] of sql.matchAll(/create\s+or\s+replace\s+function\s+([\w.]+)/gi)) {
    replaced.set(name, new Set([...(replaced.get(name) ?? []), f]));
  }
}
for (const [name, from] of replaced) if (from.size > 1) console.warn(`check order: ${name} is defined in ${[...from].join(", ")}`);
if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}

const bundle = (list, done) =>
  ["begin;", "set local lock_timeout = '10s';", ...list.map((f) => `\n-- ===== ${f} =====\n${readFileSync(join(DIR, f), "utf8").trim()}`),
    "\nnotify pgrst, 'reload schema';", "commit;", `select '${done}' as ket_qua;`, ""].join("\n");
mkdirSync(dirname(out), { recursive: true });
writeFileSync(`${out}.sql`, bundle(files, "Đã cập nhật xong"));
writeFileSync(`${out}${UNDO}`, bundle(files.map((f) => f.replace(/\.sql$/, UNDO)).reverse(), "Đã quay lại bản trước"));
console.log(`${files.length} migrations -> ${out}.sql`);
