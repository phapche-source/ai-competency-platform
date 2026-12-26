import { DocPage } from "@/components/doc-page";
import { getT } from "@/i18n/server";

export async function generateMetadata() { return { title: `${(await getT()).t("pub.handbook")} · AIVAC` }; }
export default function Page() { return <DocPage kind="HANDBOOK" title="pub.handbook" />; }
