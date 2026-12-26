import { Messages } from "@/i18n/sections";
import { getT } from "@/i18n/server";

export async function generateMetadata() {
  return { title: `${(await getT()).t("nacat.nav")} · NACAT` };
}
export default function Layout({ children }: { children: React.ReactNode }) {
  return <Messages sections={["nacat", "desk"]}>{children}</Messages>;
}
