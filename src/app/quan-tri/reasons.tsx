import type { MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";

export type Reason = { code: string; detail?: string; domain?: string; need?: string | number };

/** Why rule V1.2 stopped at a level, in words. */
export async function Reasons({ rows }: { rows: Reason[] }) {
  const { t } = await getT();
  return (
    <ul className="list-disc space-y-1 pl-5">
      {rows.map((r, i) => <li key={i}>{t(`lv.r.${r.code}` as MessageKey, { d: r.detail ? t(`lv.ev.${r.detail}` as MessageKey) : (r.domain ?? ""), n: r.need ?? "" })}</li>)}
    </ul>
  );
}
