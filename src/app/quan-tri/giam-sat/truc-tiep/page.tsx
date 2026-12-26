import { requireRole } from "@/lib/auth";
import { getT } from "@/i18n/server";
import { readRpc } from "@/lib/admin-rpc";
import { WATCH_VIEW, type LiveData, type Places } from "../shared";
import { WatchTabs } from "../tabs";
import { LiveBoard } from "./live-board";

export default async function LivePage() {
  await requireRole(WATCH_VIEW);
  const [{ t }, places, live] = await Promise.all([getT(), readRpc<Places>("app_live_places"), readRpc<LiveData>("app_live_sessions", { p_slot: null, p_round: null, p_limit: 300 })]);
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{t("ew.liveTitle")}</h1>
      <WatchTabs on="/truc-tiep" />
      {places.error !== undefined || live.error !== undefined ? <p className="card text-red-700">{places.error ?? live.error}</p> : <LiveBoard places={places.data} first={live.data} />}
    </div>
  );
}
