import Link from "next/link";
import { PageBanner } from "@/components/page-banner";
import { getT } from "@/i18n/server";
import { loadSchedule } from "@/lib/booking/server";
import { centerText, formatExamDate, shiftLabel } from "@/lib/booking/types";

export async function generateMetadata() { return { title: `${(await getT()).t("pub.schedule")} · AIVAC` }; }

export default async function Page({ searchParams }: { searchParams: Promise<{ diem?: string }> }) {
  const at = (await searchParams).diem ?? "";
  const [{ t, locale }, { slots, centers }] = await Promise.all([getT(), loadSchedule()]);
  const rows = slots.filter((s) => !at || s.center_code === at).sort((a, b) => `${a.exam_date}${a.start_time}`.localeCompare(`${b.exam_date}${b.start_time}`)).slice(0, 200);
  const open = centers.filter((c) => slots.some((s) => s.center_id === c.id));
  return (
    <>
      <PageBanner label={t("pub.nav")} title={t("pub.schedule")} lead={t("pub.scheduleLead")} />
      <div className="mx-auto max-w-4xl space-y-5">
        {open.length > 1 && <form method="get" className="card flex flex-wrap items-end gap-3 text-sm"><label>{t("pub.venue")}<select name="diem" defaultValue={at} className="input mt-1 block"><option value="">{t("pub.all")}</option>{open.map((c) => <option key={c.id} value={c.code}>{centerText(c.code, c.name, c.address, locale).name}</option>)}</select></label><button className="btn">{t("pub.filter")}</button></form>}
        {!rows.length ? <p className="card text-slate-600">{t("pub.noSlots")}</p> : (
          <div className="card overflow-x-auto"><table className="tbl"><thead><tr><th>{t("pub.date")}</th><th>{t("pub.session")}</th><th>{t("pub.venue")}</th><th>{t("pub.seats")}</th></tr></thead>
            <tbody>{rows.map((s) => { const c = centerText(s.center_code, s.center_name, s.center_address, locale); return <tr key={s.id}><td className="whitespace-nowrap">{formatExamDate(s.exam_date, locale)}</td><td className="whitespace-nowrap">{shiftLabel(s.start_time, locale)} {s.start_time.slice(0, 5)}–{s.end_time.slice(0, 5)}</td><td><b className="font-medium">{c.name}</b><br /><span className="text-xs text-slate-500">{c.address}</span></td><td className="tabular-nums">{s.remaining}</td></tr>; })}</tbody></table></div>)}
        <Link href="/dang-ky-thi" className="btn">{t("pub.register")}</Link>
      </div>
    </>
  );
}
