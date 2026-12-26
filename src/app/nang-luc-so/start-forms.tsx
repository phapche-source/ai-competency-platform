"use client";
import { useState } from "react";
import { ActionForm } from "@/app/quan-tri/action-form";
import { contentLang } from "@/i18n/config";
import { useT } from "@/i18n/client";
import type { PublicProgram } from "@/lib/nls/types";
import { startAction } from "./actions";

export function StartButton({ event }: { event: string }) {
  const { t } = useT();
  return <ActionForm action={startAction} submit={t("nl.enter")}><input type="hidden" name="event" value={event} /></ActionForm>;
}

/** Self-check: the person says who they are, and the system picks the paper of that group. */
export function DiagnosticForm({ programs }: { programs: Pick<PublicProgram, "code" | "name" | "branches">[] }) {
  const { t, locale } = useT();
  const lang = contentLang(locale);
  const [code, setCode] = useState(programs[0].code);
  const program = programs.find((p) => p.code === code) ?? programs[0];
  const [branch, setBranch] = useState("");
  const needsBase = program.branches.find((b) => b.code === branch)?.needs_base;
  return (
    <ActionForm action={startAction} submit={t("nl.diagStart")} className="space-y-3 text-sm">
      <label className="block">{t("nl.program")}
        <select name="program" className="input mt-1" value={code} onChange={(e) => { setCode(e.target.value); setBranch(""); }}>
          {programs.map((p) => <option key={p.code} value={p.code}>{p.name[lang]}</option>)}
        </select>
      </label>
      <label className="block">{t("nl.audience")}
        <select name="branch" required className="input mt-1" value={branch} onChange={(e) => setBranch(e.target.value)}>
          <option value="" disabled>{t("nl.pick")}</option>
          {program.branches.map((b) => <option key={b.code} value={b.code}>{b.name[lang]}</option>)}
        </select>
      </label>
      {needsBase && (
        <label className="block">{t("nl.base")}
          <select name="base" required className="input mt-1" defaultValue="">
            <option value="" disabled>{t("nl.pick")}</option>
            {program.branches.filter((b) => !b.needs_base).map((b) => <option key={b.code} value={b.code}>{b.name[lang]}</option>)}
          </select>
        </label>
      )}
    </ActionForm>
  );
}
