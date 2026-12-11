import { requireRole, BANK_EDITORS } from "@/lib/auth";
import { loadFramework } from "@/lib/framework";
import { AiAuthoringForm } from "./ai-form";

export default async function Page() {
  await requireRole(BANK_EDITORS);
  const fw = await loadFramework();
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">AI hỗ trợ ra đề</h1>
      <p className="text-sm text-slate-600">
        Chọn một ô của blueprint (khung × năng lực × cấp × độ khó). AI soạn câu nháp song ngữ Anh–Việt theo khung V-THRIVE 1.2,
        tránh trùng với câu đã có trong ô đó và tự đánh giá từng câu. Tác giả chọn câu đạt để lưu; câu lưu ở trạng thái DRAFT,
        bắt buộc qua phản biện chuyên môn, ngôn ngữ và đo lường trước khi được dùng để thi. Mọi lần dùng AI đều được ghi nhật ký.
      </p>
      <AiAuthoringForm
        populations={fw.populations.map((p) => ({ code: p.code, name: p.name.vi }))}
        competencies={fw.competencies.map((c) => ({ code: c.code, name: c.name.vi }))}
        levels={fw.levels.map((l) => ({ order: l.order, code: l.code, name: l.name.vi }))}
      />
    </div>
  );
}
