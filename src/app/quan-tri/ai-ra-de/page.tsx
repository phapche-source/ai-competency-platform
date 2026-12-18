import { requireRole, BANK_EDITORS } from "@/lib/auth";
import { pickLang } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { loadFramework } from "@/lib/framework";
import { loadTemplates } from "@/lib/ai/template-store";
import { templateTag } from "@/lib/ai/templates";
import { AiAuthoringForm } from "./ai-form";

export default async function Page() {
  await requireRole(BANK_EDITORS);
  const [fw, templates, { locale, t }] = await Promise.all([loadFramework(), loadTemplates(), getT()]);
  const L = (v: unknown) => pickLang(v, locale);
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{t("admin.aiTitle")}</h1>
      <p className="text-sm text-slate-600">{t("admin.aiLead")}</p>
      <AiAuthoringForm
        populations={fw.populations.map((p) => ({ code: p.code, name: L(p.name) }))}
        competencies={fw.competencies.map((c) => ({ code: c.code, name: L(c.name) }))}
        levels={fw.levels.map((l) => ({ order: l.order, code: l.code, name: L(l.name) }))}
        templates={templates.map((x) => ({ tag: templateTag(x), name: L(x.name), summary: L(x.summary), custom: x.source === "custom",
          populations: x.populations ?? [], domains: x.domains ?? [] }))}
      />
    </div>
  );
}
