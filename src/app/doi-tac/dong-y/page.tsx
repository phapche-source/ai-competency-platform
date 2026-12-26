import { redirect } from "next/navigation";
import { GuardianRoster, type Pupil } from "@/components/guardian/roster";
import { Messages } from "@/i18n/sections";
import { getT } from "@/i18n/server";
import { getSessionUser, requireSecondStep } from "@/lib/auth";
import { createUserClient } from "@/lib/supabase/server";

export async function generateMetadata() {
  return { title: `${(await getT()).t("gc.title")} · AIVAC` };
}

/** Parent consent forms, entered by the pupil's own school. */
export default async function Page() {
  const user = await getSessionUser();
  if (!user) redirect("/dang-nhap?next=/doi-tac/dong-y");
  await requireSecondStep(user);
  const [{ t }, supabase] = await Promise.all([getT(), createUserClient()]);
  const { data } = await supabase.rpc("app_guardian_roster", { p_org: null });
  const d = data as { org: { id: string; name: string } | null; rows: Pupil[] } | null;
  return (
    <Messages sections={["gc", "desk"]}>
      <div className="space-y-5">
        <div><h1 className="text-2xl font-bold">{t("gc.title")}{d?.org && `: ${d.org.name}`}</h1><p className="mt-1 max-w-3xl text-sm text-slate-600">{t("gc.lead")}</p></div>
        {!d?.org ? <p className="card text-sm">{t("gc.notOrg")}</p> : !d.rows.length ? <p className="card text-sm">{t("gc.noPupils")}</p> : <GuardianRoster org={d.org.id} rows={d.rows} />}
      </div>
    </Messages>
  );
}
