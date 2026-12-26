import "server-only";
import { createHash } from "node:crypto";
import net from "node:net";
import JSZip from "jszip";
import { ext } from "./render";

export type Finding = { code: string; detail?: string };
export type Scan = { verdict: "CLEAN" | "FLAGGED" | "BLOCKED"; findings: Finding[]; sha256: string; size: number };

const latin = (b: Buffer) => b.toString("latin1");
const starts = (b: Buffer, ...bytes: number[]) => bytes.every((x, i) => b[i] === x);
const isZip = (b: Buffer) => starts(b, 0x50, 0x4b, 3, 4) || starts(b, 0x50, 0x4b, 5, 6);
const isOle = (b: Buffer) => starts(b, 0xd0, 0xcf, 0x11, 0xe0);
const isExe = (b: Buffer) => starts(b, 0x4d, 0x5a) || starts(b, 0x7f, 0x45, 0x4c, 0x46) || starts(b, 0xcf, 0xfa, 0xed, 0xfe) || starts(b, 0xca, 0xfe, 0xba, 0xbe);
const MAGIC: Record<string, (b: Buffer) => boolean> = {
  pdf: (b) => latin(b.subarray(0, 1024)).includes("%PDF-"), png: (b) => starts(b, 0x89, 0x50, 0x4e, 0x47), jpg: (b) => starts(b, 0xff, 0xd8), jpeg: (b) => starts(b, 0xff, 0xd8),
  webp: (b) => latin(b.subarray(8, 12)) === "WEBP", docx: isZip, xlsx: isZip, pptx: isZip, zip: isZip, doc: isOle, xls: isOle, ppt: isOle,
  mp4: (b) => latin(b.subarray(4, 8)) === "ftyp", mov: (b) => ["ftyp", "moov", "mdat", "wide", "free"].includes(latin(b.subarray(4, 8))), webm: (b) => starts(b, 0x1a, 0x45, 0xdf, 0xa3),
};
const PROGRAMS = /\.(exe|dll|scr|com|bat|cmd|ps1|vbs|vbe|jse|wsf|hta|msi|jar|apk|lnk|reg|pif|sh|dylib|so)$/i;
const TEXTUAL = ["txt", "csv", "md", "py", "ipynb", "json", "html", "js", "sql"];
// The harmless industry test string for virus scanners, written in two parts so that this source file does not trip one.
const EICAR = "X5O!P%@AP[4\\PZX54(P^)7CC)7}$" + "EICAR-STANDARD-ANTIVIRUS-TEST-FILE";
const MAX_ENTRY = 60 * 1024 * 1024;

/** Personal data and passwords that should not be inside submitted work. Only the kind and the count are kept, never the value. */
function sensitive(text: string): Finding[] {
  const out: Finding[] = [];
  const hit = (code: string, re: RegExp, ok: (s: string) => boolean = () => true) => {
    const n = [...text.matchAll(re)].filter((m) => ok(m[0])).length;
    if (n) out.push({ code, detail: String(n) });
  };
  hit("PII_CCCD", /(?<![\d.])0\d{2}[0-3]\d{8}(?![\d.])/g);
  hit("PII_CARD", /(?<!\d)(?:\d[ -]?){15}\d(?!\d)/g, (s) => {
    const d = s.replace(/\D/g, "");
    return [...d].reverse().reduce((sum, c, i) => { const v = Number(c) * (i % 2 ? 2 : 1); return sum + (v > 9 ? v - 9 : v); }, 0) % 10 === 0;
  });
  hit("SECRET", /-----BEGIN [A-Z ]*PRIVATE KEY-----|\bsk-[A-Za-z0-9_-]{20,}|\bAKIA[0-9A-Z]{16}\b|\bgh[pousr]_[A-Za-z0-9]{30,}|\bAIza[0-9A-Za-z_-]{35}\b/g);
  return out;
}

/** Asks a ClamAV server when one is configured (CLAMAV_HOST, CLAMAV_PORT). Returns the name of the malware, or null. */
function clamav(data: Buffer): Promise<string | null | undefined> {
  const host = process.env.CLAMAV_HOST;
  if (!host) return Promise.resolve(undefined);
  return new Promise((resolve) => {
    const s = net.connect(Number(process.env.CLAMAV_PORT ?? 3310), host);
    let reply = "";
    s.setTimeout(20_000, () => { s.destroy(); resolve(undefined); });
    s.on("error", () => resolve(undefined));
    s.on("data", (d) => { reply += d.toString(); });
    s.on("end", () => resolve(/stream: (.+) FOUND/.exec(reply)?.[1] ?? (reply.includes("OK") ? null : undefined)));
    s.on("connect", () => {
      s.write("zINSTREAM\0");
      for (let i = 0; i < data.length; i += 65_536) {
        const part = data.subarray(i, i + 65_536), len = Buffer.alloc(4);
        len.writeUInt32BE(part.length);
        s.write(len); s.write(part);
      }
      s.write(Buffer.alloc(4));
    });
  });
}

/**
 * Checks one submitted file by content, not by name. Without a ClamAV server this finds disguised programs, macros, active
 * PDF content, archive tricks and leaked personal data, but it does not know virus signatures.
 */
export async function scan(name: string, bytes: ArrayBuffer): Promise<Scan> {
  const b = Buffer.from(bytes), e = ext(name), block: Finding[] = [], flag: Finding[] = [];
  const content = latin(b.subarray(0, 30 * 1024 * 1024));
  if (isExe(b) || PROGRAMS.test(name) || (b[0] === 0x23 && b[1] === 0x21 && !["py", "txt", "md"].includes(e))) block.push({ code: "PROGRAM" });
  if (content.includes(EICAR)) block.push({ code: "MALWARE", detail: "EICAR" });
  if (MAGIC[e] && !MAGIC[e](b)) block.push({ code: "NOT_WHAT_IT_SAYS", detail: e });
  if (isOle(b) && !["doc", "xls", "ppt"].includes(e) && !block.length) block.push({ code: "NOT_WHAT_IT_SAYS", detail: e });
  if (isOle(b) && /V\0B\0A\0|_VBA_PROJECT|Attribut\0?e VB_/.test(content)) block.push({ code: "MACRO" });
  if (e === "pdf") {
    if (/\/Launch\b/.test(content)) block.push({ code: "PDF_LAUNCH" });
    if (/\/(JavaScript|JS)\b/.test(content)) flag.push({ code: "PDF_SCRIPT" });
    if (/\/EmbeddedFile\b/.test(content)) flag.push({ code: "PDF_ATTACHMENT" });
    if (/\/Encrypt\b/.test(content)) flag.push({ code: "ENCRYPTED" });
  }
  let words = TEXTUAL.includes(e) ? b.subarray(0, 5_000_000).toString("utf8") : "";
  if (isZip(b)) {
    try {
      const zip = await JSZip.loadAsync(b);
      const files = Object.values(zip.files).filter((f) => !f.dir);
      const size = (f: JSZip.JSZipObject) => (f as unknown as { _data?: { uncompressedSize?: number } })._data?.uncompressedSize ?? 0;
      const total = files.reduce((n, f) => n + size(f), 0);
      if (total > 400 * 1024 * 1024 || files.length > 5000 || (total > 50 * 1024 * 1024 && total / b.length > 150)) block.push({ code: "ZIP_BOMB" });
      else {
        const office = ["docx", "xlsx", "pptx"].includes(e);
        if (files.some((f) => /vbaProject\.bin$/i.test(f.name))) block.push({ code: "MACRO" });
        const bad = files.find((f) => PROGRAMS.test(f.name));
        if (bad) block.push({ code: "PROGRAM_IN_ZIP", detail: bad.name.slice(-80) });
        if (files.some((f) => /\.(zip|rar|7z|gz|tar)$/i.test(f.name))) flag.push({ code: "NESTED_ZIP" });
        if (office && files.some((f) => /embeddings\/.*\.bin$/i.test(f.name))) flag.push({ code: "EMBEDDED_OBJECT" });
        for (const f of files) {
          if (size(f) > MAX_ENTRY) continue;
          const inner = ext(f.name), read = office ? /(document|slides\/slide\d+|sharedStrings|sheet\d+)\.xml$/.test(f.name) : TEXTUAL.includes(inner);
          if (!office && !read) {
            if (isExe(Buffer.from(await f.async("uint8array")).subarray(0, 8))) block.push({ code: "PROGRAM_IN_ZIP", detail: f.name.slice(-80) });
          } else if (read && words.length < 5_000_000) words += "\n" + (await f.async("string")).slice(0, 2_000_000).replace(/<\/w:p>|<\/a:p>|<\/si>|<\/c>/g, "\n").replace(/<[^>]+>/g, "");
        }
      }
    } catch (x) {
      if (/encrypt/i.test(String(x))) flag.push({ code: "ENCRYPTED" }); else block.push({ code: "DAMAGED" });
    }
  }
  if (words) flag.push(...sensitive(words));
  const virus = await clamav(b);
  if (virus) block.push({ code: "MALWARE", detail: virus.slice(0, 80) });
  return { verdict: block.length ? "BLOCKED" : flag.length ? "FLAGGED" : "CLEAN", findings: [...block, ...flag], sha256: createHash("sha256").update(b).digest("hex"), size: b.length };
}
