import Link from "next/link";
import { getT } from "@/i18n/server";
import { pick, type ModuleCard } from "@/lib/learn/types";

export async function ModuleLink({ m }: { m: ModuleCard }) {
  const { t, locale } = await getT();
  return (
    <Link href={`/hoc-tap/mo-dun/${m.id}`} className="card lift flex h-full flex-col gap-2 !p-4 text-sm">
      <b className="text-[var(--navy)]">{pick(locale, m.title_vi, m.title_en)}</b>
      <span className="text-slate-500">{[m.domains.join(", "), t("ln.lessons", { n: m.lessons }), m.practice > 0 && t("ln.practiceN", { n: m.practice })].filter(Boolean).join(" · ")}</span>
      <span className="mt-auto block"><span className="block h-1.5 overflow-hidden rounded-full bg-slate-100"><span className="block h-full bg-[var(--blue)]" style={{ width: `${m.progress}%` }} /></span><span className="mt-1 block text-xs text-slate-500">{t("ln.progress", { n: m.progress })}</span></span>
    </Link>
  );
}
