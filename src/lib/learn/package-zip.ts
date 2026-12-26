import "server-only";
import JSZip from "jszip";

const MIME: Record<string, string> = {
  html: "text/html; charset=utf-8", htm: "text/html; charset=utf-8", js: "text/javascript; charset=utf-8", mjs: "text/javascript; charset=utf-8", css: "text/css; charset=utf-8", json: "application/json", xml: "text/xml; charset=utf-8", txt: "text/plain; charset=utf-8",
  png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", svg: "image/svg+xml", webp: "image/webp", ico: "image/x-icon", mp3: "audio/mpeg", m4a: "audio/mp4", ogg: "audio/ogg", wav: "audio/wav", mp4: "video/mp4", webm: "video/webm",
  woff: "font/woff", woff2: "font/woff2", ttf: "font/ttf", otf: "font/otf", pdf: "application/pdf", vtt: "text/vtt", swf: "application/octet-stream",
};
const MAX_FILES = 300, MAX_FILE = 3 * 1024 * 1024, MAX_ALL = 20 * 1024 * 1024;
export type Package = { kind: "SCORM12" | "SCORM2004" | "CMI5" | "XAPI"; entry: string; activityId: string; files: { path: string; mime: string; body: Buffer }[] };

const text = (s: string) => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").trim();
const attr = (tag: string, name: string) => { const m = tag.match(new RegExp(`(?:^|\\s)(?:[\\w-]+:)?${name}\\s*=\\s*("([^"]*)"|'([^']*)')`, "i")); return m ? text(m[2] ?? m[3]) : ""; };

/** Reads the manifest of a SCORM, cmi5 or xAPI (tincan) package to find where it starts. */
function manifest(xml: string, name: string): Omit<Package, "files"> | null {
  if (name === "cmi5.xml") {
    const au = xml.match(/<(?:\w+:)?au\s[^>]*>[\s\S]*?<\/(?:\w+:)?au>/i)?.[0] ?? "";
    const url = au.match(/<(?:\w+:)?url[^>]*>([\s\S]*?)<\//i)?.[1];
    return url ? { kind: "CMI5", entry: text(url), activityId: attr(au.slice(0, au.indexOf(">")), "id") } : null;
  }
  if (name === "tincan.xml") {
    const a = xml.match(/<activity\s[\s\S]*?<\/activity>/gi)?.find((x) => /<launch/i.test(x)) ?? "";
    const url = a.match(/<launch[^>]*>([\s\S]*?)<\//i)?.[1];
    return url ? { kind: "XAPI", entry: text(url), activityId: attr(a.slice(0, a.indexOf(">")), "id") } : null;
  }
  const resources = xml.match(/<(?:\w+:)?resource\s[^>]*>/gi) ?? [];
  // The organisation's first item names the page to open; a package without one starts at its first lesson page.
  const ref = attr(xml.match(/<(?:\w+:)?item\s[^>]*identifierref[^>]*>/i)?.[0] ?? "", "identifierref");
  const r = resources.find((x) => ref && attr(x, "identifier") === ref && attr(x, "href")) ?? resources.find((x) => /scormtype\s*=\s*["']sco/i.test(x) && attr(x, "href")) ?? resources.find((x) => attr(x, "href"));
  if (!r) return null;
  const base = attr(xml.match(/<(?:\w+:)?resources\s[^>]*>/i)?.[0] ?? "", "base") + attr(r, "base");
  const v = xml.match(/<(?:\w+:)?schemaversion[^>]*>([\s\S]*?)<\//i)?.[1] ?? "";
  return { kind: /1\.2/.test(v) || (!v && /adlcp_rootv1p2/i.test(xml)) ? "SCORM12" : "SCORM2004", entry: base + attr(r, "href"), activityId: attr(xml.match(/<(?:\w+:)?manifest\s[^>]*>/i)?.[0] ?? "", "identifier") };
}

/** Package contents, "TOO_BIG", or null when it is not a package we can run. */
export async function readPackage(data: ArrayBuffer): Promise<Package | "TOO_BIG" | null> {
  const zip = await JSZip.loadAsync(data).catch(() => null);
  if (!zip) return null;
  const entries = Object.values(zip.files).filter((f) => !f.dir && !/(^|\/)(__MACOSX|\.DS_Store|\.git)/.test(f.name));
  // Declared sizes first, so a zip bomb is refused before it is unpacked.
  const declared = entries.map((f) => (f as unknown as { _data?: { uncompressedSize?: number } })._data?.uncompressedSize ?? 0);
  if (entries.length > MAX_FILES || declared.some((n) => n > MAX_FILE) || declared.reduce((a, b) => a + b, 0) > MAX_ALL) return "TOO_BIG";
  const name = ["cmi5.xml", "imsmanifest.xml", "tincan.xml"].find((n) => zip.file(n));
  if (!name) return null;
  const head = manifest(await zip.file(name)!.async("string"), name);
  if (!head || /^[a-z]+:|^\/|\.\./i.test(head.entry)) return null;
  const files: Package["files"] = [];
  let total = 0;
  for (const f of entries) {
    if (f.name.startsWith("/") || f.name.split("/").includes("..")) return null;
    const body = await f.async("nodebuffer");
    total += body.length;
    if (body.length > MAX_FILE || total > MAX_ALL) return "TOO_BIG";
    files.push({ path: f.name, mime: MIME[f.name.split(".").pop()!.toLowerCase()] ?? "application/octet-stream", body });
  }
  const start = decodeURIComponent(head.entry.split("?")[0]);
  return files.some((f) => f.path === start) ? { ...head, files } : null;
}
