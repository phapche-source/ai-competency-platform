import "server-only";
import { createHash } from "node:crypto";
import { inflateRawSync } from "node:zlib";

export type FileReason = "TYPE_MISMATCH" | "MACRO" | "PROGRAM_INSIDE" | "LOCKED" | "DAMAGED" | "TOO_COMPRESSED" | "ACTIVE_CONTENT";
export type FileCheck = { verdict: "CLEAN" | "SUSPECT" | "BROKEN"; reasons: FileReason[]; sha256: string };

const starts = (b: Buffer, ...hex: string[]) => hex.some((h) => b.subarray(0, h.length / 2).toString("hex") === h);
const PROGRAM = /\.(exe|dll|scr|com|bat|cmd|ps1|vbs|vbe|js|jse|wsf|msi|jar|apk|sh|lnk|hta|iso|reg)$/i;

type Entry = { name: string; packed: number; size: number; locked: boolean };
/** Names and sizes from the zip's own table of contents; null when the file is cut short or damaged. */
function zipEntries(b: Buffer): Entry[] | null {
  let end = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 65_600); i--) if (b.readUInt32LE(i) === 0x06054b50) { end = i; break; }
  if (end < 0) return null;
  const out: Entry[] = [];
  let p = b.readUInt32LE(end + 16);
  for (let n = b.readUInt16LE(end + 10); n > 0; n--) {
    if (p + 46 > b.length || b.readUInt32LE(p) !== 0x02014b50) return null;
    const name = b.readUInt16LE(p + 28);
    out.push({ locked: !!(b.readUInt16LE(p + 8) & 1), packed: b.readUInt32LE(p + 20), size: b.readUInt32LE(p + 24), name: b.subarray(p + 46, p + 46 + name).toString("utf8") });
    p += 46 + name + b.readUInt16LE(p + 30) + b.readUInt16LE(p + 32);
  }
  return out;
}

/** PDF object streams hide their text; the first ones are opened so that hidden scripts are seen too. */
function pdfText(b: Buffer): string {
  let s = b.toString("latin1");
  let from = 0, opened = 0;
  while (opened < 200 && s.length < 60_000_000) {
    const a = b.indexOf("ObjStm", from);
    if (a < 0) break;
    const start = b.indexOf("stream", a), stop = b.indexOf("endstream", start);
    if (start < 0 || stop < 0) break;
    const data = start + 6 + (b[start + 6] === 13 ? 2 : 1);
    try { s += inflateRawSync(b.subarray(data + 2, stop), { maxOutputLength: 5_000_000 }).toString("latin1"); } catch { /* not readable: the visible part is still checked */ }
    from = stop; opened++;
  }
  return s;
}

/**
 * Checks an uploaded file by its content, not by its name: does it match its type, can it be opened,
 * does it carry macros, scripts or programs. This is not an antivirus engine; a doubtful file is
 * held back until a member of staff releases it.
 */
export function checkFile(b: Buffer, type: string, name: string): FileCheck {
  const sha256 = createHash("sha256").update(b).digest("hex");
  const bad = new Set<FileReason>();
  let broken = false;
  const office = /openxmlformats/.test(type), zip = /zip/.test(type), oldOffice = /msword|ms-excel|ms-powerpoint/.test(type);
  if (starts(b, "4d5a", "7f454c46", "cafebabe", "feedface", "feedfacf")) bad.add("PROGRAM_INSIDE");
  else if (type === "application/pdf") {
    if (b.subarray(0, 1024).indexOf("%PDF-") < 0) bad.add("TYPE_MISMATCH");
    else if (b.subarray(-2048).indexOf("%%EOF") < 0) broken = true;
    else {
      const s = pdfText(b);
      if (/\/(JavaScript|JS|Launch|EmbeddedFile)\b/.test(s)) bad.add("ACTIVE_CONTENT");
      if (/\/Encrypt\b/.test(s)) bad.add("LOCKED");
    }
  } else if (office || zip) {
    if (starts(b, "d0cf11e0a1b11ae1")) bad.add(office ? "LOCKED" : "TYPE_MISMATCH");
    else if (!starts(b, "504b0304", "504b0506")) bad.add("TYPE_MISMATCH");
    else {
      const list = zipEntries(b);
      if (!list) broken = true;
      else {
        if (list.some((e) => PROGRAM.test(e.name))) bad.add("PROGRAM_INSIDE");
        if (list.some((e) => /vbaProject\.bin$/i.test(e.name) || /\.(docm|xlsm|pptm)$/i.test(e.name))) bad.add("MACRO");
        if (list.some((e) => e.locked)) bad.add("LOCKED");
        const size = list.reduce((a, e) => a + e.size, 0);
        if (size > 500_000_000 || size > Math.max(20_000_000, b.length * 200)) bad.add("TOO_COMPRESSED");
        if (office && !list.some((e) => e.name === "[Content_Types].xml")) bad.add("TYPE_MISMATCH");
      }
    }
  } else if (oldOffice) {
    if (!starts(b, "d0cf11e0a1b11ae1")) bad.add("TYPE_MISMATCH");
    else if (b.includes(Buffer.from("_VBA_PROJECT", "utf16le"))) bad.add("MACRO");
  } else if (type === "image/png") { if (!starts(b, "89504e47")) bad.add("TYPE_MISMATCH"); else if (b.subarray(-64).indexOf("IEND") < 0) broken = true; }
  else if (type === "image/jpeg") { if (!starts(b, "ffd8ff")) bad.add("TYPE_MISMATCH"); }
  else if (type === "image/webp") { if (b.subarray(8, 12).toString() !== "WEBP") bad.add("TYPE_MISMATCH"); }
  else if (/^video\/(mp4|quicktime)$/.test(type)) { if (!/ftyp|moov|mdat|wide/.test(b.subarray(4, 8).toString("latin1"))) bad.add("TYPE_MISMATCH"); }
  else if (type === "video/webm") { if (!starts(b, "1a45dfa3")) bad.add("TYPE_MISMATCH"); }
  else if (type.startsWith("text/") && b.subarray(0, 8000).includes(0) && !starts(b, "fffe", "feff")) bad.add("TYPE_MISMATCH");
  if (PROGRAM.test(name)) bad.add("PROGRAM_INSIDE");
  if (broken) return { verdict: "BROKEN", reasons: ["DAMAGED"], sha256 };
  return { verdict: bad.size ? "SUSPECT" : "CLEAN", reasons: [...bad], sha256 };
}
