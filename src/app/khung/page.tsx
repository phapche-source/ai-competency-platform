import Link from "next/link";
import { loadFramework } from "@/lib/framework";

export default async function Page({ searchParams }: { searchParams: Promise<{ f?: string }> }) {
  const fw = await loadFramework();
  const { f } = await searchParams;
  const current = fw.populations.find((p) => p.code === f) ?? fw.populations[0];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold">Khung năng lực V-THRIVE 1.2</h1>
        <p className="mt-1 text-sm text-slate-600">
          {fw.populations.length} khung đối tượng · {fw.domains.length} miền · {fw.competencies.length} năng lực · {fw.levels.length} cấp độ
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {fw.populations.map((p) => (
          <Link key={p.code} href={`/khung?f=${p.code}`}
            className={p.code === current?.code ? "btn" : "btn-ghost"}>
            {p.code} · {p.name.vi}
          </Link>
        ))}
      </div>

      {current && (
        <div className="card">
          <h2 className="text-lg font-semibold">{current.code} — {current.name.vi}</h2>
          <p className="text-sm text-slate-500">{current.name.en}</p>
          {current.description && <p className="mt-2 text-sm">{current.description}</p>}
          <p className="mt-2 text-xs text-slate-500">Nội dung câu hỏi, bối cảnh thực hành và yêu cầu bằng chứng được thiết kế riêng cho từng khung; kết quả không tự động công nhận chéo giữa các khung.</p>
        </div>
      )}

      <section className="grid gap-4 md:grid-cols-2">
        {fw.domains.map((d) => (
          <div key={d.code} className="card">
            <div className="flex items-baseline gap-2">
              <span className="badge">{d.code}</span>
              <h3 className="font-semibold">{d.name.vi}</h3>
            </div>
            <p className="mt-1 text-xs text-slate-500">{d.name.en}</p>
            <p className="mt-2 text-sm text-slate-600">{d.focus.vi}</p>
            <ul className="mt-3 space-y-2">
              {fw.competencies.filter((c) => c.domain === d.code).map((c) => (
                <li key={c.code} className="text-sm">
                  <span className="font-medium">{c.code} {c.name.vi}</span>
                  <span className="text-slate-400"> · {c.name.en}</span>
                  {c.descriptor.vi && <p className="text-xs text-slate-500">{c.descriptor.vi}</p>}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>

      <section className="card">
        <h2 className="mb-3 font-semibold">5 cấp độ thành thạo</h2>
        <table className="tbl">
          <thead><tr><th>Cấp</th><th>Tên</th><th>Mô tả</th></tr></thead>
          <tbody>
            {fw.levels.map((l) => (
              <tr key={l.code}>
                <td className="font-medium">{l.code}</td>
                <td>{l.name.vi}<div className="text-xs text-slate-400">{l.name.en}</div></td>
                <td>{l.descriptor.vi}<div className="text-xs text-slate-400">{l.descriptor.en}</div></td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
