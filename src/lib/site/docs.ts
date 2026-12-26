import type { Locale } from "@/i18n/config";
import { rpc } from "@/lib/rpc";

export const DOC_KINDS = ["SPEC", "SAMPLE_TASK", "HANDBOOK", "REGULATION", "FAQ"] as const;
export type DocKind = (typeof DOC_KINDS)[number];
export type PublicDoc = { kind: DocKind; slug: string; framework_code: string | null; title_vi: string; title_en: string | null; body_vi: string; body_en: string | null; version: number; published_at: string };
export type Sample = { id: string; domain: string; stem_vi: string; stem_en: string | null; options: { key: string; vi: string; en?: string }[]; answer_key: string; explain_vi: string | null; explain_en: string | null };
export type Spec = { items: number; minutes: number; domains: { domain: string; n: number }[] | null; bands: { min: number; level: string }[] | null; levels: { level: string; duration: string | null; pass: number | null }[] | null };
export type DocRow = { id: string; kind: DocKind; slug: string; framework_code: string | null; title_vi: string; has_en: boolean; state: "DRAFT" | "LIVE" | "RETIRED"; dirty: boolean; live_version: number | null; updated_at: string; updated_by: string | null };
export type DocFull = Omit<PublicDoc, "version" | "published_at"> & { id: string; sort: number; state: DocRow["state"]; dirty: boolean; live_version: number | null; updated_by: string | null; can_publish: boolean; publisher: boolean; versions: { version: number; at: string; by: string | null; note: string | null }[] };
export const SITE_EDITORS = ["PRODUCT_OWNER", "EXAM_OPS", "FRAMEWORK_OWNER", "EXAM_BOARD", "LOCALIZATION_REVIEWER"];

/** The public page of each kind. */
export const publicHref = (d: { kind: DocKind; slug: string; framework_code: string | null }) =>
  d.kind === "SPEC" ? `/thong-tin-thi/${(d.framework_code ?? "").toLowerCase()}` : { SAMPLE_TASK: "/de-mau", HANDBOOK: "/so-tay-thi-sinh", REGULATION: "/quy-che-thi", FAQ: `/cau-hoi-thuong-gap#${d.slug}` }[d.kind];

export const publicDocs = async (kind: DocKind, framework?: string) => (await rpc<PublicDoc[]>("app_public_docs", { p_kind: kind, p_framework: framework ?? null })).data ?? [];
/** Vietnamese for Vietnamese, English for every other language, Vietnamese when there is no English. */
export const inLang = (locale: Locale, vi: string, en: string | null | undefined) => (locale === "vi" ? vi : en?.trim() || vi);
