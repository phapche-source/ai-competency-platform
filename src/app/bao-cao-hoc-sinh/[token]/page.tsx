import { PrintButton } from "@/components/print-button";
import { Messages } from "@/i18n/sections";
import { getT } from "@/i18n/server";
import { OpenReport } from "./open-report";

export const metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" as const };

/** Opened by a guardian without an account. */
export default async function GuardianReport({ params }: { params: Promise<{ token: string }> }) {
  const [{ token }, { t }] = await Promise.all([params, getT()]);
  return (
    <Messages sections={["sc", "pf"]}>
      <div className="mx-auto max-w-2xl space-y-4 text-sm">
        <h1 className="text-2xl font-bold">{t("sc.gTitle")}</h1>
        <OpenReport token={token} />
        <p className="text-slate-500">{t("sc.gFoot")}</p>
        <PrintButton label={t("pf.print")} />
      </div>
    </Messages>
  );
}
