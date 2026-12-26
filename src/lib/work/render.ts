import "server-only";
import ExcelJS from "exceljs";
import JSZip from "jszip";

const MIME: Record<string, string> = {
  pdf: "application/pdf", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif",
  mp4: "video/mp4", webm: "video/webm", mov: "video/quicktime", mp3: "audio/mpeg", wav: "audio/wav", m4a: "audio/mp4",
};
const TEXT = ["txt", "csv", "md", "json", "py", "js", "ts", "html", "htm", "css", "sql", "ipynb", "xml", "yml", "yaml", "svg", "log", "tsv", "r"];
const MAX_UNZIPPED = 60 * 1024 * 1024;
export const ext = (name: string) => name.toLowerCase().match(/\.([a-z0-9]{1,8})$/)?.[1] ?? "";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const page = (body: string) =>
  `<!doctype html><meta charset="utf-8"><style>body{font:14px/1.6 system-ui,sans-serif;margin:16px;color:#0f172a}pre{white-space:pre-wrap;word-break:break-word}table{border-collapse:collapse;margin-bottom:24px}td{border:1px solid #cbd5e1;padding:3px 8px;vertical-align:top}h2{font-size:15px}</style>${body}`;

/** Opens a zip-based file, refusing one that would unpack to far more than it should. */
export async function openZip(data: ArrayBuffer): Promise<JSZip> {
  const zip = await JSZip.loadAsync(data);
  let total = 0;
  zip.forEach((_, f) => { total += (f as unknown as { _data?: { uncompressedSize?: number } })._data?.uncompressedSize ?? 0; });
  if (total > MAX_UNZIPPED || Object.keys(zip.files).length > 3000) throw new Error("ZIP_TOO_LARGE");
  return zip;
}

/** Paragraph text of a Word or PowerPoint part. */
const xmlText = (xml: string, para: RegExp) =>
  xml.split(para).map((p) => [...p.matchAll(/<(?:w|a):t(?:\s[^>]*)?>([^<]*)<\/(?:w|a):t>|<w:tab\/>/g)].map((m) => m[1] ?? "\t").join("")).filter((s) => s.trim())
    .join("\n").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");

export type Rendered = { body: ArrayBuffer | string; type: string };

/** Turns a submitted file into something the browser shows inside the page, without handing over the original where it can be avoided. */
export async function render(name: string, data: ArrayBuffer): Promise<Rendered> {
  const e = ext(name);
  const html = (body: string): Rendered => ({ body: page(body), type: "text/html; charset=utf-8" });
  if (MIME[e]) return { body: data, type: MIME[e] };
  if (TEXT.includes(e)) return html(`<pre>${esc(new TextDecoder().decode(data.slice(0, 2_000_000)))}</pre>`);
  try {
    if (e === "docx") return html(`<pre>${esc(xmlText((await (await openZip(data)).file("word/document.xml")?.async("string")) ?? "", /<\/w:p>/))}</pre>`);
    if (e === "pptx") {
      const zip = await openZip(data);
      const slides = Object.keys(zip.files).filter((f) => /^ppt\/slides\/slide\d+\.xml$/.test(f)).sort((a, b) => Number(a.match(/\d+/)) - Number(b.match(/\d+/)));
      const parts = await Promise.all(slides.map(async (s, i) => `<h2>${i + 1}</h2><pre>${esc(xmlText(await zip.file(s)!.async("string"), /<\/a:p>/))}</pre>`));
      return html(parts.join(""));
    }
    if (e === "xlsx") {
      await openZip(data);
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(data);
      return html(wb.worksheets.map((ws) => {
        const rows: string[] = [];
        ws.eachRow({ includeEmpty: false }, (r) => {
          if (rows.length >= 1000) return;
          const cells: string[] = [];
          for (let c = 1; c <= Math.min(ws.columnCount, 60); c++) {
            const cell = r.getCell(c);
            // Show the formula next to its value: markers check how a number was reached.
            cells.push(`<td>${esc(cell.text ?? "")}${cell.formula ? `<br><small style="color:#64748b">=${esc(cell.formula)}</small>` : ""}</td>`);
          }
          rows.push(`<tr>${cells.join("")}</tr>`);
        });
        return `<h2>${esc(ws.name)}</h2><table>${rows.join("")}</table>`;
      }).join(""));
    }
    if (e === "zip") {
      const zip = await openZip(data);
      return html(`<ul>${Object.values(zip.files).filter((f) => !f.dir).map((f) => `<li>${esc(f.name)}</li>`).join("")}</ul>`);
    }
  } catch { /* damaged or oversized file: falls through to the notice */ }
  return html(`<p>Không xem trực tiếp được tệp này. / This file cannot be shown here.</p>`);
}
