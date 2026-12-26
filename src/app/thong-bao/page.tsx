import Link from "next/link";
import { redirect } from "next/navigation";
import { getT } from "@/i18n/server";
import { getSessionUser } from "@/lib/auth";
import { rpcError } from "@/lib/rpc-error";
import { createUserClient } from "@/lib/supabase/server";
import { whenVn } from "@/lib/when";
import { readAction } from "./actions";

type Notice = { id: string; kind: string; text_vi: string; text_en: string; link: string | null; created_at: string; read_at: string | null };

export async function generateMetadata() {
  return { title: `${(await getT()).t("nt.nav")} · V-THRIVE` };
}

export default async function Page({ searchParams }: { searchParams: Promise<{ before?: string }> }) {
  if (!(await getSessionUser())) redirect("/dang-nhap?next=/thong-bao");
  const [{ before }, { t, locale }, supabase] = await Promise.all([searchParams, getT(), createUserClient()]);
  const { data, error } = await supabase.rpc("app_notifications", { p_before: before && !Number.isNaN(Date.parse(before)) ? before : null });
  if (error) return <p className="card text-red-700">{rpcError(t, error)}</p>;
  const rows = data as Notice[];
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{t("nt.nav")}</h1>
        {rows.some((n) => !n.read_at) && <form action={readAction}><button className="btn-ghost">{t("nt.readAll")}</button></form>}
      </div>
      {!rows.length ? <p className="card text-slate-600">{t("nt.none")}</p> : (
        <ul className="card divide-y divide-slate-100 p-0 sm:p-0">
          {rows.map((n) => (
            <li key={n.id}>
              <form action={readAction}>
                <input type="hidden" name="id" value={n.id} /><input type="hidden" name="link" value={n.link ?? ""} />
                <button className="flex w-full items-start gap-3 px-5 py-4 text-left transition hover:bg-slate-50">
                  <span aria-hidden className={`mt-2 h-2 w-2 shrink-0 rounded-full ${n.read_at ? "bg-transparent" : "bg-[var(--blue)]"}`} />
                  <span><span className={n.read_at ? "text-slate-600" : "font-semibold"}>{locale === "vi" ? n.text_vi : n.text_en}</span>{!n.read_at && <span className="sr-only"> ({t("nt.new")})</span>}<span className="block text-xs text-slate-500">{whenVn(n.created_at, locale)}</span></span>
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}
      {rows.length === 50 && <Link className="underline" href={`?before=${encodeURIComponent(rows[49].created_at)}`}>{t("nt.older")}</Link>}
    </div>
  );
}
