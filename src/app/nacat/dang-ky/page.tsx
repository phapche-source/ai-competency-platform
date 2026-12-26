import type { MessageKey } from "@/i18n/config";
import { nacatMe, nacatText } from "@/lib/nacat/server";
import { RpcForm } from "../form";
import { Grid, Text } from "../ui";
import { OrgFields } from "../org-fields";

export default async function Page() {
  const [me, { t }] = await Promise.all([nacatMe("/nacat/dang-ky"), nacatText()]);
  if (!me) return <p className="card">{t("nacat.unconfirmed")}</p>;
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div><h1 className="text-2xl font-bold">{t("nacat.regTitle")}</h1><p className="mt-1 text-sm text-slate-600">{t("nacat.regLead")}</p></div>
      <div className="card"><RpcForm fn="org_register" submit={t("nacat.register")} goTo="/nacat/to-chuc/{id}">
        <Grid><OrgFields t={(k) => t(k as MessageKey)} />
          <Text required label={t("nacat.contactName")} name="contact_name" /><Text label={t("nacat.contactTitle")} name="contact_title" />
          {me.manager && <Text wide type="email" label={t("nacat.contactEmail")} name="contact_email" hint={t("nacat.contactEmailHint")} />}</Grid>
      </RpcForm></div>
    </div>
  );
}
