import type { MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { createUserClient } from "@/lib/supabase/server";
import { dayVn } from "@/lib/when";
import { ActionForm } from "../quan-tri/action-form";
import { dataRequestAction, setConsentAction } from "./consent-actions";

type Mine = {
  policy_version: string; has_profile: boolean; upcoming: string | null;
  items: { type: string; granted: boolean | null; at: string | null; version: string | null }[];
  requests: { id: string; kind: string; consent_type: string | null; detail: string | null; status: string; created_at: string; due_at: string; answer: string | null }[];
};

/** What the person agreed to, how to take it back, and their requests about their own data. */
export async function Consents() {
  const [{ t, locale }, supabase] = await Promise.all([getT(), createUserClient()]);
  const { data } = await supabase.rpc("app_my_consents");
  const mine = data as Mine | null;
  if (!mine) return null;
  const name = (type: string) => t(`cs.type.${type}` as MessageKey);
  return (
    <section id="dong-y" className="space-y-4">
      <div>
        <h2 className="text-xl font-bold">{t("cs.title")}</h2>
        <p className="mt-1 text-sm text-slate-600">{t("cs.lead")}</p>
      </div>
      {mine.has_profile && mine.items.map((c) => (
        <div key={c.type} className="card flex flex-wrap items-start justify-between gap-3 text-sm">
          <div className="max-w-xl">
            <p className="font-semibold">{name(c.type)}</p>
            <p className="text-slate-600">{c.granted == null ? t("cs.never") : t(c.granted ? "cs.agreed" : "cs.withdrawn", { date: dayVn(c.at, locale), version: c.version ?? "–" })}</p>
            {c.granted && <p className="mt-1 text-xs text-slate-500">{t(`cs.effect.${c.type}` as MessageKey)}</p>}
          </div>
          <ActionForm action={setConsentAction} submit={t(c.granted ? "cs.withdraw" : "cs.agree")} ghost
            confirm={c.granted ? `${t("cs.confirm", { what: name(c.type) })}${mine.upcoming ? ` ${t("cs.upcoming", { date: dayVn(mine.upcoming, locale) })}` : ""}` : undefined}>
            <input type="hidden" name="type" value={c.type} />
            <input type="hidden" name="granted" value={c.granted ? "0" : "1"} />
          </ActionForm>
        </div>
      ))}
      <details className="card text-sm">
        <summary className="cursor-pointer font-semibold">{t("cs.askTitle")}</summary>
        <ActionForm action={dataRequestAction} submit={t("cs.send")} className="mt-3 space-y-3">
          <p className="text-slate-600">{t("cs.askLead")}</p>
          <label className="block">{t("cs.kindLabel")}
            <select name="kind" className="input mt-1">{["VIEW", "CORRECT", "DELETE", "RESTRICT", "OBJECT"].map((k) => <option key={k} value={k}>{t(`cs.kind.${k}` as MessageKey)}</option>)}</select>
          </label>
          <label className="block">{t("cs.detail")}<textarea name="detail" required minLength={5} maxLength={2000} rows={3} className="input mt-1" /></label>
        </ActionForm>
      </details>
      {mine.requests.length > 0 && (
        <div className="card space-y-3 text-sm">
          <p className="font-semibold">{t("cs.mine")}</p>
          {mine.requests.map((r) => (
            <div key={r.id} className="border-t border-slate-100 pt-3">
              <p><b>{t(`cs.kind.${r.kind}` as MessageKey)}</b>{r.consent_type && `: ${name(r.consent_type)}`} · {t(`cs.st.${r.status}` as MessageKey)}</p>
              <p className="text-slate-500">{t("cs.sentDue", { sent: dayVn(r.created_at, locale), due: dayVn(r.due_at, locale) })}</p>
              {r.answer && <p className="mt-1 rounded-lg bg-slate-50 px-3 py-2">{r.answer}</p>}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
