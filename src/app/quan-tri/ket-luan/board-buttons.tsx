"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useT } from "@/i18n/client";
import { ActionForm } from "../action-form";
import { returnRatingAction } from "../cham-thi/actions";
import { boardRequestAction } from "../chung-chi/actions";
import { Modal } from "../modal";

export type Pass = { seq: number | null; pass: number; percent: number | null };

export function ReturnButton({ sessionId, name, passes }: { sessionId: string; name: string; passes: Pass[] }) {
  const { t } = useT();
  const router = useRouter();
  const [done, setDone] = useState(false);
  if (!passes.length) return null;
  return (
    <Modal label={t("bd.ret")} title={`${t("bd.retTitle")} · ${name}`} onClose={() => { if (done) { setDone(false); router.refresh(); } }}>
      <ActionForm action={returnRatingAction} submit={done ? undefined : t("bd.ret")} onDone={() => setDone(true)}>
        {!done && <>
          <input type="hidden" name="session_id" value={sessionId} />
          <fieldset className="space-y-1">
            <legend className="mb-1 font-medium">{t("bd.retPick")}</legend>
            {passes.map((p) => (
              <label key={`${p.seq}:${p.pass}`} className="flex items-center gap-2">
                <input type="radio" name="pick" required value={`${p.seq ?? ""}:${p.pass}`} />
                {t("bd.retPass", { part: p.seq ? t("prac.taskN", { n: p.seq }) : t("bd.retFr"), p: p.pass })}{p.percent != null ? ` · ${Math.round(p.percent)}%` : ""}
              </label>
            ))}
          </fieldset>
          <textarea name="reason" required minLength={10} maxLength={2000} className="input min-h-24" placeholder={t("bd.retWhy")} aria-label={t("bd.retWhy")} />
        </>}
      </ActionForm>
    </Modal>
  );
}

export function ReopenButton({ sessionId, name }: { sessionId: string; name: string }) {
  const { t } = useT();
  const [done, setDone] = useState(false);
  return (
    <Modal label={t("bd.reopen")} title={`${t("bd.reopen")} · ${name}`}>
      <ActionForm action={boardRequestAction} submit={done ? undefined : t("bd.send")} onDone={() => setDone(true)}>
        {!done && <>
          <input type="hidden" name="action" value="REOPEN" />
          <input type="hidden" name="target" value={sessionId} />
          <p className="text-slate-600">{t("bd.reopenWhy")}</p>
          <textarea name="reason" required minLength={10} maxLength={2000} className="input min-h-24" placeholder={t("bd.why")} aria-label={t("bd.why")} />
        </>}
      </ActionForm>
    </Modal>
  );
}
