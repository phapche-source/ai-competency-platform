import { getT } from "@/i18n/server";
import { requireRole } from "@/lib/auth";
import { rpcError } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";
import { whenVn } from "@/lib/when";
import { ActionForm } from "../../action-form";
import { Modal } from "../../modal";
import { Badge, PageHead, Table } from "../../ui";
import { placeHoldAction, releaseHoldAction } from "../actions";
import { DATA_VIEW, type Retention } from "../shared";

export default async function Page() {
  await requireRole(DATA_VIEW);
  const [{ t, locale }, supabase] = await Promise.all([getT(), createUserClient()]);
  const { data, error } = await supabase.rpc("app_retention_overview");
  if (error) return <p className="card text-red-700">{rpcError(t, error)}</p>;
  const { holds, auto_holds } = data as Retention;
  return (
    <div className="space-y-5">
      <PageHead title={t("sx.hdTitle")} lead={t("sx.hdLead", { n: auto_holds })} />
      <section className="card text-sm">
        <ActionForm action={placeHoldAction} submit={t("sx.hdPlace")} className="grid gap-3 sm:grid-cols-2">
          <label>{t("sx.hdSubject")}<input name="subject" required className="input mt-1" /></label>
          <label>{t("sx.reason")}<input name="reason" required minLength={10} className="input mt-1" /></label>
        </ActionForm>
      </section>
      <Table empty={!holds.length && t("sx.hdNone")} head={[t("sx.who"), t("sx.reason"), t("sx.hdFrom"), t("sx.status"), ""]}>
        {holds.map((h) => (
          <tr key={h.id}><td><b>{h.label}</b></td><td>{h.reason}{h.release_reason && <div className="text-xs text-slate-500">{t("sx.hdReleased")}: {h.release_reason}</div>}</td><td className="text-xs">{whenVn(h.placed_at, locale)}<div>{h.placed_by}</div></td>
            <td>{h.released_at ? <><Badge>{t("sx.hdReleased")}</Badge><div className="text-xs">{whenVn(h.released_at, locale)}</div></> : <Badge tone="amber">{t("sx.hdActive")}</Badge>}</td>
            <td>{!h.released_at && <Modal label={t("sx.hdRelease")} title={`${t("sx.hdRelease")}: ${h.label}`} danger><ActionForm action={releaseHoldAction} submit={t("sx.hdRelease")}><p>{t("sx.hdReleaseNote")}</p><input type="hidden" name="id" value={h.id} /><label className="block">{t("sx.reason")}<input name="reason" required minLength={10} className="input mt-1" /></label></ActionForm></Modal>}</td></tr>
        ))}
      </Table>
    </div>
  );
}
