"use server";
import { revalidatePath } from "next/cache";
import { forget } from "@/lib/ttl-cache";
import { requireRole } from "@/lib/auth";
import { createUserClient } from "@/lib/supabase/server";
import { runNewsIngest, type IngestResult } from "@/lib/news/ingest";

const EDITORS = ["PRODUCT_OWNER", "TECH_LEAD"];

export async function runNowAction(): Promise<{ result?: IngestResult; error?: string }> {
  await requireRole(EDITORS);
  try {
    const result = await runNewsIngest("manual");
    revalidatePath("/quan-tri/tin-tuc");
  forget("news:");
    return { result };
  } catch (e) {
    return { error: String(e instanceof Error ? e.message : e).slice(0, 300) };
  }
}

export async function setStatusAction(id: string, status: "PUBLISHED" | "HIDDEN", pinned: boolean | null): Promise<{ error?: string }> {
  await requireRole(EDITORS);
  const db = await createUserClient();
  const { error } = await db.rpc("app_news_set_status", { p_id: id, p_status: status, p_pinned: pinned });
  revalidatePath("/quan-tri/tin-tuc");
  forget("news:");
  return error ? { error: error.message } : {};
}

export type NewsForm = {
  id: string | null; titleVi: string; titleEn: string; sumVi: string; sumEn: string; bodyVi: string; bodyEn: string;
  image: string; status: "DRAFT" | "PUBLISHED" | "HIDDEN"; pinned: boolean;
};

export async function saveNewsAction(f: NewsForm): Promise<{ id?: string; error?: string }> {
  await requireRole(EDITORS);
  const bi = (vi: string, en: string) => Object.fromEntries(Object.entries({ vi: vi.trim(), en: en.trim() }).filter(([, v]) => v));
  const db = await createUserClient();
  const { data, error } = await db.rpc("app_news_save", {
    p_id: f.id, p_title: bi(f.titleVi, f.titleEn), p_summary: bi(f.sumVi, f.sumEn), p_body: bi(f.bodyVi, f.bodyEn),
    p_status: f.status, p_pinned: f.pinned, p_image_url: f.image.trim() || null, p_published_at: null,
  });
  if (error) return { error: error.message };
  revalidatePath("/quan-tri/tin-tuc");
  forget("news:");
  revalidatePath("/tin-tuc");
  return { id: data as string };
}
