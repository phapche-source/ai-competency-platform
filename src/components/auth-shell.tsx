import type { MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";

/** Frame for the sign-up, sign-in and password pages: the form beside the four steps to a certificate. */
export async function AuthShell({ children }: { children: React.ReactNode }) {
  const { t } = await getT();
  const steps = [1, 2, 3, 4].map((i) => t(`site.path${i}T` as MessageKey));
  return (
    <div className="mx-auto grid max-w-5xl overflow-hidden rounded-3xl bg-white shadow-xl shadow-blue-950/10 lg:grid-cols-[5fr_6fr]">
      <aside className="relative hidden overflow-hidden bg-[var(--navy)] p-10 text-white lg:flex lg:flex-col lg:justify-between">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/site/students.webp" alt="" className="absolute inset-0 h-full w-full object-cover opacity-25" />
        <div className="absolute inset-0 bg-gradient-to-b from-[#001a4d]/60 to-[#001a4d]" />
        <div className="relative">
          <p className="text-3xl font-black leading-tight">{t("site.heroTitle1")} {t("site.heroTitle2")}</p>
          <p className="mt-3 text-sm leading-relaxed text-white/80">{t("site.footTagline")}</p>
        </div>
        <div className="relative mt-12">
          <p className="font-semibold">{t("site.pathTitle")}</p>
          <ol className="mt-4 space-y-3 text-sm">
            {steps.map((s, i) => (
              <li key={s} className="flex items-center gap-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/15 font-semibold">{i + 1}</span>
                <span className="text-white/90">{s}</span>
              </li>
            ))}
          </ol>
        </div>
      </aside>
      <div className="flex flex-col justify-center px-5 py-8 sm:px-10 sm:py-12">{children}</div>
    </div>
  );
}
