import Link from "next/link";
import { notFound } from "next/navigation";
import type { MessageKey } from "@/i18n/config";
import { nacatMe, nacatText, readNacat } from "@/lib/nacat/server";
import type { Library } from "@/lib/nacat/types";
import { UUID } from "@/lib/rpc-error";
import { Fold, RpcForm } from "../form";
import { Area, Field, Grid, Pick, Section, Tag, Text, Tick, toneOf } from "../ui";

const KINDS = ["MAIN", "EVIDENCE", "CROSS", "PAPER_SIGN", "SCENARIO"];
const RULES = ["met_required", "min_applicable", "min_roles", "sample_min", "conflict_gap", "conditional_min_met", "conditional_max_domains", "small_group", "appeal_days", "appeal_handle_days"];
const TABS = [["ind", "nacat.tabInd"], ["rubric", "nacat.tabRubric"], ["rules", "nacat.tabRules"], ["act", "nacat.tabAct"]] as const;

/** The standard: indicators, questions, rubric, thresholds, versions and recognition conditions (UC-440, 442, 443, 452). */
export default async function Page({ searchParams }: { searchParams: Promise<{ v?: string; tab?: string; m?: string }> }) {
  const q = await searchParams;
  const [me, x] = await Promise.all([nacatMe("/nacat/thu-vien"), nacatText()]);
  if (!me || !(me.manager || me.staff.length)) notFound();
  const lib = await readNacat<Library>("library", { p_version: UUID.test(q.v ?? "") ? q.v : null });
  if (!lib?.version) notFound();
  const { t, two, name } = x;
  const T = (k: string) => t(k as MessageKey);
  const v = lib.version;
  const edit = lib.manager && v.status === "DRAFT";
  const tab = TABS.some(([k]) => k === q.tab) ? q.tab! : "ind";
  const dom = lib.domains.find((d) => d.code === q.m) ?? lib.domains[0];
  const save = (kind: string, p: object = {}) => ({ fn: "library_save" as const, args: { p_version: v.id, p_kind: kind, p }, submit: t("desk.save") });
  const url = (o: { tab?: string; m?: string }) => `?v=${v.id}&tab=${o.tab ?? tab}&m=${o.m ?? dom.code}`;
  return (
    <div className="space-y-5">
      <Section title={t("nacat.libTitle")} lead={t("nacat.libLead")}>
        <div className="flex flex-wrap gap-2">{lib.versions.map((k) => <Link key={k.id} href={`?v=${k.id}`} className={`rounded-lg border px-3 py-1.5 text-sm ${k.id === v.id ? "border-[var(--blue)] bg-[var(--sky)] font-semibold" : "border-slate-200"}`}>{k.code} <Tag tone={toneOf(k.status)}>{T(`nacat.versionStatus.${k.status}`)}</Tag></Link>)}</div>
        <p className="text-sm">{two(v.title_vi, v.title_en)}</p>{v.source_note && <p className="text-sm text-slate-600">{v.source_note}</p>}{v.approval_note && <p className="text-sm">{t("nacat.basis")}: {v.approval_note}</p>}
        <div className="flex flex-wrap items-end gap-4">
          {edit && <RpcForm fn="version_status" args={{ p_version: v.id, p_status: "PILOT", p_note: null }} submit={t("nacat.lockPilot")} confirm={t("nacat.lockConfirm")} />}
          {lib.council && v.status === "PILOT" && <RpcForm fn="version_status" args={{ p_version: v.id, p_status: "APPROVED" }} submit={t("nacat.approveVersion")}><Area required rows={2} label={t("nacat.basis")} name="p_note" /></RpcForm>}
          {lib.manager && <RpcForm ghost className="flex flex-wrap items-end gap-2" fn="version_clone" args={{ p_version: v.id }} submit={t("nacat.clone")} goTo="/nacat/thu-vien?v={id}"><Text required label={t("nacat.newCode")} name="p_code" /></RpcForm>}
          {lib.manager && v.status !== "RETIRED" && <RpcForm ghost fn="version_status" args={{ p_version: v.id, p_status: "RETIRED", p_note: null }} submit={t("nacat.retire")} confirm={t("nacat.retireConfirm")} />}
        </div>
      </Section>
      <nav className="flex gap-1 overflow-x-auto border-b border-slate-200 text-sm">{TABS.map(([k, l]) => <Link key={k} href={url({ tab: k })} aria-current={k === tab ? "page" : undefined} className={`shrink-0 border-b-2 px-3 py-2 ${k === tab ? "border-[var(--blue)] font-semibold text-[var(--blue)]" : "border-transparent text-slate-600"}`}>{t(l)}</Link>)}</nav>
      {tab === "ind" && <Section title={`${dom.code} · ${name(dom.name)}`}>
        <div className="flex flex-wrap gap-2">{lib.domains.map((d) => <Link key={d.code} href={url({ m: d.code })} className={`rounded-lg border px-3 py-1 text-sm ${d.code === dom.code ? "border-[var(--blue)] bg-[var(--sky)] font-semibold" : "border-slate-200"}`}>{d.code}</Link>)}</div>
        {lib.indicators.filter((i) => i.domain_code === dom.code).map((i) => {
          const qs = lib.questions.filter((k) => k.indicator_id === i.id);
          return <Fold key={i.id} title={<>{i.code} · {two(i.title_vi, i.title_en)} {i.is_critical && <Tag tone="warn">{t("nacat.criticalDraft")}</Tag>} <Tag>{t("nacat.questionsN", { n: qs.length })}</Tag></>}>
            <div className="space-y-4">
              <p className="text-xs text-slate-500">{t(i.origin === "DRAFT" ? "nacat.fromDraft" : "nacat.fromSource")}</p>
              {edit && <Fold title={t("nacat.edit")}><RpcForm {...save("INDICATOR", { id: i.id })}><Grid><Area required rows={2} label={t("nacat.titleVi")} name="title_vi" value={i.title_vi} /><Area required rows={2} label={t("nacat.titleEn")} name="title_en" value={i.title_en} /><Tick name="is_critical" label={t("nacat.critical")} checked={i.is_critical} /></Grid></RpcForm></Fold>}
              {qs.map((k) => edit ? <Fold key={k.id} title={<><Tag tone="info">{T(`nacat.kinds.${k.kind}`)}</Tag> <span className="font-normal">{two(k.text_vi, k.text_en)}</span></>}><RpcForm {...save("QUESTION", { id: k.id })}><Grid><Pick label={t("nacat.kind")} name="kind" value={k.kind} options={KINDS.map((z) => [z, T(`nacat.kinds.${z}`)])} /><Tick name="is_active" label={t("nacat.active")} checked /><Area required rows={2} label={t("nacat.textVi")} name="text_vi" value={k.text_vi} /><Area rows={2} label={t("nacat.textEn")} name="text_en" value={k.text_en} /></Grid></RpcForm></Fold>
                : <p key={k.id} className="text-sm"><Tag tone="info">{T(`nacat.kinds.${k.kind}`)}</Tag> {two(k.text_vi, k.text_en)}</p>)}
              {edit && <Fold title={t("nacat.addQuestion")}><RpcForm {...save("QUESTION", { indicator_id: i.id })} reset><Pick label={t("nacat.kind")} name="kind" options={KINDS.map((z) => [z, T(`nacat.kinds.${z}`)])} /><Area required rows={2} label={t("nacat.textVi")} name="text_vi" /><Area rows={2} label={t("nacat.textEn")} name="text_en" /></RpcForm></Fold>}
            </div></Fold>;
        })}
      </Section>}
      {tab === "rubric" && <>
        <Section title={t("nacat.rubricTitle")}>{lib.rubric.map((k) => edit ? <Fold key={k.score} title={`${k.score}. ${two(k.desc_vi, k.desc_en)}`}><RpcForm {...save("RUBRIC", { score: k.score })}><Area required rows={2} label={t("nacat.descVi")} name="desc_vi" value={k.desc_vi} /><Area required rows={2} label={t("nacat.descEn")} name="desc_en" value={k.desc_en} /></RpcForm></Fold> : <p key={k.score} className="text-sm"><b>{k.score}.</b> {two(k.desc_vi, k.desc_en)}</p>)}</Section>
        <Section title={t("nacat.downTitle")} lead={t("nacat.downLead")}>{[...lib.downgrades, ...(edit ? [null] : [])].map((k) => {
          const title = k ? <>{two(k.desc_vi, k.desc_en)} <Tag tone="warn">{t("nacat.cap")} {k.max_score}</Tag> {!k.is_active && <Tag>{t("nacat.inactive")}</Tag>}</> : t("nacat.addRule");
          return edit ? <Fold key={k?.code ?? "new"} title={title}><RpcForm {...save("DOWNGRADE", k ? { code: k.code } : {})} reset={!k}><Grid>{!k && <Text required label={t("nacat.ruleCode")} name="code" />}<Pick label={t("nacat.cap")} name="max_score" value={String(k?.max_score ?? 2)} options={["0", "1", "2", "3"].map((s) => [s, s])} /><Tick name="is_active" label={t("nacat.active")} checked={k?.is_active ?? true} /><Area required rows={2} label={t("nacat.descVi")} name="desc_vi" value={k?.desc_vi} /><Area required rows={2} label={t("nacat.descEn")} name="desc_en" value={k?.desc_en} /></Grid></RpcForm></Fold> : <p key={k!.code} className="text-sm">{title}</p>;
        })}</Section>
      </>}
      {tab === "rules" && <>
        <Section title={t("nacat.tabRules")}><RpcOrView edit={edit} form={save("RULES")}><Grid>{RULES.map((k) => <Text key={k} type="number" min={0} max={365} required disabled={!edit} label={T(`nacat.rules.${k}`)} name={k} value={v.rules[k]} />)}</Grid></RpcOrView></Section>
        <Section title={t("nacat.evidenceRules")} lead={edit ? t("nacat.evidenceRuleHint") : undefined}>{lib.domains.map((d) => (
          <Fold key={d.code} title={`${d.code} · ${name(d.name)}: ${d.evidence_rule.map((g) => g.join(` ${t("nacat.or")} `)).join(" + ")}${d.requires_log ? `, ${t("nacat.needLog")}` : ""}`}>
            <RpcOrView edit={edit} form={save("EVIDENCE_RULE", { code: d.code })}><p className="text-sm">{t("nacat.needAll")}</p><div className="grid gap-3 sm:grid-cols-5">{[0, 1, 2, 3, 4].map((n) => <Field key={n} label={t("nacat.ruleGroups", { n: n + 1 })}><input className="input" name="evidence_rule[,]" disabled={!edit} defaultValue={d.evidence_rule[n]?.join(", ") ?? ""} /></Field>)}</div><Tick name="requires_log" label={t("nacat.needLog")} checked={d.requires_log} /></RpcOrView>
          </Fold>
        ))}</Section>
      </>}
      {tab === "act" && <Section title={t("nacat.tabAct")} lead={t("nacat.condLead")}>{lib.activation.map((a) => <Fold key={a.code} title={<>{two(a.title_vi, a.title_en)} <Tag tone={a.met ? "good" : "plain"}>{t(a.met ? "nacat.met" : "nacat.notMet")}</Tag></>}>{lib.manager ? <RpcForm fn="activation_save" args={{ p_code: a.code }} submit={t("desk.save")}><Tick name="p_met" label={t("nacat.markMet")} checked={a.met} /><Area rows={2} label={t("nacat.proof")} name="p_note" value={a.note} /></RpcForm> : <p className="text-sm">{a.note ?? "—"}</p>}</Fold>)}</Section>}
    </div>
  );
}

function RpcOrView({ edit, form, children }: { edit: boolean; form: React.ComponentProps<typeof RpcForm>; children: React.ReactNode }) {
  return edit ? <RpcForm {...form}>{children}</RpcForm> : <div className="space-y-3">{children}</div>;
}
