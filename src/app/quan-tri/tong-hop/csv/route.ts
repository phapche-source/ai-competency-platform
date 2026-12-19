import { requireRole } from "@/lib/auth";
import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/config";
import { filterSummary, loadSummary, summaryState } from "@/lib/exam/results";
import { cleanQuery, SUMMARY_ROLES } from "../shared";

const cell = (v: unknown) => {
  const s = v == null ? "" : String(v);
  // Quote everything; neutralise spreadsheet formulas in free text.
  return `"${(/^[=+\-@]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
};
const num = (n: unknown) => (n == null ? "" : Math.round(Number(n) * 100) / 100);

export async function GET(req: Request) {
  await requireRole(SUMMARY_ROLES);
  const sp = Object.fromEntries(new URL(req.url).searchParams);
  const q = cleanQuery(sp);
  const { t } = await getT();
  const { rows } = await loadSummary(q.pop);
  const list = filterSummary(rows, { state: q.state, level: q.level, search: q.q });
  const head = ["Họ tên/Name", "Email", "Mã thí sinh/Candidate code", "Khung/Framework", "M (/130)", "Band", "Được thi đến/Eligible", "LT thi thử/Theory test",
    "Mã bài TH/Practical code", "Cấp TH/Level", "Ngày nộp/Submitted", "TH thi thử/Practical test", "Phần 1 điểm/Part 1 pts", "Phần 1 tối đa/Part 1 max",
    "Nhiệm vụ/Tasks", "Tổng điểm/Points", "Tổng tối đa/Max", "%", "Ngưỡng/Threshold %", "Trạng thái chấm/Rating state", "Kết quả/Result", "Cấp đề xuất/Proposed",
    "Chữ ký HĐ/Signatures", "Đã kết luận/Decided", "Chứng chỉ/Credential"];
  const lines = list.map((r) => {
    const p = r.practical; const f = p?.final;
    return [r.candidate_name, r.email, r.candidate_code, r.population, num(r.theory?.scaled_score), r.theory?.band_code, r.theory?.max_practical_level, r.theory ? (r.theory.test_only ? "x" : "") : "",
      p?.session_code, p?.level, p?.submitted_at?.slice(0, 10), p ? (p.test_only ? "x" : "") : "", num(f?.part1?.points), num(f?.part1?.marks),
      f?.tasks?.map((x) => `${x.seq}:${x.state === "FINAL" ? `${num(x.points)}/${num(x.marks)}` : "…"}`).join(" "), num(f?.points), num(f?.total_marks), num(f?.percent), num(f?.pass_threshold_pct),
      f?.state, t(`sum.st_${summaryState(r)}` as MessageKey), f?.proposed_level, p ? p.signatures ?? 0 : "", p?.decided ? "x" : "", r.credential?.credential_code ?? r.credential?.status,
    ].map(cell).join(",");
  });
  const body = "\uFEFF" + [head.map(cell).join(","), ...lines].join("\r\n");
  const stamp = new Date().toISOString().slice(0, 10);
  return new Response(body, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="tong-hop-diem-${q.pop ?? "all"}-${stamp}.csv"`,
      "cache-control": "no-store",
    },
  });
}
