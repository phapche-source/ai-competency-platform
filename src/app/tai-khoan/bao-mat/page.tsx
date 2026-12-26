import { redirect } from "next/navigation";
import { dateLocale } from "@/i18n/config";
import { Messages } from "@/i18n/sections";
import { getT } from "@/i18n/server";
import { getSessionUser } from "@/lib/auth";
import { deviceName } from "@/lib/mfa";
import { createUserClient } from "@/lib/supabase/server";
import { Devices, TwoStep } from "./panels";

export async function generateMetadata() {
  return { title: `${(await getT()).t("acct.security")} · AIVAC` };
}

type Info = { mfa_on: boolean; recovery_left: number; mfa_required_from: string | null };
type Session = { id: string; created_at: string; last_at: string | null; user_agent: string | null; ip: string | null; current: boolean };

export default async function Page({ searchParams }: { searchParams: Promise<{ batbuoc?: string; khoiphuc?: string }> }) {
  const [sp, user, { t, locale }] = await Promise.all([searchParams, getSessionUser(), getT()]);
  if (!user) redirect("/dang-nhap?next=/tai-khoan/bao-mat");
  if (user.mfa === "challenge") redirect("/xac-thuc-2-lop?next=/tai-khoan/bao-mat");
  const supabase = await createUserClient();
  const [info, sessions, factors] = await Promise.all([supabase.rpc("app_session_info"), supabase.rpc("app_my_sessions"), supabase.auth.mfa.listFactors()]);
  const i = info.data as Info | null;
  const when = (s: string | null) => (s ? new Date(s).toLocaleString(dateLocale(locale), { timeZone: "Asia/Ho_Chi_Minh", dateStyle: "short", timeStyle: "short" }) : "");
  const upcoming = i?.mfa_required_from && new Date(i.mfa_required_from) > new Date() ? when(i.mfa_required_from) : null;
  return (
    <Messages sections={["mfa"]}>
      <div className="mx-auto max-w-3xl space-y-6">
        <h1 className="text-2xl font-bold">{t("acct.security")}</h1>
        {sp.khoiphuc && !i?.mfa_on && <p role="status" className="rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-900">{t("mfa.recovered")}</p>}
        {(sp.batbuoc || user.mfa === "setup") && !i?.mfa_on && <p role="status" className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900">{t("mfa.requiredNow")}</p>}
        {user.staff && upcoming && !i?.mfa_on && <p className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900">{t("mfa.requiredSoon", { date: upcoming })}</p>}
        <TwoStep on={Boolean(i?.mfa_on)} left={i?.recovery_left ?? 0}
          factors={(factors.data?.totp ?? []).map((f) => ({ id: f.id, added: when(f.created_at) }))} />
        <Devices list={((sessions.data as Session[] | null) ?? []).map((s) => ({ id: s.id, name: deviceName(s.user_agent), ip: s.ip, since: when(s.created_at), last: when(s.last_at), current: s.current }))} />
      </div>
    </Messages>
  );
}
