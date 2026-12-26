import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb, type PDFImage } from "pdf-lib";
import type { NextRequest } from "next/server";
import type { MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { rpc } from "@/lib/rpc";
import { UUID } from "@/lib/rpc-error";
import { period } from "./period";
import { FUNNEL_KEYS, type SchoolReport } from "./types";

const [W, H] = [595.28, 841.89], X = 50, R = W - 50;
const INK = rgb(0.1, 0.1, 0.15), GREY = rgb(0.4, 0.42, 0.48), LINE = rgb(0.87, 0.89, 0.92);
const vn = (d: string) => d.slice(0, 10).split("-").reverse().join("/");
const hex = (c: string | null | undefined) => {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(c ?? "") ?? ["", "00", "52", "cc"];
  return rgb(parseInt(m[1], 16) / 255, parseInt(m[2], 16) / 255, parseInt(m[3], 16) / 255);
};

/** The organisation's own logo, name, colour and footer (set under "Nhận diện báo cáo"). */
async function schoolPdf(r: SchoolReport, from: string, to: string) {
  const { t } = await getT();
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const [reg, bold] = await Promise.all(["Regular", "Bold"].map(async (s) => pdf.embedFont(await readFile(path.join(process.cwd(), "assets", "fonts", `BeVietnamPro-${s}.ttf`)), { subset: true })));
  const g = r.branding, brand = hex(g?.primary_color);
  let logo: PDFImage | null = null;
  if (g?.logo_base64) logo = await (g.logo_mime === "image/png" ? pdf.embedPng(g.logo_base64) : pdf.embedJpg(g.logo_base64)).catch(() => null);

  let page = pdf.addPage([W, H]), y = H - 50;
  const fit = (s: string, width: number, size: number, font = reg) => { let v = s; while (v.length > 1 && font.widthOfTextAtSize(v, size) > width) v = `${v.slice(0, -2)}…`; return v; };
  const need = (h: number) => { if (y - h < 70) { page = pdf.addPage([W, H]); y = H - 50; } };
  const text = (s: string, size = 10, font = reg, color = INK, x = X, width = R - x) => page.drawText(fit(s, width, size, font), { x, y, size, font, color });
  const para = (s: string, size = 9.5, color = GREY) => {
    let line = "";
    const out = () => { need(14); text(line, size, reg, color); y -= 14; line = ""; };
    for (const w of s.split(" ")) { const n = line ? `${line} ${w}` : w; if (reg.widthOfTextAtSize(n, size) > R - X) { out(); line = w; } else line = n; }
    out();
  };
  const heading = (s: string) => { need(60); y -= 14; text(s, 12.5, bold, brand); y -= 20; };
  const bar = (label: string, value: number, top: number, shown: string) => {
    need(18); text(label, 10, reg, INK, X, 190);
    const w = Math.max(1, (220 * value) / Math.max(top, 1));
    page.drawRectangle({ x: X + 200, y: y - 1, width: w, height: 9, color: brand });
    page.drawText(shown, { x: X + 206 + w, y, size: 10, font: bold, color: INK });
    y -= 18;
  };
  const table = (head: string[], widths: number[], rows: (string | number | null)[][]) => {
    const put = (cells: (string | number | null)[], font = reg, color = INK) => { let x = X; cells.forEach((c, i) => { page.drawText(fit(String(c ?? "—"), widths[i] - 6, 9, font), { x, y, size: 9, font, color }); x += widths[i]; }); page.drawLine({ start: { x: X, y: y - 5 }, end: { x: R, y: y - 5 }, thickness: 0.5, color: LINE }); y -= 18; };
    need(40); put(head, bold, GREY);
    for (const row of rows) { need(20); put(row); }
  };

  if (logo) { const k = Math.min(150 / logo.width, 46 / logo.height); page.drawImage(logo, { x: X, y: y - logo.height * k + 10, width: logo.width * k, height: logo.height * k }); y -= logo.height * k + 12; }
  text(g?.display_name || r.org.name, 11, bold, GREY); y -= 26;
  text(t("rpt.pdfTitle"), 18, bold, brand); y -= 20;
  text(t("rpt.pdfPeriod", { a: vn(from), b: vn(to) }), 10.5, reg, GREY); y -= 20;
  para(t("rpt.schoolLead"));

  heading(t("rpt.funnel"));
  for (const k of FUNNEL_KEYS) bar(t(`rpt.${k}` as MessageKey), r.funnel[k], r.funnel.registered, String(r.funnel[k]));
  para(t("rpt.funnelNote"));

  const groups = r.by_framework.length > 1 ? [{ framework: "", scores: r.scores }, ...r.by_framework] : [{ framework: "", scores: r.scores }];
  for (const { framework, scores: s } of groups) {
    heading(framework ? `${t("rpt.scores")} · ${framework}` : t("rpt.scores"));
    if (!s.people) { para(t("rpt.none")); continue; }
    if (s.hidden) { para(`${t("rpt.people")}: ${s.people}. ${t("rpt.hidden")}`); continue; }
    text(`${t("rpt.average")}: ${s.average}% · ${t("rpt.people")}: ${s.people}`, 10, bold); y -= 20;
    text(t("rpt.domains"), 9, reg, GREY); y -= 16;
    for (const d of s.domains ?? []) bar(t("rpt.domain", { d: d.domain }), Number(d.percent ?? 0), 100, `${d.percent ?? 0}%`);
    y -= 6; need(30); text(t("rpt.levels"), 9, reg, GREY); y -= 16;
    for (const l of s.levels ?? []) bar(l.level === "-" ? t("rpt.noLevel") : l.level, l.n, s.people, String(l.n));
  }
  if (r.batches.length) {
    heading(t("rpt.batches"));
    table([t("rpt.batch"), t("rpt.framework"), t("rpt.examDate"), t("rpt.registered"), t("rpt.paid"), t("rpt.attended")], [135, 50, 80, 70, 85, 75], r.batches.map((b) => [b.code, b.framework, b.exam_date ? vn(b.exam_date) : null, b.registered, b.paid, b.attended]));
  }
  if (r.classes.length) {
    heading(t("rpt.classes"));
    table([t("rpt.className"), t("rpt.framework"), t("rpt.members"), t("rpt.enrolled"), t("rpt.progress")], [195, 60, 80, 85, 75], r.classes.map((c) => [c.name, c.framework, c.members, c.enrolled, c.progress === null ? null : `${c.progress}%`]));
  }
  const today = vn(new Date(Date.now() + 7 * 3600_000).toISOString());
  const pages = pdf.getPages();
  pages.forEach((p, i) => {
    p.drawRectangle({ x: 0, y: H - 8, width: W, height: 8, color: brand });
    p.drawText(fit(g?.footer_text || r.org.name, R - X - 60, 8.5), { x: X, y: 42, size: 8.5, font: reg, color: GREY });
    p.drawText(fit(t("rpt.pdfMade", { d: today }), R - X - 60, 8.5), { x: X, y: 30, size: 8.5, font: reg, color: GREY });
    p.drawText(`${i + 1}/${pages.length}`, { x: R - 24, y: 30, size: 8.5, font: reg, color: GREY });
  });
  pdf.setTitle(`${t("rpt.pdfTitle")} · ${r.org.name}`);
  return pdf.save();
}

export async function schoolPdfResponse(req: NextRequest, org: string | null) {
  const q = req.nextUrl.searchParams;
  const p = period({ from: q.get("from") ?? undefined, to: q.get("to") ?? undefined, trial: q.get("trial") ?? undefined });
  if (org !== null && !UUID.test(org)) return new Response(null, { status: 400 });
  const { data, error } = await rpc<SchoolReport>("app_rpt_school", { p_from: p.from, p_to: p.to, ...(org ? { p_org: org, p_test: p.trial } : {}) });
  if (!data) return new Response(error, { status: 403 });
  return new Response(Buffer.from(await schoolPdf(data, p.from, p.to)), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="bao-cao-${data.org.code.replace(/[^\w-]/g, "")}-${p.to}.pdf"`, "Cache-Control": "private, no-store" },
  });
}
