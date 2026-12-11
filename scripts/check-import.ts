// Usage: node scripts/check-import.ts <file.xlsx> <F1..F6> <THEORY|L1..L5>
import { readFileSync } from "node:fs";
import { parseVthriveWorkbook, summarize } from "../src/lib/import/vthrive-xlsx.ts";

const [file, population, stage] = process.argv.slice(2);
const buf = readFileSync(file);
const res = await parseVthriveWorkbook(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), { population, stage: stage as never });
console.log(JSON.stringify({ summary: summarize(res.items), errors: res.errors, skipped: res.skippedSheets, sample: res.items.slice(0, 1) }, null, 1));
