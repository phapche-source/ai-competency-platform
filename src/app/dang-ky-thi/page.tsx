import Link from "next/link";
import { getSessionUser } from "@/lib/auth";
import { getT } from "@/i18n/server";
import { pickLang } from "@/i18n/config";
import { loadFramework } from "@/lib/framework";
import { myCandidateProfile } from "@/lib/candidate/profile";
import { loadSchedule, myBookings, myExamFees } from "@/lib/booking/server";
import { centerText, EXAM_FEE_VND, formatExamDate, formatVnd, REFUND_POLICY_URL, RETAKE_FEE_VND } from "@/lib/booking/types";
import { BookingWizard } from "./wizard";

export async function generateMetadata() {
  return { title: `${(await getT()).t("book.title")} · V-THRIVE` };
}

export default async function Page({ searchParams }: { searchParams: Promise<{ slot?: string; f?: string; welcome?: string; pw?: string }> }) {
  const sp = await searchParams;
  const [{ t, locale }, user, schedule, fw] = await Promise.all([getT(), getSessionUser(), loadSchedule(), loadFramework()]);
  const [profile, bookings, fees] = user ? await Promise.all([myCandidateProfile(), myBookings(), myExamFees()]) : [null, [] as const, {}];
  const p = profile && profile !== "not_ready" ? profile : null;
  const list = bookings === "not_ready" ? [] : bookings;
  const active = list.filter((b) => b.hold_status === "HELD" || b.hold_status === "CONFIRMED");

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">{t("book.title")}</h1>
        <p className="mt-1 text-slate-600">{t("book.lead", { fee: formatVnd(EXAM_FEE_VND) })}</p>
        <p className="mt-1 text-sm text-slate-600">{t("book.feeCovers", { fee: formatVnd(EXAM_FEE_VND) })} {t("book.retakeNote", { fee: formatVnd(RETAKE_FEE_VND) })} {t("book.venueOnly")}{" "}
          {t("book.refundPre")} <a className="text-[var(--brand)] underline" href={REFUND_POLICY_URL} target="_blank">{t("book.refundLink")}</a>.</p>
      </div>

      {(sp.welcome || sp.pw) && (
        <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{t(sp.pw ? "acct.pwChanged" : "acct.welcome")}</p>
      )}

      {active.length === 0 && (
        <section className="card space-y-2 text-sm">
          <h2 className="font-semibold">{t("book.prepTitle")}</h2>
          <ul className="list-disc space-y-1 pl-5 text-slate-700">
            <li>{t("book.prep1")}</li>
            <li>{t("book.prep2")}</li>
            <li>{t("book.prep3")}</li>
            <li>{t("book.prep4", { fee: formatVnd(EXAM_FEE_VND) })}</li>
          </ul>
          {!user && (
            <p className="rounded-lg bg-blue-50 px-3 py-2 text-blue-900">
              {t("book.prepNoAccount")}{" "}
              <Link className="underline" href="/dang-nhap?next=/dang-ky-thi">{t("book.haveAccount")}</Link>
            </p>
          )}
        </section>
      )}

      {active.length > 0 && (
        <section className="card space-y-2">
          <h2 className="font-semibold">{t("book.mine")}</h2>
          <ul className="divide-y divide-slate-100 text-sm">
            {active.map((b) => (
              <li key={b.id} className="flex flex-wrap items-center gap-3 py-2">
                <span className="font-mono font-semibold">{b.candidate_code}</span>
                <span>{formatExamDate(b.exam_date, locale)} · {b.start_time}</span>
                <span className="text-slate-500">{centerText(b.center_code, b.center_name, b.center_address, locale).name}</span>
                <span className={`badge ${b.hold_status === "CONFIRMED" ? "!bg-emerald-100 !text-emerald-800" : "!bg-amber-100 !text-amber-800"}`}>
                  {b.hold_status === "CONFIRMED" ? t("book.stConfirmed") : t("book.stWaitPay")}
                </span>
                <Link className="ml-auto text-[var(--brand)] underline" href={`/dang-ky-thi/${encodeURIComponent(b.booking_code)}`}>{t("book.open")}</Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {bookings === "not_ready" && <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">{t("book.errors.NOT_READY")}</p>}

      <BookingWizard
        signedIn={Boolean(user)}
        email={user?.email ?? ""}
        initialSlot={sp.slot ?? null}
        initialFramework={sp.f ?? null}
        frameworks={fw.populations.map((x) => ({ code: x.code, name: pickLang(x.name, locale) }))}
        centers={schedule.centers}
        slots={schedule.slots}
        fees={fees}
        profile={{ fullName: p?.full_name ?? "", dob: p?.dob ?? "" }}
      />
    </div>
  );
}
