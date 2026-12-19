/** Minimal RSS 2.0 / RDF / Atom reader (no dependency). Returns plain-text fields only. */
export type FeedItem = { title: string; link: string; description: string; published: string | null; image: string | null };

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

export function decode(s: string): string {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTITIES[n.toLowerCase()] ?? m);
}

export function stripHtml(s: string): string {
  return decode(decode(s).replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
}

function tag(block: string, name: string): string | null {
  const m = block.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, "i"));
  return m ? m[1] : null;
}

function attr(block: string, name: string, a: string): string | null {
  const m = block.match(new RegExp(`<${name}\\s[^>]*${a}=["']([^"']+)["']`, "i"));
  return m ? decode(m[1]) : null;
}

export function parseFeed(xml: string): FeedItem[] {
  const blocks = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) ?? xml.match(/<entry[\s>][\s\S]*?<\/entry>/gi) ?? [];
  const out: FeedItem[] = [];
  for (const b of blocks) {
    const title = stripHtml(tag(b, "title") ?? "");
    let link = stripHtml(tag(b, "link") ?? "");
    if (!link) link = attr(b, "link", "href") ?? "";
    if (!link) link = stripHtml(tag(b, "guid") ?? "");
    if (!link && /rdf:about=/.test(b)) link = attr(b, "item", "rdf:about") ?? "";
    const description = stripHtml(tag(b, "description") ?? tag(b, "summary") ?? tag(b, "content:encoded") ?? tag(b, "content") ?? "").slice(0, 1200);
    const date = stripHtml(tag(b, "pubDate") ?? tag(b, "dc:date") ?? tag(b, "published") ?? tag(b, "updated") ?? "");
    const t = date ? Date.parse(date) : NaN;
    const image = attr(b, "media:content", "url") ?? attr(b, "media:thumbnail", "url") ?? attr(b, "enclosure", "url");
    if (!title || !/^https?:\/\//.test(link)) continue;
    out.push({
      title: title.slice(0, 300), link: link.replace(/^http:\/\//, "https://"), description,
      published: Number.isFinite(t) ? new Date(t).toISOString() : null,
      image: image && /^https:\/\//.test(image) ? image : null,
    });
  }
  return out;
}
