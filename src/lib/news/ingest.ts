import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { publicClient } from "@/lib/supabase/public";
import { DAILY_LIMIT, MAX_AGE_DAYS, NEWS_SOURCES } from "./sources";
import { parseFeed, type FeedItem } from "./rss";

/** Model for daily news curation and translation (cheap, runs once a day on a few dozen headlines). */
export const NEWS_MODEL = "claude-sonnet-5-5";
export const TOPICS = ["AI_EDUCATION", "AI_RESEARCH", "AI_POLICY", "AI_SOCIETY", "SCIENCE"] as const;

/** Shortens text at a sentence (or word) boundary instead of mid-word. */
function clip(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const dot = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("? "), cut.lastIndexOf("! "));
  if (dot > max * 0.5) return cut.slice(0, dot + 1);
  const sp = cut.lastIndexOf(" ");
  return `${cut.slice(0, sp > 0 ? sp : max)}…`;
}

type Candidate = FeedItem & { source: string; topic: string };
type Prepared = {
  source_url: string; source_name: string; topic: string; image_url: string | null; published_at: string | null;
  title: Record<string, string>; summary: Record<string, string>;
};
export type IngestResult = { skipped: boolean; fetched: number; candidates: number; added: number; note: string };

async function fetchFeed(url: string): Promise<FeedItem[]> {
  const res = await fetch(url, {
    headers: { "user-agent": "AIVAC-News/1.0 (+https://thi.aivac.com.vn/tin-tuc)", accept: "application/rss+xml, application/xml, text/xml, */*" },
    signal: AbortSignal.timeout(15000), cache: "no-store",
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return parseFeed(await res.text());
}

const AI_WORDS = /\b(ai|artificial intelligence|machine learning|deep learning|neural|llm|language model|chatbot|robot|algorithm|generative|gemini|gpt|claude|automation|data science|computing)\b/i;

/** Without an AI key: newest AI-related items, English only (the page falls back to English). */
function pickWithoutAi(c: Candidate[]): Prepared[] {
  return c.filter((x) => AI_WORDS.test(`${x.title} ${x.description}`)).slice(0, DAILY_LIMIT).map((x) => ({
    source_url: x.link, source_name: x.source, topic: x.topic, image_url: x.image, published_at: x.published,
    title: { en: x.title }, summary: { en: clip(x.description, 420) },
  }));
}

const PROMPT = `You curate a daily international science news section for AIVAC Vietnam, an organisation that assesses and certifies AI competency (students, university students, teachers, civil servants, working professionals).
Below are recent headlines with their feed descriptions, numbered. Choose up to {limit} items that matter most to this audience: AI research breakthroughs, AI in education and skills, AI policy, standards and ethics, AI's effect on work and society, and notable science made possible by AI. Skip company marketing, product promotions, personnel announcements and duplicates of the same story.
For each chosen item write, using ONLY facts in the given title and description (do not add numbers, names or claims that are not there):
- title_vi: a natural Vietnamese headline; title_en: a clear English headline (may reuse the original)
- summary_vi and summary_en: 2–3 sentences in your own words saying what was found or announced and why it matters
- topic: one of AI_EDUCATION, AI_RESEARCH, AI_POLICY, AI_SOCIETY, SCIENCE
Return ONLY JSON: {"items":[{"n":<number>,"title_vi":"","title_en":"","summary_vi":"","summary_en":"","topic":""}]} ordered from most to least important.`;

async function pickWithAi(c: Candidate[]): Promise<Prepared[]> {
  const client = new Anthropic();
  const list = c.map((x, i) => `${i + 1}. [${x.source}] ${x.title}\n${x.description.slice(0, 600)}`).join("\n\n");
  const res = await client.messages.create({
    model: NEWS_MODEL, max_tokens: 8000,
    messages: [{ role: "user", content: `${PROMPT.replace("{limit}", String(DAILY_LIMIT))}\n\n${list}` }],
  });
  const text = res.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) throw new Error("AI_NO_JSON");
  const j = JSON.parse(m[0]) as { items?: { n: number; title_vi?: string; title_en?: string; summary_vi?: string; summary_en?: string; topic?: string }[] };
  const out: Prepared[] = [];
  for (const it of j.items ?? []) {
    const x = c[Number(it.n) - 1];
    if (!x || out.some((o) => o.source_url === x.link)) continue;
    const s = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
    out.push({
      source_url: x.link, source_name: x.source, image_url: x.image, published_at: x.published,
      topic: (TOPICS as readonly string[]).includes(String(it.topic)) ? String(it.topic) : x.topic,
      title: { vi: s(it.title_vi, 300) || x.title, en: s(it.title_en, 300) || x.title },
      summary: { vi: s(it.summary_vi, 1200), en: s(it.summary_en, 1200) || clip(x.description, 420) },
    });
    if (out.length >= DAILY_LIMIT) break;
  }
  return out;
}

/**
 * Daily run: read the feeds, drop items already stored, let the AI pick and translate the best few,
 * and store title + short summary + link to the original (never the full article).
 * trigger "manual" runs at once; "auto"/"cron" is skipped when a run happened in the last 20 hours.
 */
export async function runNewsIngest(trigger: "auto" | "cron" | "manual"): Promise<IngestResult> {
  const secret = process.env.NEWS_INGEST_SECRET ?? "";
  if (secret.length < 24) throw new Error("NEWS_INGEST_SECRET_MISSING");
  const db = publicClient();
  const begin = await db.rpc("app_news_ingest_begin", { p_secret: secret, p_trigger: trigger, p_min_hours: 20 });
  if (begin.error) throw new Error(begin.error.message);
  const b = begin.data as { run: string | null; skipped: boolean };
  if (b.skipped || !b.run) return { skipped: true, fetched: 0, candidates: 0, added: 0, note: "recent run exists" };

  const notes: string[] = [];
  const minTime = Date.now() - MAX_AGE_DAYS * 86400_000;
  const seen = new Set<string>();
  const all: Candidate[] = [];
  const feeds = await Promise.allSettled(NEWS_SOURCES.map((s) => fetchFeed(s.url).then((items) => ({ s, items }))));
  feeds.forEach((f, i) => {
    if (f.status === "rejected") { notes.push(`${NEWS_SOURCES[i].name}: ${String(f.reason).slice(0, 80)}`); return; }
    for (const it of f.value.items.slice(0, 25)) {
      if (seen.has(it.link)) continue;
      if (it.published && Date.parse(it.published) < minTime) continue;
      seen.add(it.link);
      all.push({ ...it, source: f.value.s.name, topic: f.value.s.topic });
    }
  });

  let fresh = all;
  if (all.length) {
    const known = await db.rpc("app_news_known_urls", { p_secret: secret, p_urls: all.map((x) => x.link) });
    if (known.error) throw new Error(known.error.message);
    const k = new Set((known.data as string[] | null) ?? []);
    fresh = all.filter((x) => !k.has(x.link));
  }
  fresh.sort((a, b) => Date.parse(b.published ?? "") - Date.parse(a.published ?? "") || 0);
  fresh = fresh.slice(0, 45);

  let prepared: Prepared[] = [];
  if (fresh.length) {
    if (process.env.ANTHROPIC_API_KEY) {
      try { prepared = await pickWithAi(fresh); }
      catch (e) { notes.push(`AI: ${String(e).slice(0, 120)}`); prepared = pickWithoutAi(fresh); }
    } else {
      notes.push("no ANTHROPIC_API_KEY: English only");
      prepared = pickWithoutAi(fresh);
    }
  }
  const ins = await db.rpc("app_news_ingest", {
    p_secret: secret, p_run: b.run, p_items: prepared, p_fetched: all.length, p_note: notes.join(" | ") || null,
  });
  if (ins.error) throw new Error(ins.error.message);
  return { skipped: false, fetched: all.length, candidates: fresh.length, added: Number(ins.data ?? 0), note: notes.join(" | ") };
}
