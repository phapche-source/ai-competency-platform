import { createUserClient } from "@/lib/supabase/server";
import { AssembleButton, FormStep } from "./form-buttons";

export const metadata = { title: "Đề thi · V-THRIVE" };

const FORM_STATUS: Record<string, string> = {
  draft: "Nháp", generated: "Đã lắp", under_review: "Chờ duyệt", approved: "Đã duyệt", sealed: "Đã niêm phong", published: "Đang dùng", retired: "Ngừng dùng", rejected: "Không duyệt",
};

export default async function Forms() {
  const supabase = await createUserClient();
  const [{ data: bps, error: bpErr }, { data: forms, error: fErr }, { data: activeItems }] = await Promise.all([
    supabase.from("blueprints").select("id,blueprint_code,population_framework_code,total_items,duration_minutes,status").like("blueprint_code", "VT-THEORY-%").neq("status", "RETIRED").order("blueprint_code"),
    supabase.from("exam_forms").select("id,blueprint_id,form_code,status,item_count,generated_at,sealed_at,sealed_hash").order("generated_at", { ascending: false }),
    supabase.from("items").select("population_framework_code").eq("status", "ACTIVE").eq("item_kind", "THEORY_MCQ"),
  ]);
  const ready = new Map<string, number>();
  for (const i of activeItems ?? []) ready.set(i.population_framework_code, (ready.get(i.population_framework_code) ?? 0) + 1);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold">Đề thi lý thuyết</h1>
        <p className="mt-1 text-sm text-slate-600">
          Quy trình: lắp đề tự động từ câu đã được duyệt (ACTIVE) theo đúng ma trận → gửi duyệt → 2 người khác nhau ký duyệt (người lắp đề không tự duyệt) → niêm phong bằng mã băm.
          Chỉ đề đã niêm phong mới được dùng cho thí sinh.
        </p>
      </div>
      {bpErr && <p className="card text-red-700">Không đọc được ma trận đề: {bpErr.message}</p>}
      {fErr && <p className="card text-sm text-amber-700">Danh sách đề chỉ hiển thị với vai trò EXAM_OPS, PSYCHOMETRIC_LEAD hoặc TECH_LEAD.</p>}
      {(bps ?? []).map((b) => {
        const mine = (forms ?? []).filter((f) => f.blueprint_id === b.id);
        const have = ready.get(b.population_framework_code) ?? 0;
        return (
          <section key={b.id} className="card space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="font-semibold">{b.blueprint_code}</h2>
              <span className="badge">{b.population_framework_code}</span>
              <span className="text-sm text-slate-500">{b.total_items} câu · {b.duration_minutes ?? "—"} phút · ma trận {b.status}</span>
              <span className={`ml-auto text-sm ${have >= b.total_items ? "text-emerald-700" : "text-amber-700"}`}>Câu đã duyệt sẵn sàng: {have}/{b.total_items}</span>
            </div>
            <AssembleButton blueprintId={b.id} blueprintCode={b.blueprint_code} />
            {mine.length > 0 && (
              <table className="tbl">
                <thead><tr><th>Mã đề</th><th>Số câu</th><th>Trạng thái</th><th>Thao tác</th></tr></thead>
                <tbody>
                  {mine.map((f) => (
                    <tr key={f.id}>
                      <td className="font-mono text-xs">{f.form_code}</td>
                      <td>{f.item_count}/{b.total_items}</td>
                      <td>{FORM_STATUS[f.status] ?? f.status}{f.sealed_hash && <span className="ml-1 font-mono text-[10px] text-slate-400" title={f.sealed_hash}>#{f.sealed_hash.slice(0, 8)}</span>}</td>
                      <td className="space-x-2">
                        {["draft", "generated"].includes(f.status) && <FormStep formId={f.id} step="submit" label="Gửi duyệt" />}
                        {["under_review", "approved"].includes(f.status) && <><FormStep formId={f.id} step="approve" label="Ký duyệt" /><FormStep formId={f.id} step="reject" label="Không duyệt" ghost /></>}
                        {f.status === "approved" && <FormStep formId={f.id} step="seal" label="Niêm phong" />}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        );
      })}
    </div>
  );
}
