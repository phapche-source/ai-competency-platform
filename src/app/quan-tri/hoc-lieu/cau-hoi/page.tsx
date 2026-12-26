import Link from "next/link";
import { ItemForm, type AdminItem } from "@/components/learn/admin-forms";
import type { MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { hasAnyRole, requireRole } from "@/lib/auth";
import { LEARN_EDITORS, LEARN_PUBLISHERS } from "@/lib/learn/types";
import { rpc } from "@/lib/rpc";
import { ItemList } from "./item-list";

const PURPOSES = ["DIAGNOSTIC", "PRACTICE", "SAMPLE"], STATUSES = ["DRAFT", "PUBLISHED", "RETIRED"];

export default async function Page({ searchParams }: { searchParams: Promise<{ purpose?: string; status?: string }> }) {
  const user = await requireRole(LEARN_EDITORS);
  const q = await searchParams;
  const purpose = PURPOSES.includes(q.purpose ?? "") ? q.purpose! : null, status = STATUSES.includes(q.status ?? "") ? q.status! : null;
  const [{ t }, { data, error }, admin] = await Promise.all([getT(), rpc<AdminItem[]>("app_learn_items", { p_purpose: purpose, p_status: status, p_module: null }), rpc<{ modules: { id: string; title_vi: string }[] }>("app_learn_admin")]);
  const modules = (admin.data?.modules ?? []).map((m) => ({ value: m.id, label: m.title_vi }));
  return (
    <div className="space-y-5">
      <Link href="/quan-tri/hoc-lieu" className="text-sm text-[var(--brand)]">← {t("ln.admNav")}</Link>
      <div><h1 className="text-2xl font-bold">{t("ln.admItems")}</h1><p className="mt-1 text-sm text-slate-600">{t("ln.admLead")} {t("ln.itNote")}</p></div>
      <form className="card flex flex-wrap items-center gap-3 text-sm">
        <select name="purpose" aria-label={t("ln.itPurpose")} defaultValue={purpose ?? ""} className="input !w-auto"><option value="">{t("ln.itAll")}</option>{PURPOSES.map((p) => <option key={p} value={p}>{t(`ln.i${p}` as MessageKey)}</option>)}</select>
        <select name="status" aria-label={t("pt.status")} defaultValue={status ?? ""} className="input !w-auto"><option value="">{t("ln.itAll")}</option>{STATUSES.map((p) => <option key={p} value={p}>{t(`ln.st${p}` as MessageKey)}</option>)}</select>
        <button className="btn">{t("ln.itFilter")}</button>
      </form>
      {error && <p className="card text-red-700">{error}</p>}
      <details className="card"><summary className="cursor-pointer font-semibold">{t("ln.itNew")}</summary><ItemForm modules={modules} /></details>
      <ItemList items={data ?? []} modules={modules} canPublish={hasAnyRole(user, LEARN_PUBLISHERS)} />
    </div>
  );
}
