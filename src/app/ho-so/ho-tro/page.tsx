import Link from "next/link";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { dateLocale } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { examCall } from "@/lib/exam/theory";
import { myCandidateProfile } from "@/lib/candidate/profile";
import { SupportForm, WithdrawForm } from "./support-form";
import type { Support, SupportRequest } from "./shared";

export async function generateMetadata() {
  return { title: `${(await getT()).t("aid.title")} · V-THRIVE` };
}

export default async function SupportPage() {
  if (!(await getSessionUser())) redirect("/dang-nhap?next=/ho-so/ho-tro");
  const [{ t, locale }, profile, rows] = await Promise.all([getT(), myCandidateProfile(), examCall<SupportRequest[]>("app_accommodation_mine", {}).catch(() => [])]);
  const words = (s: Support) => [s.extra_percent && t("live.supExtra", { n: s.extra_percent }), s.large_text && t("live.supText"), s.read_aloud && t("live.supAloud"), s.captions && t("live.supCaptions"), s.venue_note].filter(Boolean).join(", ");
  const day = (d: string) => new Date(d).toLocaleDateString(dateLocale(locale), { timeZone: "Asia/Ho_Chi_Minh" });
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">{t("aid.title")}</h1>
        <p className="mt-1 text-slate-600">{t("aid.lead")}</p>
      </div>
      {rows.length > 0 && (
        <section className="card space-y-3 text-sm">
          <h2 className="font-semibold">{t("aid.mine")}</h2>
          <ul className="divide-y divide-slate-100">
            {rows.map((r) => (
              <li key={r.id} className="space-y-1 py-3">
                <p className="flex flex-wrap items-center gap-2"><span className={`badge ${r.status === "APPROVED" ? "!bg-emerald-100 !text-emerald-800" : r.status === "REJECTED" ? "!bg-red-100 !text-red-800" : ""}`}>{t(`aid.st.${r.status}`)}</span><span className="text-slate-500">{day(r.created_at)}</span></p>
                <p>{words(r.supports)}</p>
                {r.granted && r.status === "APPROVED" && <p className="text-emerald-800"><b>{t("aid.granted")}:</b> {words(r.granted)}{r.valid_until ? ` (${day(r.valid_until)})` : ""}</p>}
                {r.note && <p><b>{t("aid.note")}:</b> {r.note}</p>}
                {(r.status === "REQUESTED" || r.status === "APPROVED") && <WithdrawForm id={r.id} />}
              </li>
            ))}
          </ul>
        </section>
      )}
      {!profile || profile === "not_ready" || !profile.full_name
        ? <p className="card text-sm">{t("aid.needProfile")} <Link href="/ho-so" className="text-[var(--brand)] underline">{t("profile.title")}</Link></p>
        : !rows.some((r) => r.status === "REQUESTED") && <SupportForm key={rows.length} />}
    </div>
  );
}
