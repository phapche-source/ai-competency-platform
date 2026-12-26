import type { ActionResult } from "@/lib/rpc-error";
import { getT } from "@/i18n/server";
import { ActionForm } from "./action-form";

type Action = (f: FormData) => Promise<ActionResult>;

/** Second person's answer to a proposal. The person who proposed may only take it back. */
export async function TwoStep({ id, mine, action, acceptLabel }: { id: string; mine: boolean; action: Action; acceptLabel?: string }) {
  const { t } = await getT();
  return (
    <div className="space-y-2">
      {mine && <p className="text-xs text-slate-500">{t("bd.mine")}</p>}
      <div className="flex flex-wrap items-start gap-3">
        {!mine && (
          <ActionForm action={action} submit={acceptLabel ?? t("bd.accept")} className="space-y-2">
            <input type="hidden" name="id" value={id} /><input type="hidden" name="accept" value="1" />
          </ActionForm>
        )}
        <ActionForm action={action} ghost submit={t(mine ? "bd.withdraw" : "bd.reject")} className="space-y-2">
          <input type="hidden" name="id" value={id} />
        </ActionForm>
      </div>
    </div>
  );
}
