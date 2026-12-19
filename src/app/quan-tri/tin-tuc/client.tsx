"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useT } from "@/i18n/client";
import type { NewsItem } from "@/lib/news/store";
import { runNowAction, saveNewsAction, setStatusAction, type NewsForm } from "./actions";

export function RunNow() {
  const { t } = useT();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <div className="flex items-center gap-3">
      <button className="btn" disabled={pending} onClick={() => start(async () => {
        const r = await runNowAction();
        if (r.error) setMsg(r.error);
        else if (r.result?.skipped) setMsg(t("news.admRunSkipped"));
        else if (r.result) setMsg(t("news.admRunDone", { fetched: r.result.fetched, candidates: r.result.candidates, added: r.result.added }));
      })}>{pending ? "…" : t("news.admRunNow")}</button>
      {msg && <span className="text-sm">{msg}</span>}
    </div>
  );
}

export function RowActions({ id, status, pinned, editable }: { id: string; status: string; pinned: boolean; editable: boolean }) {
  const { t } = useT();
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  const act = (s: "PUBLISHED" | "HIDDEN", p: boolean | null) => start(async () => { const r = await setStatusAction(id, s, p); setErr(r.error ?? null); });
  const live = status === "PUBLISHED";
  return (
    <span className="flex gap-2 text-xs">
      <button className="text-[var(--brand)] disabled:opacity-50" disabled={pending} onClick={() => act(live ? "HIDDEN" : "PUBLISHED", null)}>{live ? t("news.admHide") : t("news.admShow")}</button>
      <button className="text-[var(--brand)] disabled:opacity-50" disabled={pending} onClick={() => act(live ? "PUBLISHED" : "HIDDEN", !pinned)}>{pinned ? t("news.admUnpin") : t("news.admPin")}</button>
      {editable && <Link className="text-[var(--brand)]" href={`/quan-tri/tin-tuc?sua=${id}`}>{t("news.admEdit")}</Link>}
      {err && <span className="text-red-600">{err}</span>}
    </span>
  );
}

export function NewsEditor({ item }: { item: NewsItem | null }) {
  const { t } = useT();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const [f, setF] = useState<NewsForm>({
    id: item?.id ?? null,
    titleVi: item?.title.vi ?? "", titleEn: item?.title.en ?? "",
    sumVi: item?.summary.vi ?? "", sumEn: item?.summary.en ?? "",
    bodyVi: item?.body?.vi ?? "", bodyEn: item?.body?.en ?? "",
    image: item?.image_url ?? "", status: (item?.status as NewsForm["status"]) ?? "PUBLISHED", pinned: item?.pinned ?? false,
  });
  const field = (k: keyof NewsForm, label: string, rows = 0) => (
    <label className="block space-y-1 text-sm">
      <span className="font-medium">{label}</span>
      {rows ? (
        <textarea className="input" rows={rows} value={String(f[k] ?? "")} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
      ) : (
        <input className="input" value={String(f[k] ?? "")} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
      )}
    </label>
  );
  return (
    <form className="card space-y-3" onSubmit={(e) => {
      e.preventDefault();
      start(async () => {
        const r = await saveNewsAction(f);
        if (r.error) { setMsg(r.error); return; }
        setMsg(t("news.fSaved"));
        router.push("/quan-tri/tin-tuc");
      });
    }}>
      <div className="grid gap-3 md:grid-cols-2">
        {field("titleVi", t("news.fTitleVi"))}
        {field("titleEn", t("news.fTitleEn"))}
        {field("sumVi", t("news.fSumVi"), 3)}
        {field("sumEn", t("news.fSumEn"), 3)}
        {field("bodyVi", t("news.fBodyVi"), 10)}
        {field("bodyEn", t("news.fBodyEn"), 10)}
      </div>
      <p className="text-xs text-slate-500">{t("news.fBodyHint")}</p>
      {field("image", t("news.fImage"))}
      <div className="flex flex-wrap items-center gap-4 text-sm">
        <label className="flex items-center gap-2">
          <span>{t("news.fStatus")}</span>
          <select className="input w-auto" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value as NewsForm["status"] })}>
            {(["PUBLISHED", "DRAFT", "HIDDEN"] as const).map((s) => <option key={s} value={s}>{t(`news.st.${s}`)}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={f.pinned} onChange={(e) => setF({ ...f, pinned: e.target.checked })} />
          {t("news.fPinned")}
        </label>
        <button className="btn" disabled={pending}>{pending ? "…" : t("news.fSave")}</button>
        {msg && <span>{msg}</span>}
      </div>
    </form>
  );
}
