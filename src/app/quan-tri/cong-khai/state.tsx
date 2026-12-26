import { Badge } from "@/components/fields";
import { getT } from "@/i18n/server";
import type { DocRow } from "@/lib/site/docs";

export async function DocState({ d }: { d: Pick<DocRow, "state" | "dirty"> }) {
  const { t } = await getT();
  if (d.state === "RETIRED") return <Badge>{t("pub.sRETIRED")}</Badge>;
  if (d.state === "DRAFT") return <Badge tone="warn">{t("pub.sDRAFT")}</Badge>;
  return <><Badge tone="good">{t("pub.sLIVE")}</Badge>{d.dirty && <Badge tone="warn">{t("pub.sDIRTY")}</Badge>}</>;
}
