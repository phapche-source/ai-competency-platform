import Link from "next/link";
import { requireRole, STAFF_ROLES } from "@/lib/auth";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireRole(STAFF_ROLES);
  return (
    <div className="grid gap-6 md:grid-cols-[200px_1fr]">
      <aside className="space-y-1 text-sm">
        <p className="mb-2 text-xs font-semibold uppercase text-slate-400">Quản trị</p>
        <Link className="block rounded px-2 py-1 hover:bg-white" href="/quan-tri">Tổng quan</Link>
        <Link className="block rounded px-2 py-1 hover:bg-white" href="/quan-tri/ngan-hang">Ngân hàng câu hỏi</Link>
        <Link className="block rounded px-2 py-1 hover:bg-white" href="/quan-tri/ngan-hang/nhap">Nhập từ Excel</Link>
        <Link className="block rounded px-2 py-1 hover:bg-white" href="/quan-tri/ai-ra-de">AI hỗ trợ ra đề</Link>
        <Link className="block rounded px-2 py-1 hover:bg-white" href="/quan-tri/duyet-cau">Duyệt câu hỏi</Link>
        <Link className="block rounded px-2 py-1 hover:bg-white" href="/quan-tri/de-thi">Đề thi</Link>
        <Link className="block rounded px-2 py-1 hover:bg-white" href="/quan-tri/nguoi-dung">Người dùng và vai trò</Link>
      </aside>
      <div>{children}</div>
    </div>
  );
}
