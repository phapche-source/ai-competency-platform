import { Messages } from "@/i18n/sections";
import { getT } from "@/i18n/server";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { Tabs } from "@/app/quan-tri/tabs";
import { mySchool } from "./data";

export async function generateMetadata() {
  return { title: `${(await getT()).t("sc.title")}` };
}

export default async function Layout({ children }: { children: React.ReactNode }) {
  if (!(await getSessionUser())) redirect("/dang-nhap?next=/truong-hoc");
  const [s, { t }] = await Promise.all([mySchool(), getT()]);
  return (
    <Messages sections={["sc", "desk", "common", "wk", "bd"]}>
      <div className="space-y-5 text-sm">
        <div><h1 className="text-2xl font-bold">{t("sc.title")}</h1>{s && <p className="font-semibold text-[var(--navy)]">{s.org}</p>}</div>
        {s ? <><Tabs label={t("sc.title")} items={[{ href: "/truong-hoc", label: t("sc.nav.tasks") }, { href: "/truong-hoc/hoc-sinh", label: t("sc.nav.pupils") }, { href: "/truong-hoc/an-toan", label: t("sc.nav.safety") }]} />{children}</>
          : <p className="card">{t("sc.noSchool")}</p>}
      </div>
    </Messages>
  );
}
