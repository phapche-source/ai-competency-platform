import type { OrgFile } from "@/lib/nacat/types";
import { Area, Pick, Text } from "./ui";

const TYPES = ["SCHOOL", "COLLEGE", "UNIVERSITY", "ACADEMY", "PROVINCIAL", "SOE", "MINISTRY", "OTHER"];

/** Legal entity and scope, used when registering and when editing. */
export function OrgFields({ t, o }: { t: (k: string) => string; o?: OrgFile["org"] }) {
  return (
    <>
      <Text wide required label={t("nacat.legalName")} name="legal_name" value={o?.legal_name} />
      <Text required label={t("nacat.legalCode")} name="legal_code" value={o?.legal_code} />
      <Pick required label={t("nacat.orgType")} name="org_type" value={o?.org_type} empty="" options={TYPES.map((v) => [v, t(`nacat.types.${v}`)])} />
      <Text label={t("nacat.parentName")} name="parent_name" value={o?.parent_name} />
      <Text label={t("nacat.province")} name="province" value={o?.province} />
      <Text wide label={t("nacat.address")} name="address" value={o?.address} />
      <Area required label={t("nacat.scopeStatement")} name="scope_statement" hint={t("nacat.scopeHint")} value={o?.scope_statement} />
    </>
  );
}
