import { hasAnyRole, requireRole, STAFF_ROLES } from "@/lib/auth";
import { pickLang } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { readRpc } from "@/lib/admin-rpc";
import { readContent, type Lang2 } from "@/lib/bank/content";
import { loadFramework } from "@/lib/framework";
import { createUserClient } from "@/lib/supabase/server";
import type { Draft } from "../actions";
import { Composer } from "./composer";

type Open = { id: string; code: string; type: string; f: string; c: string; l: number; d: string | null; cognitive: string | null; seconds: number | null; stimulus: string | null; license: string | null; note: string | null; stage: string | null; status: string; revision: number; stem: unknown; options: unknown; key: unknown; rationale: unknown; editable: boolean };

export default async function ComposePage({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const user = await requireRole(STAFF_ROLES);
  const [{ code }, { t, locale }, fw, media, supabase] = await Promise.all([searchParams, getT(), loadFramework(), readRpc<{ code: string; title: string; kind: string; file_path: string | null; status: string }[]>("app_stimulus_list"), createUserClient()]);
  const open = code ? await readRpc<Open>("app_item_open", { p_code: code }) : null;
  if (open?.error !== undefined) return <p className="card text-red-700">{open.error}</p>;
  const o = open?.data, both = (x: Lang2 | null | undefined) => ({ vi: x?.vi ?? "", en: x?.en ?? "" });
  const content = o ? readContent(o) : null;
  const canAdd = hasAnyRole(user, ["ITEM_AUTHOR", "PRODUCT_OWNER", "PSYCHOMETRIC_LEAD"]);
  const initial: Draft = o && content
    ? { id: o.id, revision: o.revision, type: o.type, f: o.f, c: o.c, l: o.l, d: o.d ?? "", cognitive: o.cognitive ?? "", seconds: String(o.seconds ?? ""), stage: o.stage ?? "", stimulus: o.stimulus ?? "", license: o.license ?? "", note: o.note ?? "", stem: both(content.stem), options: content.options, key: content.key, rationale: both(content.rationale) }
    : { id: null, revision: null, type: "mcq", f: "F2", c: fw.competencies[0]?.code ?? "D1.1", l: 1, d: "MEDIUM", cognitive: "", seconds: "60", stage: "", stimulus: "", license: "AIVAC", note: "", stem: both(null), options: null, key: {}, rationale: both(null) };
  const images = (media.data ?? []).filter((m) => m.kind === "IMAGE" && m.file_path && m.status !== "RETIRED");
  const signed = images.length ? (await supabase.storage.from("bank-media").createSignedUrls(images.map((m) => m.file_path!), 3600)).data ?? [] : [];
  return (
    <div className="space-y-5">
      <div className="max-w-3xl"><h1 className="text-2xl font-bold">{o ? o.code : t("acad.bk.compose")}</h1><p className="mt-1 text-sm text-slate-600">{t("acad.bk.composeLead")}</p></div>
      <Composer key={o ? `${o.id}-${o.revision}` : "new"} initial={initial} editable={o ? o.editable : canAdd} competencies={fw.competencies.map((c) => ({ value: c.code, label: `${c.code} ${pickLang(c.name, locale)}` }))}
        stimuli={(media.data ?? []).filter((m) => m.status !== "RETIRED").map((m) => ({ code: m.code, title: m.title, kind: m.kind, url: signed.find((s) => s.path === m.file_path)?.signedUrl ?? null }))} />
    </div>
  );
}
