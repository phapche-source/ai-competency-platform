import { requireRole, BANK_EDITORS } from "@/lib/auth";
import { ImportForm } from "./import-form";

export default async function Page() {
  await requireRole(BANK_EDITORS);
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Nhập câu hỏi từ Excel</h1>
      <p className="text-sm text-slate-600">
        Dùng đúng mẫu tệp của USAII/AIVAC (ví dụ &quot;F6 Theory Merged V1.1.xlsx&quot;, &quot;F6_L2_Practical_Assessment V1.1.xlsx&quot;).
        Hệ thống đọc các trang có dòng tiêu đề bắt đầu bằng &quot;Q ID&quot; hoặc &quot;Q No.&quot;.
      </p>
      <ImportForm />
    </div>
  );
}
