import Link from "next/link";
import { Badge, vnDate } from "@/components/fields";
import { getT } from "@/i18n/server";
import { rpc } from "@/lib/rpc";
import type { CenterCard } from "@/lib/partner/types";

export async function CenterList({ base }: { base: string }) {
  const [{ t }, { data, error }] = await Promise.all([getT(), rpc<CenterCard[]>("app_centers_admin")]);
  if (error) return <p className="card text-red-700">{error}</p>;
  if (!data?.length) return <p className="card text-sm text-slate-500">{t("pt.none")}</p>;
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {data.map((c) => {
        const need = c.checks.filter((x) => x.required);
        const rooms = c.rooms.filter((r) => r.is_active);
        return (
          <Link key={c.id} href={`${base}/${c.id}`} className="card lift block space-y-2 text-sm">
            <span className="flex flex-wrap items-center gap-2"><b className="text-base text-[var(--navy)]">{c.name}</b><Badge tone={c.is_active ? "good" : "warn"}>{t(c.is_active ? "pt.cOpen" : "pt.cClosed")}</Badge></span>
            <span className="block text-slate-500">{c.owner_name ? t("pt.cOwner", { name: c.owner_name }) : t("pt.cOwn")}</span>
            <span className="block">{t("pt.rooms")}: {rooms.length} · {t("pt.rCap")}: {rooms.reduce((n, r) => n + r.capacity, 0)} · {t("pt.proctors")}: {c.proctors.filter((p) => p.is_active).length}</span>
            <span className="block">{t("pt.readyCount", { done: need.filter((x) => x.result === "PASS" || (x.code === "CHILD_SAFETY" && x.result === "NA")).length, all: need.length })} · {c.signoff ? `${t("pt.signUntil")} ${vnDate(c.signoff.valid_until)}` : t("pt.notSigned")}</span>
          </Link>
        );
      })}
    </div>
  );
}

export async function findCenter(id: string) {
  const { data } = await rpc<CenterCard[]>("app_centers_admin");
  return data?.find((c) => c.id === id) ?? null;
}
