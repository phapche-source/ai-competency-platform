import Link from "next/link";
import { signOut } from "@/app/dang-nhap/actions";
import { getT } from "@/i18n/server";

/** Shown on the sign-up and sign-in pages instead of the form when the visitor already has a session. */
export async function SignedInCard({ email, next }: { email: string; next?: string }) {
  const { t } = await getT();
  return (
    <div className="space-y-4">
      <h1 className="auth-title">{t("acct.signedInTitle")}</h1>
      <p className="text-slate-600">{t("acct.signedInAs")} <b className="block break-words text-[var(--navy)]">{email}</b></p>
      <Link href={next || "/dang-ky-thi"} className="btn auth-btn">{next ? t("book.continue") : t("book.nav")}</Link>
      <form action={signOut} className="space-y-4 border-t border-slate-100 pt-5">
        <p className="text-sm text-slate-500">{t("acct.switchNote")}</p>
        <button className="btn-ghost auth-btn">{t("nav.logout")}</button>
      </form>
    </div>
  );
}
