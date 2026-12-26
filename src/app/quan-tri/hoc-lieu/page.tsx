import Link from "next/link";
import { Badge } from "@/components/fields";
import { ModuleForm, PackageUpload, PathForm, StatusBadge, StatusButtons, type AdminPath } from "@/components/learn/admin-forms";
import { PackageFrame } from "@/components/learn/package-frame";
import type { MessageKey } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { hasAnyRole, requireRole } from "@/lib/auth";
import { LEARN_EDITORS, LEARN_PUBLISHERS, MODULE_EDITORS, type Status } from "@/lib/learn/types";
import { rpc } from "@/lib/rpc";

type Data = {
  modules: { id: string; code: string; title_vi: string; domains: string[]; frameworks: string[]; status: Status; lessons: number; drafts: number; practice: number }[];
  paths: AdminPath[]; items: { purpose: string; status: Status; n: number }[];
};
type Pkg = { id: string; title: string; kind: string; status: Status; mine: boolean; file_count: number; byte_count: number; learners: number; completed: number };

export default async function Page() {
  const user = await requireRole(LEARN_EDITORS);
  const [{ t }, { data, error }, packages] = await Promise.all([getT(), rpc<Data>("app_learn_admin"), rpc<Pkg[]>("app_learn_packages")]);
  if (!data) return <p className="card text-red-700">{error}</p>;
  const canPublish = hasAnyRole(user, LEARN_PUBLISHERS), canModule = hasAnyRole(user, MODULE_EDITORS);
  const options = data.modules.map((m) => ({ value: m.id, label: m.title_vi }));
  return (
    <div className="space-y-5">
      <div><h1 className="text-2xl font-bold">{t("ln.admTitle")}</h1><p className="mt-1 text-sm text-slate-600">{t("ln.admLead")}</p></div>
      <Link href="/quan-tri/hoc-lieu/cau-hoi" className="card lift block"><b className="text-[var(--navy)]">{t("ln.admItems")}</b><span className="mt-2 flex flex-wrap gap-2">{data.items.map((i) => <Badge key={i.purpose + i.status} tone={i.status === "PUBLISHED" ? "good" : "warn"}>{t(`ln.i${i.purpose}` as MessageKey)}, {t(`ln.st${i.status}`)}: {i.n}</Badge>)}</span></Link>
      <section className="card space-y-3">
        <h2 className="font-semibold">{t("ln.modules")}</h2>
        <ul className="divide-y divide-slate-100 text-sm">{data.modules.map((m) => (
          <li key={m.id} className="flex flex-wrap items-center gap-2 py-2.5"><Link className="font-semibold text-[var(--brand)] hover:underline" href={`/quan-tri/hoc-lieu/${m.id}`}>{m.title_vi}</Link><StatusBadge s={m.status} />
            <span className="text-slate-500">{m.domains.join(", ")} · {m.frameworks.join(", ")} · {t("ln.lessons", { n: m.lessons })} · {t("ln.practiceN", { n: m.practice })}</span>{m.drafts > 0 && <Badge tone="warn">{t("ln.draftsN", { n: m.drafts })}</Badge>}</li>
        ))}</ul>
        {canModule && <details><summary className="cursor-pointer text-sm font-semibold text-[var(--brand)]">{t("ln.modNew")}</summary><ModuleForm /></details>}
      </section>
      <section className="card space-y-3">
        <h2 className="font-semibold">{t("ln.paths")}</h2>
        {data.paths.map((p) => (
          <details key={p.id} className="rounded-lg border border-slate-200 p-3 text-sm"><summary className="cursor-pointer"><b>{p.name_vi}</b> <Badge>{p.framework_code}</Badge> <StatusBadge s={p.status} /> <span className="text-slate-500">{t("ln.paEnrolled", { n: p.enrolled })}</span></summary>
            <ol className="my-3 list-decimal pl-5">{p.module_ids.map((id) => <li key={id}>{options.find((o) => o.value === id)?.label}</li>)}</ol>
            {canPublish && <StatusButtons kind="PATH" id={p.id} status={p.status} mine={p.mine} />}<PathForm p={p} modules={options} /></details>
        ))}
        <details><summary className="cursor-pointer text-sm font-semibold text-[var(--brand)]">{t("ln.paNew")}</summary><PathForm modules={options} /></details>
      </section>
      <section className="card space-y-3">
        <h2 className="font-semibold">{t("ln.admPkgs")}</h2>
        {packages.data?.map((p) => (
          <details key={p.id} className="rounded-lg border border-slate-200 p-3 text-sm"><summary className="cursor-pointer"><b>{p.title}</b> <StatusBadge s={p.status} /> <span className="text-slate-500">{t("ln.pkInfo", { kind: p.kind, n: p.file_count, mb: (p.byte_count / 1048576).toFixed(1), l: p.learners, c: p.completed })}</span></summary>
            <div className="mt-3 space-y-3">{canPublish && <StatusButtons kind="PACKAGE" id={p.id} status={p.status} mine={p.mine} />}<PackageFrame pkg={p.id} /></div></details>
        ))}
        <PackageUpload />
      </section>
    </div>
  );
}
