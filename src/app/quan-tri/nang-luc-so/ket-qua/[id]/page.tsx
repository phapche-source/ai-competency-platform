import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { dateLocale, type MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { signedImage } from "@/lib/candidate/profile";
import { examCall } from "@/lib/exam/theory";
import { nlsError } from "@/lib/nls/api";
import { UUID } from "@/lib/rpc-error";

type Review = {
  code: string; name: string | null; reference: string | null; events: { type: string; severity: string; at: string }[];
  photos: { path: string; kind: string; flagged: boolean; score: number | null; faces: number | null; at: string }[];
};

export default async function Supervision({ params }: { params: Promise<{ id: string }> }) {
  await requireRole(["EXAM_OPS", "EXAM_BOARD", "PRODUCT_OWNER"]);
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const { t, locale } = await getT();
  let r: Review;
  try { r = await examCall("ap_proctor_review", { p_session: id }); } catch (e) { return <p className="card text-red-700">{await nlsError(e)}</p>; }
  const time = (d: string) => new Date(d).toLocaleTimeString(dateLocale(locale), { timeZone: "Asia/Ho_Chi_Minh" });
  const [reference, ...urls] = await Promise.all([signedImage(r.reference), ...r.photos.map((p) => signedImage(p.path))]);
  const name = (type: string) => { const k = `proctor.events.${type}` as MessageKey; const v = t(k); return v === k ? type : v; };
  return (
    <div className="space-y-5 text-sm">
      <Link className="text-[var(--brand)] underline" href="/quan-tri/nang-luc-so/ket-qua">{t("nlm.back")}</Link>
      <h2 className="text-lg font-semibold">{r.name} · <span className="font-mono text-sm">{r.code}</span></h2>
      <section className="grid gap-3 sm:grid-cols-3 lg:grid-cols-4">
        <Photo src={reference} label={t("nlm.regPhoto")} />
        {r.photos.map((p, i) => <Photo key={p.path} src={urls[i]} flagged={p.flagged} label={`${time(p.at)} · ${p.score == null ? t("nlm.notCompared") : t("nlm.matched", { n: Math.round(p.score * 100) })}`} />)}
      </section>
      <section className="card"><ul className="space-y-1">{r.events.length ? r.events.map((e, i) => <li key={i} className={e.severity === "critical" ? "text-red-700" : e.severity === "warning" ? "text-amber-800" : "text-slate-500"}><span className="font-mono text-xs">{time(e.at)}</span> {name(e.type)}</li>) : t("nlm.noEvents")}</ul></section>
    </div>
  );
}

function Photo({ src, label, flagged }: { src: string | null; label: string; flagged?: boolean }) {
  return (
    <figure className={`overflow-hidden rounded-xl border bg-white ${flagged ? "border-red-400" : "border-slate-200"}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {src ? <img src={src} alt={label} className="aspect-[4/3] w-full object-cover" /> : <div className="aspect-[4/3] bg-slate-100" />}
      <figcaption className="px-2 py-1 text-xs">{label}</figcaption>
    </figure>
  );
}
