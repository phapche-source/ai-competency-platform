import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb, type PDFEmbeddedPage, type PDFFont, type PDFPage } from "pdf-lib";
import { shiftLabel, type BookingCard } from "@/lib/booking/types";
import { commitment, COMMITMENT_VERSION } from "./commitment";

const A4: [number, number] = [595.28, 841.89];
const X = 50, RIGHT = A4[0] - 50, WIDTH = RIGHT - X;
const SIZE = 10, LEAD = 14;
const INK = rgb(0.1, 0.1, 0.15), GREY = rgb(0.4, 0.42, 0.48), BRAND = rgb(0, 82 / 255, 204 / 255);

type Fonts = { reg: PDFFont; bold: PDFFont };
type Slot = { page: 0 | 1; x: number; y: number; width: number; size: number; bold: boolean; centered?: boolean };
type FieldKey = "name" | "dob" | "phone" | "email" | "code" | "session" | "center" | "signature" | "footer";
type Variant = "adult" | "minor" | "blank";

function wrap(text: string, font: PDFFont, size: number, width: number) {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(" ")) {
    const next = line ? `${line} ${word}` : word;
    if (line && font.widthOfTextAtSize(next, size) > width) { lines.push(line); line = word; } else line = next;
  }
  return [...lines, line];
}

const vnDate = (ymd: string | null | undefined) => (ymd ? ymd.slice(0, 10).split("-").reverse().join("/") : "");

function isMinor(dob: string | null, examDate: string) {
  if (!dob) return false;
  const [y, m, d] = dob.slice(0, 10).split("-");
  return `${Number(y) + 18}-${m}-${d}` > examDate.slice(0, 10);
}

async function newPdf() {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const dir = path.join(process.cwd(), "assets/fonts");
  const [reg, bold] = await Promise.all(["Regular", "Bold"].map(async (s) =>
    pdf.embedFont(await readFile(path.join(dir, `BeVietnamPro-${s}.ttf`)), { subset: true })));
  return { pdf, f: { reg, bold } };
}

/**
 * The fixed text of the form, always exactly two pages so that it prints on one double-sided sheet,
 * plus the places where a candidate's details go. Laid out once and reused for every candidate.
 */
async function layout(variant: Variant) {
  const c = commitment.vi;
  const { pdf, f } = await newPdf();
  const slots: Partial<Record<FieldKey, Slot>> = {};
  const minor = variant !== "adult";
  let page: PDFPage = pdf.addPage(A4);
  let y = A4[1] - 48;

  const center = (text: string, font: PDFFont, size: number, color = INK) => {
    page.drawText(text, { x: (A4[0] - font.widthOfTextAtSize(text, size)) / 2, y, size, font, color });
  };
  const para = (text: string, opt: { x?: number; font?: PDFFont; width?: number; bullet?: boolean } = {}) => {
    const x = (opt.x ?? X) + (opt.bullet ? 12 : 0);
    const font = opt.font ?? f.reg;
    if (opt.bullet) page.drawText("–", { x: x - 12, y, size: SIZE, font, color: INK });
    for (const l of wrap(text, font, SIZE, opt.width ?? RIGHT - x)) {
      page.drawText(l, { x, y, size: SIZE, font, color: INK });
      y -= LEAD;
    }
  };
  let n = 0;
  const heading = (text: string) => {
    y -= 7;
    page.drawText(`${++n}. ${text}`, { x: X, y, size: 11, font: f.bold, color: BRAND });
    y -= 16;
  };
  /** "Label: ......" with the place for the value kept in slots. */
  const field = (label: string, x: number, width: number, key?: FieldKey) => {
    page.drawText(`${label}:`, { x, y, size: SIZE, font: f.reg, color: INK });
    const vx = x + f.reg.widthOfTextAtSize(`${label}: `, SIZE) + 2;
    page.drawLine({ start: { x: vx, y: y - 3 }, end: { x: x + width, y: y - 3 }, thickness: 0.6, color: GREY, dashArray: [1, 2] });
    if (key) slots[key] = { page: 0, x: vx, y, width: x + width - vx, size: SIZE, bold: true };
  };
  const half = WIDTH / 2 - 8, col2 = X + WIDTH / 2 + 8;

  center("CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM", f.bold, 11); y -= 15;
  center("Độc lập - Tự do - Hạnh phúc", f.bold, 10.5); y -= 6;
  page.drawLine({ start: { x: A4[0] / 2 - 75, y }, end: { x: A4[0] / 2 + 75, y }, thickness: 0.8, color: INK });
  y -= 26;
  center(c.title.toUpperCase(), f.bold, 13.5, BRAND); y -= 15;
  center(c.subtitle, f.reg, 10); y -= 14;
  center(c.basis, f.reg, 9, GREY); y -= 14;

  heading("Thông tin thí sinh");
  field("Họ và tên", X, half, "name");
  field("Ngày sinh", col2, half, "dob"); y -= 18;
  // The database keeps only a hash of the ID number, so the candidate writes it by hand.
  field("Số CCCD", X, half);
  field("Điện thoại", col2, half, "phone"); y -= 18;
  field("Email", X, half, "email");
  field("Mã thí sinh", col2, half, "code"); y -= 18;
  field("Ngày, ca thi", X, half, "session");
  field("Điểm thi", col2, half, "center"); y -= 18;
  if (minor) {
    page.drawText(variant === "minor" ? "Thí sinh dưới 18 tuổi, cha mẹ hoặc người giám hộ ghi:" : "Nếu thí sinh dưới 18 tuổi, cha mẹ hoặc người giám hộ ghi:", { x: X, y, size: 9, font: f.reg, color: GREY });
    y -= 18;
    field("Họ tên người giám hộ", X, half);
    field("Quan hệ, điện thoại", col2, half); y -= 18;
  }

  heading(c.receiver.h); para(c.receiver.p);
  heading(c.data.h); c.data.p.forEach((p) => para(p, { bullet: true }));

  heading(c.purposes.h);
  const yes = RIGHT - 118, no = RIGHT - 56;
  para(c.purposes.lead); y += LEAD;
  page.drawText("Đồng ý", { x: yes - 10, y, size: 9, font: f.bold, color: INK });
  page.drawText("Không đồng ý", { x: no - 8, y, size: 9, font: f.bold, color: INK }); y -= LEAD + 3;
  c.purposes.rows.forEach((r, i) => {
    const top = y;
    page.drawText(`${i + 1})`, { x: X, y, size: SIZE, font: f.reg, color: INK });
    para(r, { x: X + 16, width: yes - X - 40 });
    for (const x of [yes, no + 14]) page.drawRectangle({ x, y: top - 3, width: 12, height: 12, borderColor: INK, borderWidth: 0.9 });
    y -= 4;
  });
  para(c.purposes.note);

  page = pdf.addPage(A4);
  y = A4[1] - 56;
  heading(c.storage.h); c.storage.p.forEach((p) => para(p, { bullet: true }));
  heading(c.rights.h); c.rights.p.forEach((p) => para(p, { bullet: true }));
  heading(c.candidate.h); c.candidate.p.forEach((p) => para(p, { bullet: true }));
  heading(c.aivac.h); c.aivac.p.forEach((p) => para(p, { bullet: true }));

  y -= 22;
  const place = "................................, ngày ........ tháng ........ năm 20......";
  page.drawText(place, { x: RIGHT - f.reg.widthOfTextAtSize(place, SIZE), y, size: SIZE, font: f.reg, color: INK });
  y -= 26;
  const signers = ["Thí sinh", ...(minor ? ["Cha mẹ/người giám hộ"] : []), "Đại diện AIVAC"];
  const w = WIDTH / signers.length;
  signers.forEach((who, i) => {
    const mid = X + w * i + w / 2;
    const put = (text: string, dy: number, font: PDFFont, size: number, color = INK) =>
      page.drawText(text, { x: mid - font.widthOfTextAtSize(text, size) / 2, y: y - dy, size, font, color });
    put(who, 0, f.bold, 10.5);
    put("(ký, ghi rõ họ tên)", 14, f.reg, 8.5, GREY);
    if (i === 1 && variant === "blank") put("(nếu thí sinh dưới 18 tuổi)", 26, f.reg, 8.5, GREY);
  });
  slots.signature = { page: 1, x: X + 4, y: y - 100, width: w - 8, size: 10, bold: true, centered: true };

  const foot = `AIVAC · Bản cam kết dữ liệu cá nhân, phiên bản ${COMMITMENT_VERSION}`;
  slots.footer = { page: 0, x: X + f.reg.widthOfTextAtSize(`${foot} `, 8), y: 28, width: 180, size: 8, bold: false };
  pdf.getPages().forEach((p, i) => {
    p.drawText(foot, { x: X, y: 28, size: 8, font: f.reg, color: GREY });
    p.drawText(`Trang ${i + 1}/2`, { x: RIGHT - 38, y: 28, size: 8, font: f.reg, color: GREY });
  });
  return { bytes: await pdf.save(), slots };
}

/** Forms for the given bookings, or one blank form when the list is null. */
export async function commitmentPdf(bookings: BookingCard[] | null): Promise<Uint8Array> {
  const { pdf, f } = await newPdf();
  pdf.setTitle(commitment.vi.title);
  pdf.setAuthor("AIVAC Việt Nam");

  const ready = new Map<Variant, Promise<{ pages: PDFEmbeddedPage[]; slots: Partial<Record<FieldKey, Slot>> }>>();
  const template = (v: Variant) => {
    if (!ready.has(v)) ready.set(v, layout(v).then(async ({ bytes, slots }) => ({ pages: await pdf.embedPdf(bytes, [0, 1]), slots })));
    return ready.get(v)!;
  };

  for (const b of bookings ?? [null]) {
    const { pages, slots } = await template(!b ? "blank" : isMinor(b.date_of_birth, b.exam_date) ? "minor" : "adult");
    const sheet = pages.map((bg) => { const p = pdf.addPage(A4); p.drawPage(bg); return p; });
    if (!b) continue;
    const put = (key: FieldKey, value: string | null, page?: PDFPage) => {
      const s = slots[key];
      if (!s || !value) return;
      const font = s.bold ? f.bold : f.reg;
      const full = font.widthOfTextAtSize(value, s.size);
      const size = full > s.width ? Math.max(6, (s.size * s.width) / full) : s.size;
      const x = s.centered ? s.x + (s.width - (full * size) / s.size) / 2 : s.x;
      (page ?? sheet[s.page]).drawText(value, { x, y: s.y, size, font, color: s.bold ? INK : GREY });
    };
    put("name", b.full_name.toUpperCase());
    put("dob", vnDate(b.date_of_birth));
    put("phone", b.phone);
    put("email", b.email);
    put("code", b.candidate_code);
    put("session", `${vnDate(b.exam_date)}, ${b.start_time ?? ""} (${shiftLabel(b.start_time, "vi")})`);
    put("center", b.center_name);
    put("signature", b.full_name);
    for (const p of sheet) put("footer", `· ${b.candidate_code} · ${b.booking_code}`, p);
  }
  return pdf.save();
}
