import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import type { MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { signedImage } from "@/lib/candidate/profile";
import { examCall } from "@/lib/exam/theory";
import { nlsError } from "@/lib/nls/api";
import { UUID } from "@/lib/rpc-error";
import { ActionForm } from "../../../action-form";
import { rateAction } from "../../actions";
import { RATE, type Paper } from "../../shared";

/** One task of one candidate, without the name. */
export default async function MarkPaper({ params }: { params: Promise<{ id: string }> }) {
  await requireRole(RATE);
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const { t } = await getT();
  let p: Paper;
  try { p = await examCall("ap_rating_paper", { p_task: id }); } catch (e) { return <p className="card text-red-700">{await nlsError(e)}</p>; }
  const files = await Promise.all((p.files ?? []).map(async (f) => ({ ...f, url: await signedImage(`practical-submissions/${f.path}`, 3600) })));
  const text = (label: MessageKey, v: string | undefined) => <div><p className="font-semibold">{t(label)}</p><p className="whitespace-pre-wrap break-words">{v?.trim() || t("nlm.none")}</p></div>;
  return (
    <div className="space-y-5 text-sm">
      <Link className="text-[var(--brand)] underline" href="/quan-tri/nang-luc-so/cham">{t("nlm.back")}</Link>
      <section className="card space-y-3">
        <div className="flex flex-wrap items-center gap-2"><h2 className="mr-auto text-lg font-semibold">{p.frozen.title}</h2><span className="font-mono text-xs">{p.session}</span><span className="badge">{p.frozen.level}</span><span className="badge">{t(`nl.ai.${p.frozen.ai_mode}` as MessageKey)}</span></div>
        <p className="whitespace-pre-line">{p.frozen.scenario}</p>{text("nlm.outputs", p.frozen.outputs)}
      </section>
      <section className="card space-y-4">
        {text("nlm.answer", p.answer?.text)}{text("nlm.links", p.answer?.links)}{p.frozen.ai_mode !== "AI_CLOSED" && p.frozen.ai_mode !== "AI_PROVIDED" && text("nlm.aiUse", p.answer?.ai_use)}
        <div><p className="font-semibold">{t("nlm.files")}</p>{files.length ? <ul className="list-disc pl-5">{files.map((f) => <li key={f.path}>{f.url ? <a className="text-[var(--brand)] underline" href={f.url} target="_blank" rel="noopener noreferrer">{f.name}</a> : f.name}</li>)}</ul> : t("nlm.none")}</div>
        {p.frozen.ai_mode === "AI_PROVIDED" && (
          <details open><summary className="cursor-pointer font-semibold">{t("nlm.aiLog", { n: p.ai.length })}</summary>
            <ol className="mt-2 space-y-3">{p.ai.map((a) => <li key={a.at} className="space-y-1"><p className="whitespace-pre-wrap rounded bg-[var(--brand-soft)] px-3 py-2">{a.prompt}</p><p className="whitespace-pre-wrap rounded bg-slate-50 px-3 py-2">{a.reply ?? "—"}</p><p className="text-xs text-slate-500">{a.model}</p></li>)}</ol></details>
        )}
      </section>
      <section className="card">
        <ActionForm action={rateAction} submit={p.state === "MARKING" ? t("nlm.mkSave") : undefined} className="space-y-4">
          <input type="hidden" name="task" value={p.task} />
          {p.frozen.rubric.map((c) => (
            <label key={c.id} className="flex flex-wrap items-center gap-3"><span className="min-w-0 flex-1 basis-60"><b>{c.title}</b>{c.guide && <span className="block text-slate-600">{c.guide}</span>}</span>
              <span className="flex items-center gap-1"><input name={`s_${c.id}`} type="number" min={0} max={c.max} step="0.5" required className="input !w-24" defaultValue={p.mine?.scores[c.id]} />/{c.max}</span></label>
          ))}
          <label className="block">{t("nlm.mkNote")}<textarea name="note" rows={3} className="input mt-1" defaultValue={p.mine?.note ?? ""} /></label>
        </ActionForm>
      </section>
    </div>
  );
}
