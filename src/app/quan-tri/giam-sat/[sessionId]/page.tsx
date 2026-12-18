import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/config";
import { signedImage } from "@/lib/candidate/profile";
import { createUserClient } from "@/lib/supabase/server";

const REVIEWERS = ["EXAM_OPS", "EXAM_BOARD", "PRODUCT_OWNER"];

type Detail = {
  events: { id: string; at: string; type: string; severity: string; source: string | null; detail: Record<string, unknown> | null }[];
  snapshots: { id: string; at: string; kind: string; storage_path: string; face_count: number | null; match_score: number | null; flagged: boolean }[];
  reference_photo_ref: string | null;
};

const SEV: Record<string, string> = { critical: "bg-red-100 text-red-800", warning: "bg-amber-100 text-amber-800", info: "bg-slate-100 text-slate-600" };

export default async function ProctorSession({ params }: { params: Promise<{ sessionId: string }> }) {
  await requireRole(REVIEWERS);
  const { sessionId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(sessionId)) notFound();
  const { t, locale } = await getT();
  const supabase = await createUserClient();
  const { data, error } = await supabase.rpc("app_proctor_session_events", { p_session_id: sessionId });
  if (error) return <p className="card text-red-700">{error.message}</p>;
  const d = data as Detail;
  const time = (s: string) => new Date(s).toLocaleTimeString(locale === "en" ? "en-GB" : "vi-VN");
  const [ref, ...snaps] = await Promise.all([
    signedImage(d.reference_photo_ref),
    ...d.snapshots.map((s) => signedImage(s.storage_path.startsWith("proctoring/") ? s.storage_path : `proctoring/${s.storage_path}`)),
  ]);
  const checkinIdx = d.snapshots.findIndex((s) => s.kind === "checkin");
  const evName = (type: string) => {
    const k = `proctor.events.${type}` as MessageKey;
    const v = t(k);
    return v === k ? type : v;
  };

  return (
    <div className="space-y-6">
      <Link href="/quan-tri/giam-sat" className="text-sm text-[var(--brand)] underline">{t("admin.pdBack")}</Link>
      <div className="grid gap-4 sm:grid-cols-2">
        <Photo label={t("admin.pdReference")} src={ref} none={t("admin.pdNoPhoto")} />
        <Photo label={t("admin.pdCheckin")} src={checkinIdx >= 0 ? snaps[checkinIdx] : null} none={t("admin.pdNoPhoto")}
          note={checkinIdx >= 0 && d.snapshots[checkinIdx].match_score != null ? `match ${Math.round(Number(d.snapshots[checkinIdx].match_score) * 100)}%` : undefined} />
      </div>

      <section className="card">
        <h2 className="mb-3 font-semibold">{t("admin.pdTimeline")}</h2>
        <ol className="space-y-1 text-sm">
          {d.events.map((e) => (
            <li key={e.id} className="flex flex-wrap items-center gap-2">
              <span className="w-20 font-mono text-xs text-slate-500">{time(e.at)}</span>
              <span className={`rounded px-2 py-0.5 text-xs ${SEV[e.severity] ?? SEV.info}`}>{e.severity}</span>
              <span>{evName(e.type)}</span>
              {e.detail && Object.keys(e.detail).length > 0 && (
                <span className="text-xs text-slate-400">{JSON.stringify(Object.fromEntries(Object.entries(e.detail).filter(([k]) => k !== "snapshot_path" && k !== "severity")))}</span>
              )}
            </li>
          ))}
        </ol>
      </section>

      <section className="card">
        <h2 className="mb-3 font-semibold">{t("admin.pdSnapshots")}</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
          {d.snapshots.map((s, i) => (
            <figure key={s.id} className={`overflow-hidden rounded-lg border ${s.flagged ? "border-red-500" : "border-slate-200"}`}>
              {snaps[i] ? <img src={snaps[i]!} alt="" className="aspect-[4/3] w-full object-cover" /> : <div className="aspect-[4/3] bg-slate-100" />}
              <figcaption className="px-2 py-1 text-[11px] text-slate-500">
                {time(s.at)} · {s.kind}{s.face_count != null ? ` · ${t("admin.pdFaces", { n: s.face_count })}` : ""}
              </figcaption>
            </figure>
          ))}
        </div>
      </section>
    </div>
  );
}

function Photo({ label, src, none, note }: { label: string; src: string | null; none: string; note?: string }) {
  return (
    <div className="card space-y-2">
      <p className="text-sm font-semibold">{label}{note ? <span className="ml-2 text-xs text-slate-500">{note}</span> : null}</p>
      {src ? <img src={src} alt="" className="aspect-[4/3] w-full rounded-lg object-cover" /> : <div className="flex aspect-[4/3] items-center justify-center rounded-lg bg-slate-100 text-sm text-slate-400">{none}</div>}
    </div>
  );
}
