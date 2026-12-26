import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import QRCode from "qrcode";
import type { Result, Text } from "./types";

export type DigitalCredential = {
  code: string; program: string; holder: string; status: string; issued_at: string;
  payload: {
    result: Omit<Result, "topics">; framework: string; title: Text; audience: Text; program_name: Text; branch: Text | null;
    core: { code: string; percent: number; pass: boolean; name: Text }[]; domain_names: Record<string, Text>; level_name: Text & { band: Text | null };
  };
};

const BRAND = rgb(11 / 255, 61 / 255, 145 / 255), GREY = rgb(0.35, 0.38, 0.45), INK = rgb(0.1, 0.1, 0.15), LINE = rgb(0.85, 0.88, 0.93);
const day = (d: string) => new Date(d).toLocaleDateString("en-GB", { timeZone: "Asia/Ho_Chi_Minh" });

function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const lines: string[] = [];
  let cur = "";
  for (const w of text.split(/\s+/)) {
    const next = cur ? `${cur} ${w}` : w;
    if (cur && font.widthOfTextAtSize(next, size) > width) { lines.push(cur); cur = w; } else cur = next;
  }
  return cur ? [...lines, cur] : lines;
}

/**
 * Two pages: the certificate of result, then the report with the six domains and the core indicators.
 * It states AIVAC's own assessment against the published framework; it never claims recognition by the Ministry.
 */
export async function digitalCertificatePdf(c: DigitalCredential, verifyUrl: string): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const dir = path.join(process.cwd(), "assets/fonts");
  const [reg, bold] = await Promise.all(["Regular", "Bold"].map(async (w) => pdf.embedFont(await readFile(path.join(dir, `BeVietnamPro-${w}.ttf`)), { subset: true })));
  pdf.setTitle(c.code);
  pdf.setAuthor("AIVAC Việt Nam");
  const p = c.payload, r = p.result;
  const level = p.level_name.band ? `${p.level_name.band.vi} · ${p.level_name.vi}` : p.level_name.vi;
  const levelEn = p.level_name.band ? `${p.level_name.band.en} · ${p.level_name.en}` : p.level_name.en;

  const center = (page: PDFPage, text: string, y: number, font: PDFFont, size: number, color = INK) => {
    let s = size;
    while (s > 8 && font.widthOfTextAtSize(text, s) > page.getWidth() - 110) s -= 0.5;
    page.drawText(text, { x: (page.getWidth() - font.widthOfTextAtSize(text, s)) / 2, y, size: s, font, color });
  };

  const a = pdf.addPage([842, 595]);
  a.drawRectangle({ x: 18, y: 18, width: 806, height: 559, borderColor: BRAND, borderWidth: 3 });
  a.drawRectangle({ x: 28, y: 28, width: 786, height: 539, borderColor: BRAND, borderWidth: 0.8 });
  center(a, "AIVAC VIỆT NAM", 520, bold, 14, BRAND);
  center(a, p.title.vi, 480, bold, 23, BRAND);
  center(a, p.title.en, 458, reg, 13, GREY);
  center(a, "Chứng nhận / This is to certify that", 420, reg, 12, GREY);
  center(a, c.holder.toUpperCase(), 383, bold, 27);
  center(a, `${p.audience.vi}${p.branch ? ` · ${p.branch.vi}` : ""}`, 360, reg, 12, GREY);
  center(a, "có kết quả đánh giá ở mức / was assessed at", 328, reg, 12, GREY);
  center(a, level, 294, bold, 21, BRAND);
  center(a, levelEn, 274, reg, 12, GREY);
  const total = r.total != null && r.practical_max != null ? `${r.total}/${r.theory_max + r.practical_max} (lý thuyết / theory ${r.theory}/${r.theory_max}, thực hành / practical ${r.practical}/${r.practical_max})` : `${r.theory}/${r.theory_max}`;
  center(a, `Điểm / Score: ${total}`, 246, reg, 12);
  center(a, `Khung tham chiếu / Framework: ${p.framework}`, 226, reg, 11);
  a.drawText(`Mã xác thực / Verification code: ${c.code}`, { x: 70, y: 168, size: 11, font: bold });
  a.drawText(`Ngày cấp / Issued: ${day(c.issued_at)}`, { x: 70, y: 148, size: 11, font: reg });
  a.drawText(`Tra cứu / Verify: ${verifyUrl}`, { x: 70, y: 128, size: 9, font: reg, color: BRAND });
  const note = "Kết quả do AIVAC Việt Nam đánh giá theo khung năng lực ban hành kèm thông tư nêu trên. Đây không phải văn bằng, chứng chỉ do Bộ Giáo dục và Đào tạo cấp hoặc công nhận.";
  const noteEn = "Assessed by AIVAC Vietnam against the framework issued with the circular named above. It is not a certificate issued or recognised by the Ministry of Education and Training.";
  [...wrap(note, reg, 8, 560), ...wrap(noteEn, reg, 8, 560)].forEach((l, i) => a.drawText(l, { x: 70, y: 92 - i * 11, size: 8, font: reg, color: GREY }));
  const qr = await pdf.embedPng(await QRCode.toBuffer(verifyUrl, { errorCorrectionLevel: "M", margin: 1, width: 300 }));
  a.drawImage(qr, { x: 662, y: 68, width: 105, height: 105 });

  const b = pdf.addPage([595, 842]);
  let y = 780;
  const heading = (vi: string, en: string) => { y -= 14; b.drawText(`${vi} / ${en}`, { x: 50, y, size: 12, font: bold, color: BRAND }); y -= 22; };
  center(b, "BÁO CÁO KẾT QUẢ NĂNG LỰC SỐ", y, bold, 17, BRAND); y -= 18;
  center(b, "DIGITAL COMPETENCY REPORT", y, reg, 11, GREY); y -= 26;
  for (const line of [`${c.holder} · ${c.code}`, `${p.program_name.vi} / ${p.program_name.en}`, `Khung / Framework: ${p.framework}`, `Mức / Level: ${level} / ${levelEn}`].flatMap((x) => wrap(x, reg, 10, 495))) {
    b.drawText(line, { x: 50, y, size: 10, font: reg }); y -= 16;
  }
  const row = (name: Text, pct: number, color = BRAND) => {
    const lines = [...wrap(name.vi, reg, 10, 270), ...wrap(name.en, reg, 8, 270).map((l) => `~${l}`)];
    lines.forEach((l, i) => b.drawText(l.replace(/^~/, ""), { x: 50, y: y - i * 12, size: l.startsWith("~") ? 8 : 10, font: reg, color: l.startsWith("~") ? GREY : INK }));
    b.drawRectangle({ x: 335, y: y - 2, width: 160, height: 9, color: LINE });
    if (pct > 0) b.drawRectangle({ x: 335, y: y - 2, width: 1.6 * pct, height: 9, color });
    b.drawText(`${Math.round(pct)}%`, { x: 505, y: y - 1, size: 10, font: bold });
    y -= lines.length * 12 + 8;
  };
  heading("Điểm lý thuyết theo miền năng lực", "Theory score by domain");
  for (const [code, pct] of Object.entries(r.domains).sort(([m], [n]) => m.localeCompare(n))) row(p.domain_names[code] ?? { vi: code, en: code }, pct);
  if (p.core.length) {
    heading("Chỉ số cốt lõi", "Core indicators");
    for (const g of p.core) row(g.name, g.percent, g.pass ? rgb(0.05, 0.55, 0.35) : rgb(0.75, 0.15, 0.15));
  }
  heading("Kết quả theo mức", "Result by level");
  for (const l of r.levels) {
    const prac = r.practical_levels?.find((x) => x.level === l.level);
    b.drawText(`${l.level}:  lý thuyết / theory ${Math.round(l.percent ?? 0)}%${prac ? `,  thực hành / practical ${Math.round(prac.percent ?? 0)}%` : ""}`, { x: 50, y, size: 10, font: reg }); y -= 16;
  }
  [...wrap(note, reg, 8, 495), ...wrap(noteEn, reg, 8, 495)].forEach((l, i) => b.drawText(l, { x: 50, y: 70 - i * 11, size: 8, font: reg, color: GREY }));
  return pdf.save();
}
