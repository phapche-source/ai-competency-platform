"use client";
import { useRouter } from "next/navigation";
import { useT } from "@/i18n/client";
import { ActionForm } from "../action-form";
import { Modal } from "../modal";
import { decideHoldAction, holdAction, messageAction, noteAction, resumeAction } from "./actions";
import type { Hold, WatchRow } from "./shared";

const Session = ({ id }: { id: string }) => <input type="hidden" name="session" value={id} />;

/** Message, pause, extra time and note for one running exam. */
export function SessionTools({ s, manager, onDone }: { s: WatchRow; manager: boolean; onDone: () => void }) {
  const { t } = useT();
  return (
    <div className="flex flex-wrap gap-x-3 gap-y-1">
      <Modal label={t("ew.message")} title={`${t("ew.message")}: ${s.name ?? s.code}`} onClose={onDone}>
        {s.help && <p className="rounded-lg bg-amber-50 px-3 py-2 text-amber-900">{t("ew.helpText", { text: s.help.body && s.help.body !== "..." ? s.help.body : t("ew.helpNoText") })}</p>}
        <ActionForm action={messageAction} submit={t("ew.send")}>
          <Session id={s.id} />
          <label className="block">{t("ew.msgKind")}<select name="kind" className="input mt-1"><option value="INFO">{t("ew.mk.INFO")}</option><option value="REMINDER">{t("ew.mk.REMINDER")}</option><option value="WARNING">{t("ew.mk.WARNING")}</option></select></label>
          <label className="block">{t("ew.msgBody")}<textarea name="body" required maxLength={1000} rows={3} className="input mt-1" /></label>
        </ActionForm>
      </Modal>
      {s.paused_at
        ? <Modal label={t("ew.resume")} title={`${t("ew.resume")}: ${s.name ?? s.code}`} onClose={onDone}><p>{t("ew.resumeText")}</p><ActionForm action={resumeAction} submit={t("ew.resume")}><Session id={s.id} /></ActionForm></Modal>
        : (
          <Modal label={t("ew.pause")} title={`${t("ew.pause")}: ${s.name ?? s.code}`} onClose={onDone}>
            <p>{t(manager ? "ew.pauseText" : "ew.askText")}</p>
            <ActionForm action={holdAction} submit={t(manager ? "ew.pause" : "ew.ask")}><Session id={s.id} /><input type="hidden" name="kind" value="PAUSE" /><label className="block">{t("desk.reason")}<input name="reason" required minLength={5} className="input mt-1" /></label></ActionForm>
          </Modal>
        )}
      <Modal label={t("ew.extend")} title={`${t("ew.extend")}: ${s.name ?? s.code}`} onClose={onDone}>
        <p>{t(manager ? "ew.extendText" : "ew.askText")}</p>
        <ActionForm action={holdAction} submit={t(manager ? "ew.extend" : "ew.ask")}>
          <Session id={s.id} /><input type="hidden" name="kind" value="EXTEND" />
          <label className="block">{t("ew.minutes")}<input name="minutes" type="number" min={1} max={180} required className="input mt-1 block !w-28" /></label>
          <label className="block">{t("desk.reason")}<input name="reason" required minLength={5} className="input mt-1" /></label>
        </ActionForm>
      </Modal>
      <Modal label={t("ew.note")} title={`${t("ew.note")}: ${s.name ?? s.code}`} onClose={onDone}>
        <p>{t("ew.noteText")}</p>
        <ActionForm action={noteAction} submit={t("desk.save")}><Session id={s.id} /><textarea name="body" required maxLength={2000} rows={3} className="input" aria-label={t("ew.note")} /></ActionForm>
      </Modal>
    </div>
  );
}

/** A proctor's request to pause or add time, waiting for a manager. */
export function HoldRequests({ holds, manager, onDone }: { holds: Hold[]; manager: boolean; onDone: () => void }) {
  const { t } = useT();
  return (
    <>
      {holds.map((h) => (
        <div key={h.id} className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-950">
          <p>{t(h.kind === "PAUSE" ? "ew.wantPause" : "ew.wantExtend", { name: h.by ?? "", n: h.minutes ?? 0, why: h.reason })}</p>
          {manager && !h.mine ? (
            <Modal label={t("ew.decide")} title={t("ew.decide")} onClose={onDone}>
              <p>{t(h.kind === "PAUSE" ? "ew.wantPause" : "ew.wantExtend", { name: h.by ?? "", n: h.minutes ?? 0, why: h.reason })}</p>
              <ActionForm action={decideHoldAction} submit={t("ew.approve")}><input type="hidden" name="id" value={h.id} /><input type="hidden" name="yes" value="1" /></ActionForm>
              <ActionForm action={decideHoldAction} submit={t("ew.reject")} ghost><input type="hidden" name="id" value={h.id} /><label className="block">{t("desk.reason")}<input name="note" className="input mt-1" /></label></ActionForm>
            </Modal>
          ) : <p>{t("ew.waiting")}</p>}
        </div>
      ))}
    </>
  );
}

/** The same tools on the detail page, which is drawn on the server. */
export function DetailTools({ s, manager }: { s: WatchRow; manager: boolean }) {
  const router = useRouter();
  return (
    <div className="space-y-2">
      <SessionTools s={s} manager={manager} onDone={() => router.refresh()} />
      <HoldRequests holds={s.holds ?? []} manager={manager} onDone={() => router.refresh()} />
    </div>
  );
}
