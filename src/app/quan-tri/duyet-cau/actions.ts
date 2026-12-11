"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole, STAFF_ROLES } from "@/lib/auth";
import { createUserClient } from "@/lib/supabase/server";

const Review = z.object({
  code: z.string().min(3).max(80),
  version: z.number().int(),
  revision: z.number().int(),
  reviewType: z.string().nullable(),
  decision: z.enum(["PASS", "PASS_WITH_NOTES", "REQUIRE_CHANGES"]),
  checks: z.record(z.string(), z.boolean()),
  note: z.string().max(4000),
  target: z.string().nullable(),
});

const ERR: [RegExp, string][] = [
  [/sod_violation/, "Người soạn không được tự duyệt câu của mình."],
  [/insufficient_privilege: requires role (\w+)/, "Bạn cần vai trò $1 để chuyển bước này."],
  [/insufficient_privilege/, "Bạn không có quyền thực hiện bước này."],
  [/stale_review/, "Câu hỏi vừa được sửa. Hãy tải lại trang và duyệt bản mới."],
  [/missing_required_review: (\w+)/, "Còn thiếu bước duyệt $1."],
  [/translation_release_gate/, "Câu gốc tiếng Anh cần qua bước tương đương đo lường Anh–Việt."],
  [/pilot_release_gate/, "Câu bảo mật cao phải thi thử nghiệm trước."],
  [/transition_not_allowed: (\S+) -> (\S+)/, "Không được chuyển từ $1 sang $2."],
  [/note_required/, "Cần ghi rõ lý do yêu cầu sửa."],
  [/incomplete_checks|checks_not_all_true/, "Đạt yêu cầu khi cả 7 tiêu chí tương đương đều được đánh dấu."],
];
function vi(msg: string) {
  for (const [re, t] of ERR) { const m = msg.match(re); if (m) return t.replace("$1", m[1] ?? "").replace("$2", m[2] ?? ""); }
  return msg;
}

export async function reviewAction(input: z.infer<typeof Review>) {
  await requireRole(STAFF_ROLES);
  const p = Review.safeParse(input);
  if (!p.success) return { error: "Dữ liệu không hợp lệ." };
  const r = p.data;
  if (r.decision === "REQUIRE_CHANGES" && !r.note.trim()) return { error: "Cần ghi rõ lý do yêu cầu sửa." };
  const supabase = await createUserClient();

  if (r.reviewType) {
    const { data, error } = await supabase.rpc("vthrive_item_review_submit", {
      p_item_code: r.code, p_review_type: r.reviewType, p_decision: r.decision,
      p_reviewed_version: r.version, p_reviewed_revision: r.revision,
      p_target_state: null, p_checks: r.checks, p_note: r.note || null,
    });
    if (error) return { error: vi(error.message) };
    const res = data as { ok?: boolean; equivalence?: { ok?: boolean; error?: string }; validation?: { error?: string } };
    if (res?.ok === false) return { error: vi(res.equivalence?.error ?? res.validation?.error ?? "Không ghi được kết quả duyệt.") };
  }
  if (r.target) {
    const { error } = await supabase.rpc("vthrive_item_lifecycle_transition", {
      p_item_code: r.code, p_to_state: r.target, p_reason: r.note || null,
    });
    if (error) return { error: (r.reviewType ? "Đã ghi kết quả duyệt nhưng chưa chuyển bước: " : "") + vi(error.message) };
  }
  revalidatePath("/quan-tri/duyet-cau");
  return { ok: true };
}

export async function sendToReviewAction(codes: string[]) {
  await requireRole(STAFF_ROLES);
  const list = z.array(z.string().min(3).max(80)).max(200).safeParse(codes);
  if (!list.success) return { error: "Danh sách không hợp lệ." };
  const supabase = await createUserClient();
  const failed: string[] = [];
  for (const code of list.data) {
    const { error } = await supabase.rpc("vthrive_item_lifecycle_transition", { p_item_code: code, p_to_state: "SME_REVIEW", p_reason: "Gửi thẩm định" });
    if (error) failed.push(`${code}: ${vi(error.message)}`);
  }
  revalidatePath("/quan-tri/duyet-cau");
  return { sent: list.data.length - failed.length, failed };
}
