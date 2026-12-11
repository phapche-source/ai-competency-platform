import Link from "next/link";
import { loadFramework } from "@/lib/framework";
import { StartForm } from "./start-form";

export const metadata = { title: "Thi lý thuyết · V-THRIVE" };

export default async function TheoryHome() {
  const fw = await loadFramework();
  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold">Thi lý thuyết V-THRIVE</h1>
        <p className="mt-2 max-w-3xl text-slate-600">
          Bài thi gồm 130 câu trắc nghiệm theo khung đối tượng, phủ 8 miền và 24 năng lực, từ cấp L1 đến L5.
          Bài làm được lưu tự động sau mỗi lựa chọn; nếu mất kết nối bạn có thể quay lại và làm tiếp trong thời gian còn lại.
          Điểm M quyết định cấp thực hành cao nhất bạn được dự thi.
        </p>
        <p className="mt-2 text-sm"><Link className="text-[var(--brand)] underline" href="/ket-qua">Xem kết quả các bài đã làm</Link></p>
      </div>
      <StartForm populations={fw.populations.map((p) => ({ code: p.code, vi: p.name.vi, en: p.name.en }))} />
    </div>
  );
}
