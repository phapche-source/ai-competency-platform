import Link from "next/link";
import { notFound } from "next/navigation";
import { LessonForm, ModuleForm, StatusBadge, StatusButtons, type AdminLesson, type AdminModule } from "@/components/learn/admin-forms";
import { Md } from "@/components/learn/md";
import { getT } from "@/i18n/server";
import { hasAnyRole, requireRole } from "@/lib/auth";
import { LEARN_EDITORS, LEARN_PUBLISHERS, MODULE_EDITORS } from "@/lib/learn/types";
import { rpc } from "@/lib/rpc";
import { UUID } from "@/lib/rpc-error";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireRole(LEARN_EDITORS);
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const [{ t }, { data }, packages] = await Promise.all([getT(), rpc<{ module: AdminModule; lessons: AdminLesson[] }>("app_learn_admin_module", { p_id: id }), rpc<{ id: string; title: string; status: string }[]>("app_learn_packages")]);
  if (!data) notFound();
  const canPublish = hasAnyRole(user, LEARN_PUBLISHERS), canModule = hasAnyRole(user, MODULE_EDITORS);
  const pk = (packages.data ?? []).filter((p) => p.status !== "RETIRED").map((p) => ({ value: p.id, label: p.title }));
  return (
    <div className="space-y-5">
      <Link href="/quan-tri/hoc-lieu" className="text-sm text-[var(--brand)]">← {t("ln.admNav")}</Link>
      <div className="flex flex-wrap items-center gap-3"><h1 className="text-2xl font-bold">{data.module.title_vi}</h1><StatusBadge s={data.module.status} /></div>
      {canModule && <details className="card"><summary className="cursor-pointer font-semibold">{data.module.module_code}</summary><div className="mt-3"><StatusButtons kind="MODULE" id={id} status={data.module.status} /></div><ModuleForm m={data.module} /></details>}
      {data.lessons.map((l) => (
        <section key={l.id} className="card space-y-4">
          <div className="flex flex-wrap items-center gap-2"><h2 className="font-semibold">{l.position}. {l.title_vi}</h2><StatusBadge s={l.status} /></div>
          {canPublish && <StatusButtons kind="LESSON" id={l.id} status={l.status} mine={l.mine} />}
          <details className="text-sm"><summary className="cursor-pointer text-[var(--brand)]">{t("ln.preview")}</summary><div className="mt-3 grid gap-6 md:grid-cols-2"><Md text={l.body_vi ?? ""} /><Md text={l.body_en ?? ""} /></div></details>
          <details className="text-sm"><summary className="cursor-pointer text-[var(--brand)]">{t("ln.pfEdit")}</summary><LessonForm module={id} l={l} packages={pk} /></details>
        </section>
      ))}
      <details className="card"><summary className="cursor-pointer font-semibold text-[var(--brand)]">{t("ln.lsNew")}</summary><LessonForm key={data.lessons.length} module={id} packages={pk} /></details>
    </div>
  );
}
