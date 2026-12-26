import Link from "next/link";
import { getT } from "@/i18n/server";
import { myCandidateProfile, signedImage } from "@/lib/candidate/profile";
import { ProfileForm } from "./profile-form";

export async function generateMetadata() {
  return { title: `${(await getT()).t("profile.title")} · V-THRIVE` };
}

export default async function ProfilePage() {
  const { t } = await getT();
  const p = await myCandidateProfile();
  const profile = p === "not_ready" ? null : p;
  const portraitUrl = await signedImage(profile?.reference_photo_ref ?? null).catch(() => null);
  const consent = (type: string) => Boolean(profile?.consents?.find((c) => c.type === type)?.granted);
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">{t("profile.title")}</h1>
        <p className="mt-1 text-slate-600">{t("profile.lead")}</p>
        <p className="mt-2 text-sm"><Link href="/ho-so/ho-tro" className="text-[var(--brand)] underline">{t("aid.nav")}</Link></p>
      </div>
      {p === "not_ready" && <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">{t("profile.errors.NOT_READY")}</p>}
      {profile && (
        <div className="card flex flex-wrap gap-6 text-sm">
          <span className="font-semibold">{t("profile.status")}</span>
          <span>{t("profile.hasPortrait")}: <b className={profile.has_portrait ? "text-emerald-700" : "text-amber-700"}>{profile.has_portrait ? t("profile.done") : t("profile.missing")}</b></span>
          <span>{t("profile.hasCccd")}: <b className={profile.has_cccd ? "text-emerald-700" : "text-amber-700"}>{profile.has_cccd ? t("profile.done") : t("profile.missing")}</b>{profile.national_id_last4 ? ` (…${profile.national_id_last4})` : ""}</span>
        </div>
      )}
      <ProfileForm
        initial={{ fullName: profile?.full_name ?? "", dob: profile?.dob ?? "", portraitUrl,
          consents: { bio: consent("BIOMETRIC_PROCESSING"), id: consent("ID_DOCUMENT"), rec: consent("PROCTORING_RECORDING") } }}
      />
    </div>
  );
}
