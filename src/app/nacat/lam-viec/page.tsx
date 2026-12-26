import Link from "next/link";
import type { MessageKey } from "@/i18n/config";
import { nacatMe, nacatText, readNacat } from "@/lib/nacat/server";
import { DOMAINS, type Library } from "@/lib/nacat/types";
import { Fold, RpcForm } from "../form";
import { Empty, Grid, Pick, Section, Table, Tag, Text, Ticks, toneOf } from "../ui";

export default async function Page() {
  const [me, { t, day, two, name }] = await Promise.all([nacatMe("/nacat/lam-viec"), nacatText()]);
  if (!me) return <p className="card">{t("nacat.unconfirmed")}</p>;
  const lib = me.manager ? await readNacat<Library>("library") : null;
  const orgs = me.orgs.filter((o) => o.status === "ACTIVE");
  const versions = lib?.versions.filter((v) => v.status === "PILOT" || v.status === "APPROVED") ?? [];
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{t("nacat.home")}</h1>
        <div className="flex flex-wrap gap-2">
          {(me.manager || me.staff.length > 0) && <Link className="btn-ghost" href="/nacat/thu-vien">{t("nacat.library")}</Link>}
          {me.manager && <Link className="btn-ghost" href="/nacat/nhan-su">{t("nacat.staff")}</Link>}
          <Link className="btn" href="/nacat/dang-ky">{t("nacat.newOrg")}</Link>
        </div>
      </div>
      <Section title={t("nacat.myRounds")}>
        {me.rounds.length ? <Table head={[t("nacat.code"), t("nacat.org"), t("nacat.status"), t("nacat.period"), t("nacat.role"), ""]}>{me.rounds.map((r) => (
          <tr key={r.id}><td className="whitespace-nowrap font-medium">{r.code}</td><td>{r.org}</td>
            <td><Tag tone={r.status === "CONCLUDED" ? "good" : "info"}>{t(`nacat.stage.${r.status}` as MessageKey)}</Tag>{r.outcome && <> <Tag tone={toneOf(r.outcome)}>{t(`nacat.outcome.${r.outcome}` as MessageKey)}</Tag></>}{r.is_pilot && <> <Tag>{t("nacat.pilotBadge")}</Tag></>}</td>
            <td className="whitespace-nowrap">{day(r.period_from)} – {day(r.period_to)}</td>
            <td>{r.team_role ? t(`nacat.teamRole.${r.team_role}` as MessageKey) : r.org_role ? t(`nacat.orgRole.${r.org_role}` as MessageKey) : t(me.manager ? "nacat.manage" : "nacat.handler")}</td>
            <td><Link className="text-[var(--blue)] underline" href={`/nacat/dot/${r.id}`}>{t("nacat.open")}</Link></td></tr>
        ))}</Table> : <Empty>{t("nacat.noRounds")}</Empty>}
        {me.manager && <Fold title={t("nacat.newRound")}>{orgs.length && versions.length ? (
          <RpcForm fn="round_create" submit={t("nacat.create")} goTo="/nacat/dot/{id}"><Grid>
            <Pick required label={t("nacat.org")} name="org_id" options={orgs.map((o) => [o.id, `${o.code} · ${o.name}`])} />
            <Pick required label={t("nacat.version")} name="version_id" options={versions.map((v) => [v.id, `${v.code} · ${t(`nacat.versionStatus.${v.status}` as MessageKey)}`])} />
            <Text required type="date" label={t("nacat.from")} name="period_from" /><Text required type="date" label={t("nacat.to")} name="period_to" />
            <Text type="date" label={t("nacat.evidenceDue")} name="evidence_due" /><span />
            <Text type="date" label={t("nacat.onsiteFrom")} name="onsite_from" /><Text type="date" label={t("nacat.onsiteTo")} name="onsite_to" />
            <Ticks label={t("nacat.domains")} name="domains" checked={DOMAINS} options={(lib?.domains ?? []).map((d) => [d.code, `${d.code} · ${name(d.name)}`])} />
          </Grid><p className="text-xs text-slate-500">{t("nacat.targetM3")}</p></RpcForm>
        ) : <Empty>{t("nacat.noActiveOrg")}</Empty>}</Fold>}
      </Section>
      <Section title={t("nacat.myOrgs")}>
        {me.orgs.length ? <Table head={[t("nacat.code"), t("nacat.legalName"), t("nacat.orgType"), t("nacat.status"), ""]}>{me.orgs.map((o) => (
          <tr key={o.id}><td className="whitespace-nowrap">{o.code}</td><td className="font-medium">{o.name}</td><td>{t(`nacat.types.${o.type}` as MessageKey)}</td><td><Tag tone={toneOf(o.status)}>{t(`nacat.orgStatus.${o.status}` as MessageKey)}</Tag></td>
            <td><Link className="text-[var(--blue)] underline" href={`/nacat/to-chuc/${o.id}`}>{t("nacat.open")}</Link></td></tr>
        ))}</Table> : <Empty>{t("nacat.noOrgs")}</Empty>}
      </Section>
      {lib?.version && <p className="text-xs text-slate-500">{lib.version.code} · {two(lib.version.title_vi, lib.version.title_en)}</p>}
    </div>
  );
}
