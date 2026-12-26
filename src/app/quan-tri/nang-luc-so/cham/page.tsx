import Link from "next/link";
import { requireRole } from "@/lib/auth";
import type { MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { examCall } from "@/lib/exam/theory";
import { nlsError } from "@/lib/nls/api";
import { RATE, type QueueRow } from "../shared";

export default async function Marking() {
  await requireRole(RATE);
  const { t } = await getT();
  let rows: QueueRow[];
  try { rows = await examCall("ap_rating_queue", {}); } catch (e) { return <p className="card text-red-700">{await nlsError(e)}</p>; }
  return (
    <div className="space-y-5 text-sm">
      <p className="text-slate-600">{t("nlm.mkLead")}</p>
      {([[false, "nlm.mkOpen"], [true, "nlm.mkDone"]] as [boolean, MessageKey][]).map(([mine, title]) => {
        const list = rows.filter((r) => r.mine === mine);
        return (
          <section key={title} className="card space-y-2">
            <h2 className="text-base font-semibold">{t(title)} ({list.length})</h2>
            {!list.length && <p className="text-slate-500">{t("nlm.empty")}</p>}
            <ul className="divide-y divide-slate-100">{list.map((r) => (
              <li key={r.task} className="flex flex-wrap items-center gap-3 py-2.5">
                <Link className="min-w-0 flex-1 basis-60 font-medium text-[var(--brand)]" href={`/quan-tri/nang-luc-so/cham/${r.task}`}>{r.title}<span className="block text-xs font-normal text-slate-500">{r.session} · {r.program} · {r.level} · {t(`nl.kind.${r.kind}` as MessageKey)}</span></Link>
                {r.third && <span className="badge !bg-amber-100 !text-amber-800">{t("nlm.mkThird")}</span>}<span className="text-slate-500">{t("nlm.mkCount", { n: r.marks })}</span>
              </li>
            ))}</ul>
          </section>
        );
      })}
    </div>
  );
}
