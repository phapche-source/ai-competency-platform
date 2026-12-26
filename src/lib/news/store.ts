import "server-only";
import { publicClient } from "@/lib/supabase/public";
import { ttlCache } from "@/lib/ttl-cache";

export type Bi = Record<string, string>;
export type NewsItem = {
  id: string; kind: "AIVAC" | "INTERNATIONAL"; status: string; pinned: boolean; title: Bi; summary: Bi; body?: Bi;
  topic: string | null; source_name: string | null; source_url: string | null; image_url: string | null; published_at: string;
};

export async function listNews(kind: "AIVAC" | "INTERNATIONAL" | null, limit = 20, offset = 0) {
  try {
    const d = await ttlCache(`news:${kind}:${limit}:${offset}`, 60_000, async () => {
      const { data, error } = await publicClient().rpc("app_news_list", { p_kind: kind, p_limit: limit, p_offset: offset });
      if (error) throw new Error(error.message);
      return data as { total: number; items: NewsItem[] };
    });
    return { total: d.total, items: d.items, error: null };
  } catch (e) {
    return { total: 0, items: [] as NewsItem[], error: e instanceof Error ? e.message : String(e) };
  }
}

export async function getNews(id: string): Promise<NewsItem | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data } = await publicClient().rpc("app_news_get", { p_id: id });
  return (data as NewsItem | null) ?? null;
}
