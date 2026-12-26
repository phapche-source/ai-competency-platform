import { requireRole } from "@/lib/auth";
import { getT } from "@/i18n/server";
import { rpcError } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";
import { readRpc } from "@/lib/admin-rpc";
import { RoundForm, type Round } from "./round-form";
import { RoundRules, type RoundSetup } from "./round-rules";

export async function generateMetadata() {
  return { title: `${(await getT()).t("xo.trTitle")} · V-THRIVE` };
}

export default async function TrialRounds() {
  await requireRole(["EXAM_OPS", "PRODUCT_OWNER"]);
  const [{ t }, supabase] = await Promise.all([getT(), createUserClient()]);
  const { data, error } = await supabase.rpc("app_trial_rounds");
  if (error) return <p className="card text-red-700">{rpcError(t, error)}</p>;
  const rounds = data as Round[];
  const setup = (await readRpc<RoundSetup>("app_round_setup")).data;
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold">{t("xo.trTitle")}</h1>
        <p className="mt-1 max-w-3xl text-sm text-slate-600">{t("xo.trLead")}</p>
      </div>
      {rounds.map((r) => (
        <details key={r.id} className="card">
          <summary className="flex cursor-pointer flex-wrap items-center gap-2 text-sm">
            <span className="font-semibold">{r.title}</span>
            <span className="font-mono text-xs text-slate-500">{r.code}</span>
            <span className="badge">{r.populations.join(", ")}</span>
            <span className="badge">{t(r.access_code ? "xo.trNeedCode" : "xo.trAnyone")}</span>
            <span className="text-slate-500">{t("xo.trCount", { n: r.sessions, s: r.submitted })}</span>
            <span className={`badge ml-auto ${r.is_active ? "!bg-emerald-100 !text-emerald-800" : ""}`}>{t(r.is_active ? "xo.trOn" : "xo.trOff")}</span>
          </summary>
          <div className="mt-4 space-y-6"><RoundForm round={r} />{setup?.rounds[r.id] && <RoundRules id={r.id} setup={setup} />}</div>
        </details>
      ))}
      <section className="card space-y-4">
        <h2 className="font-semibold">{t("xo.trNew")}</h2>
        <RoundForm />
      </section>
    </div>
  );
}
