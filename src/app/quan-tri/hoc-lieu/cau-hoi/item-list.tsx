"use client";
import { useState } from "react";
import { ActionForm } from "@/app/quan-tri/action-form";
import { Badge } from "@/components/fields";
import { ItemForm, StatusBadge, StatusButtons, type AdminItem } from "@/components/learn/admin-forms";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/config";
import { statusAction } from "@/lib/learn/admin-actions";

export function ItemList({ items, modules, canPublish }: { items: AdminItem[]; modules: { value: string; label: string }[]; canPublish: boolean }) {
  const { t } = useT();
  const [picked, setPicked] = useState<string[]>([]);
  const ready = items.filter((i) => i.status !== "PUBLISHED" && !i.mine).map((i) => i.id);
  const chosen = picked.filter((id) => ready.includes(id));
  return (
    <div className="space-y-4">
      {canPublish && ready.length > 0 && (
        <div className="card flex flex-wrap items-center gap-3 text-sm">
          <label className="flex items-center gap-2"><input type="checkbox" checked={chosen.length === ready.length} onChange={(e) => setPicked(e.target.checked ? ready : [])} />{t("ln.itPick")}</label>
          <ActionForm action={statusAction} submit={t("ln.itPublish", { n: chosen.length })} disabled={!chosen.length} className="flex flex-wrap items-center gap-3">
            <input type="hidden" name="kind" value="ITEM" /><input type="hidden" name="status" value="PUBLISHED" />{chosen.map((id) => <input key={id} type="hidden" name="ids" value={id} />)}
          </ActionForm>
        </div>
      )}
      {items.map((i) => (
        <section key={i.id} className="card space-y-3 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            {canPublish && ready.includes(i.id) && <input type="checkbox" aria-label={i.code ?? i.stem_vi} checked={picked.includes(i.id)} onChange={(e) => setPicked(e.target.checked ? [...picked, i.id] : picked.filter((x) => x !== i.id))} />}
            <Badge>{t(`ln.i${i.purpose}` as MessageKey)}</Badge><Badge>{[i.domain_code, i.level_code].filter(Boolean).join(" · ")}</Badge><StatusBadge s={i.status} /><span className="text-slate-500">{[i.code, i.module].filter(Boolean).join(" · ")}</span>
          </div>
          <p className="font-semibold">{i.stem_vi}</p>
          <ul className="space-y-1">{i.options.map((o) => <li key={o.key} className={o.key === i.answer_key ? "font-medium text-emerald-700" : ""}>{o.key}. {o.vi}</li>)}</ul>
          <p className="text-slate-600">{i.explain_vi}</p>
          {canPublish && <StatusButtons kind="ITEM" id={i.id} status={i.status} mine={i.mine} />}
          <details><summary className="cursor-pointer text-[var(--brand)]">{t("ln.pfEdit")}</summary><ItemForm i={i} modules={modules} /></details>
        </section>
      ))}
    </div>
  );
}
