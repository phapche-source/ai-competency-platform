import { notFound } from "next/navigation";
import type { MessageKey } from "@/i18n/config";
import { nacatMe, nacatText, readNacat } from "@/lib/nacat/server";
import type { Staff } from "@/lib/nacat/types";
import { Fold, RpcForm } from "../form";
import { Grid, Section, Tag, Text, Tick, Ticks } from "../ui";

const ROLES = ["ASSESSOR", "REVIEWER", "COUNCIL", "MANAGER"];

/** Assessors, reviewers, council and coordinators of NACAT-O. They hold no role in the exam system. */
export default async function Page() {
  const [me, { t }] = await Promise.all([nacatMe("/nacat/nhan-su"), nacatText()]);
  if (!me?.manager) notFound();
  const list = (await readNacat<Staff[]>("staff_list")) ?? [];
  const T = (k: string) => t(k as MessageKey);
  const form = (s?: Staff) => (
    <RpcForm fn="staff_save" args={{ p: s ? { email: s.email } : {} }} submit={t("desk.save")} reset={!s}><Grid>
      <Text required label={t("nacat.fullName")} name="full_name" value={s?.full_name} />{!s && <Text required type="email" label={t("nacat.email")} name="email" />}<Text label={t("nacat.affiliation")} name="affiliation" value={s?.affiliation} />
      <Ticks label={t("nacat.role")} name="roles" checked={s?.roles} options={ROLES.map((k) => [k, T(`nacat.staffRole.${k}`)])} /><Tick name="is_active" label={t("nacat.active")} checked={s?.is_active ?? true} />
    </Grid></RpcForm>
  );
  return (
    <Section title={t("nacat.staffTitle")} lead={t("nacat.staffLead")}>
      <Fold title={t("nacat.addStaff")} open={!list.length}>{form()}</Fold>
      {list.map((s) => <Fold key={s.email} title={<>{s.full_name} <span className="font-normal text-slate-500">· {s.email}</span> {s.roles.map((k) => <Tag key={k} tone="info">{T(`nacat.staffRole.${k}`)}</Tag>)} <Tag tone={s.has_account ? "good" : "warn"}>{t(s.has_account ? "nacat.hasAccount" : "nacat.noAccount")}</Tag> {!s.is_active && <Tag>{t("nacat.inactive")}</Tag>}</>}>{form(s)}</Fold>)}
    </Section>
  );
}
