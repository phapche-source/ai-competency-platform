import { dateLocale } from "@/i18n/config";
import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import fontkit from "@pdf-lib/fontkit";
import { degrees, PDFDocument, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import QRCode from "qrcode";
import type { MyCredential } from "./verify";

const BRAND = rgb(11 / 255, 61 / 255, 145 / 255);
const GREY = rgb(0.35, 0.38, 0.45);

function center(page: PDFPage, text: string, y: number, font: PDFFont, size: number, color = rgb(0.1, 0.1, 0.15)) {
  const w = font.widthOfTextAtSize(text, size);
  page.drawText(text, { x: (page.getWidth() - w) / 2, y, size, font, color });
}

const fmtDate = (d: string | null | undefined, locale: "vi" | "en") =>
  d ? new Date(d).toLocaleDateString(dateLocale(locale), { day: "2-digit", month: "2-digit", year: "numeric" }) : "—";

/** Bilingual A4-landscape certificate with a QR code that opens the public verification page. */
export async function certificatePdf(c: MyCredential, verifyUrl: string): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const dir = path.join(process.cwd(), "assets/fonts");
  const [reg, bold] = await Promise.all([
    pdf.embedFont(await readFile(path.join(dir, "BeVietnamPro-Regular.ttf")), { subset: true }),
    pdf.embedFont(await readFile(path.join(dir, "BeVietnamPro-Bold.ttf")), { subset: true }),
  ]);
  pdf.setTitle(`V-THRIVE ${c.credential_code}`);
  pdf.setAuthor("AIVAC Việt Nam");
  const page = pdf.addPage([842, 595]);
  const W = page.getWidth(), H = page.getHeight();

  page.drawRectangle({ x: 18, y: 18, width: W - 36, height: H - 36, borderColor: BRAND, borderWidth: 3 });
  page.drawRectangle({ x: 28, y: 28, width: W - 56, height: H - 56, borderColor: BRAND, borderWidth: 0.8 });
  if (c.is_pilot) {
    page.drawText("PILOT · THÍ ĐIỂM", { x: 230, y: 150, size: 52, font: bold, color: rgb(0.85, 0.2, 0.2), opacity: 0.07, rotate: degrees(20) });
  }

  center(page, "AIVAC VIỆT NAM", H - 80, bold, 14, BRAND);
  center(page, "CHỨNG NHẬN NĂNG LỰC TRÍ TUỆ NHÂN TẠO", H - 125, bold, 24, BRAND);
  center(page, "AI COMPETENCY CERTIFICATE", H - 150, reg, 14, GREY);
  center(page, "Chứng nhận / This certifies that", H - 195, reg, 12, GREY);
  center(page, c.holder_name.toUpperCase(), H - 235, bold, 28);
  center(page, "đã đạt cấp độ / has achieved the level", H - 268, reg, 12, GREY);
  center(page, `${c.level} · ${c.awarded_title}`, H - 302, bold, 20, BRAND);
  center(page, `Khung năng lực V-THRIVE 1.2${c.framework_label ? ` · ${c.framework_label}` : ""}`, H - 330, reg, 12);

  const L = 70, base = 120;
  page.drawText(`Mã chứng chỉ / Certificate code: ${c.credential_code}`, { x: L, y: base + 40, size: 11, font: bold });
  page.drawText(`Ngày cấp / Issued: ${fmtDate(c.issued_at, "vi")}`, { x: L, y: base + 20, size: 11, font: reg });
  page.drawText(`Hiệu lực đến / Valid until: ${fmtDate(c.expires_at, "vi")}`, { x: L, y: base, size: 11, font: reg });
  page.drawText("Tra cứu / Verify:", { x: L, y: base - 25, size: 9, font: reg, color: GREY });
  page.drawText(verifyUrl, { x: L, y: base - 38, size: 9, font: reg, color: BRAND });
  page.drawText("Chứng chỉ bậc V-THRIVE (D1–D8) do AIVAC Việt Nam cấp; không phải chứng chỉ của USAII.", { x: L, y: 52, size: 8, font: reg, color: GREY });
  page.drawText("V-THRIVE level credential (D1–D8) issued by AIVAC Vietnam; not a USAII credential.", { x: L, y: 41, size: 8, font: reg, color: GREY });

  const qr = await QRCode.toBuffer(verifyUrl, { errorCorrectionLevel: "M", margin: 1, width: 300 });
  const img = await pdf.embedPng(qr);
  page.drawImage(img, { x: W - 70 - 110, y: base - 45, width: 110, height: 110 });
  page.drawText("Quét để xác minh / Scan to verify", { x: W - 70 - 118, y: base - 60, size: 8, font: reg, color: GREY });

  return pdf.save();
}
