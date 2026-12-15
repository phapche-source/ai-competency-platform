import { redirect } from "next/navigation";
import { getT } from "@/i18n/server";

export async function generateMetadata() {
  return { title: `${(await getT()).t("cred.verifyTitle")}` };
}

async function go(form: FormData) {
  "use server";
  const code = String(form.get("code") ?? "").trim().replace(/[^A-Za-z0-9-]/g, "").slice(0, 80);
  if (code) redirect(`/xac-minh/${encodeURIComponent(code)}`);
}

export default async function VerifyHome() {
  const { t } = await getT();
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <h1 className="text-2xl font-bold">{t("cred.verifyTitle")}</h1>
      <p className="text-slate-600">{t("cred.verifyLead")}</p>
      <form action={go} className="card flex gap-2">
        <input name="code" required className="input" placeholder={t("cred.code")} autoComplete="off" />
        <button className="btn">{t("cred.check")}</button>
      </form>
    </div>
  );
}
