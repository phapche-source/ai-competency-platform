import Link from "next/link";
import { loadFramework } from "@/lib/framework";

export default async function Home() {
  const fw = await loadFramework();
  return (
    <div className="space-y-10">
      <section className="rounded-2xl bg-[var(--brand)] px-8 py-12 text-white">
        <p className="text-sm uppercase tracking-wider opacity-80">AIVAC Việt Nam × USAII</p>
        <h1 className="mt-2 text-3xl font-bold">Đánh giá và chứng nhận năng lực AI theo khung V-THRIVE 1.2</h1>
        <p className="mt-3 max-w-2xl opacity-90">
          6 nhóm đối tượng · 8 miền năng lực · 24 năng lực thành phần · 5 cấp độ. Thi lý thuyết để xác định cấp cao nhất được dự thi,
          sau đó thi thực hành để quyết định cấp chứng nhận.
        </p>
        <Link href="/khung" className="mt-6 inline-block rounded-lg bg-white px-4 py-2 text-sm font-semibold text-[var(--brand)]">Xem khung năng lực</Link>
      </section>

      <section>
        <h2 className="mb-4 text-xl font-semibold">Sáu nhóm đối tượng</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {fw.populations.map((p) => (
            <Link key={p.code} href={`/khung?f=${p.code}`} className="card hover:border-[var(--brand)]">
              <span className="badge">{p.code}</span>
              <h3 className="mt-2 font-semibold">{p.name.vi}</h3>
              <p className="text-sm text-slate-500">{p.name.en}</p>
            </Link>
          ))}
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-2">
        <div className="card">
          <h2 className="font-semibold">Giai đoạn 1 · Thi lý thuyết</h2>
          <p className="mt-2 text-sm text-slate-600">130 câu trắc nghiệm theo khung đối tượng, phủ 8 miền và 24 năng lực. Điểm M quyết định cấp thực hành cao nhất được dự thi.</p>
          <table className="tbl mt-3">
            <thead><tr><th>Điểm M</th><th>Được thi thực hành</th></tr></thead>
            <tbody>
              {fw.eligibility.map((b) => (
                <tr key={b.code}><td>{b.min} – {Math.floor(b.max)}</td><td>{b.maxPracticalLevel ? `Đến ${b.maxPracticalLevel}` : "Chưa đủ điều kiện"}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="card">
          <h2 className="font-semibold">Giai đoạn 2 · Thi thực hành</h2>
          <p className="mt-2 text-sm text-slate-600">Thí sinh chọn cấp trong giới hạn được phép. Kết quả thực hành quyết định cấp chứng nhận.</p>
          <table className="tbl mt-3">
            <thead><tr><th>Cấp</th><th>Chứng nhận</th><th>Đạt</th></tr></thead>
            <tbody>
              {fw.practical.map((s) => (
                <tr key={s.level}><td>{s.level}</td><td>{s.titleVi} <span className="text-slate-400">({s.titleEn})</span></td><td>{s.passPct != null ? `${s.passPct}%` : "—"}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
