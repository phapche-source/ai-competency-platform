import { hasAnyRole, requireRole } from "@/lib/auth";
import { dateLocale, type MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { rpcError } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";
import { ConfirmButtons, CredentialActions } from "./board-actions";

export async function generateMetadata() {
  return { title: `${(await getT()).t("bd.nav")} · V-THRIVE` };
}

type Credential = { id: string; code: string; holder: string; year: number | null; population: string | null; level: string | null; status: string; is_pilot: boolean | null; issued_at: string | null };
type BoardRequest = {
  id: string; action: string; reason: string; payload: { holder_name?: string; holder_year_of_birth?: number }; status: string;
  requested_by: string; requested_name: string | null; requested_at: string; decided_name: string | null; target: string | null;
};
const tone: Record<string, string> = { active: "!bg-emerald-100 !text-emerald-800", suspended: "!bg-amber-100 !text-amber-800", revoked: "!bg-red-100 !text-red-800" };

export default async function Certificates({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const user = await requireRole(["EXAM_BOARD", "PRODUCT_OWNER"]);
  const canAct = hasAnyRole(user, ["EXAM_BOARD"]);
  const [{ q = "" }, { t, locale }, supabase] = await Promise.all([searchParams, getT(), createUserClient()]);
  const query = q.trim().slice(0, 100);
  const { data, error } = await supabase.rpc("app_board_console", { p_query: query });
  if (error) return <p className="card text-red-700">{rpcError(t, error)}</p>;
  const { credentials, requests } = data as { credentials: Credential[]; requests: BoardRequest[] };
  const pending = requests.filter((r) => r.status === "PENDING");
  const past = requests.filter((r) => r.status !== "PENDING");
  const at = (iso: string) => new Date(iso).toLocaleString(dateLocale(locale), { timeZone: "Asia/Ho_Chi_Minh", dateStyle: "short", timeStyle: "short" });
  const about = (r: BoardRequest) => (
    <div className="min-w-0 space-y-1">
      <p><b>{t(`bd.act.${r.action}` as MessageKey)}</b> · {r.target}</p>
      {(r.payload.holder_name || r.payload.holder_year_of_birth) && <p>→ {[r.payload.holder_name, r.payload.holder_year_of_birth].filter(Boolean).join(" · ")}</p>}
      <p className="whitespace-pre-line text-slate-600">{r.reason}</p>
      <p className="text-xs text-slate-500">{t("bd.by", { name: r.requested_name ?? "—", at: at(r.requested_at) })}</p>
    </div>
  );

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold">{t("bd.title")}</h1>
        <p className="mt-1 text-sm text-slate-600">{t("bd.lead")}</p>
      </div>
      <section className="card space-y-3 text-sm">
        <h2 className="text-base font-semibold">{t("bd.pending")}</h2>
        {!pending.length && <p className="text-slate-500">{t("bd.noPending")}</p>}
        {pending.map((r) => (
          <div key={r.id} className="flex flex-wrap items-start justify-between gap-3 border-t border-slate-100 pt-3">
            {about(r)}
            {canAct && <ConfirmButtons id={r.id} mine={r.requested_by === user.id} />}
          </div>
        ))}
      </section>
      <section className="card space-y-3 text-sm">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-base font-semibold">{t("bd.list")}</h2>
          <form className="flex w-full gap-2 sm:ml-auto sm:w-auto">
            <input name="q" type="search" defaultValue={query} maxLength={100} placeholder={t("bd.find")} aria-label={t("bd.find")} className="input sm:w-64" />
            <button className="btn-ghost shrink-0">{t("desk.search")}</button>
          </form>
        </div>
        {!credentials.length ? <p className="text-slate-500">{t("bd.noCred")}</p> : (
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead><tr><th>{t("bd.code")}</th><th>{t("bd.holder")}</th><th>{t("adm.level")}</th><th>{t("adm.status")}</th>{canAct && <th />}</tr></thead>
              <tbody>
                {credentials.map((c) => (
                  <tr key={c.id}>
                    <td className="font-mono text-xs">{c.code}</td>
                    <td>{c.holder}{c.year ? ` (${c.year})` : ""}</td>
                    <td>{[c.population, c.level].filter(Boolean).join(" · ")}</td>
                    <td><span className={`badge ${tone[c.status] ?? ""}`}>{t(`bd.st.${c.status}` as MessageKey)}</span>{c.is_pilot && <span className="ml-1 text-xs text-slate-500">{t("bd.pilot")}</span>}</td>
                    {canAct && <td><CredentialActions id={c.id} code={c.code} holder={c.holder} year={c.year} status={c.status} /></td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      {past.length > 0 && (
        <details className="card text-sm">
          <summary className="cursor-pointer font-semibold">{t("bd.past")} ({past.length})</summary>
          <div className="mt-3 space-y-3">
            {past.map((r) => (
              <div key={r.id} className="space-y-1 border-t border-slate-100 pt-3">
                {about(r)}
                <p className="text-xs font-medium">{t(r.status === "CONFIRMED" ? "bd.confirmed" : "bd.rejected", { name: r.decided_name ?? "—" })}</p>
              </div>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}
