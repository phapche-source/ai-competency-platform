"use server";
import { headers } from "next/headers";
import { rpc } from "@/lib/rpc";

type Launch = { token: string; title: string; kind: string; entry: string; activity_id: string; registration: string };

/** Address of an interactive package for this person, valid for six hours. */
export async function launchAction(lesson: string | null, pkg: string | null): Promise<{ url?: string; title?: string; error?: string }> {
  const { data: l, error } = await rpc<Launch>("app_pkg_launch", { p_lesson: lesson, p_package: pkg });
  if (error || !l) return { error: error ?? undefined };
  const root = `/goi-hoc/${l.token}/`;
  const [path, query = ""] = l.entry.split("?");
  const q = new URLSearchParams(query);
  if (l.kind === "CMI5" || l.kind === "XAPI") {
    const h = await headers();
    const origin = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("x-forwarded-host") ?? h.get("host")}`;
    q.set("endpoint", `${origin}${root}__xapi/`);
    q.set("actor", JSON.stringify({ objectType: "Agent", account: { homePage: origin, name: "learner" } }));
    q.set("activityId", l.activity_id);
    q.set("registration", l.registration);
    if (l.kind === "CMI5") q.set("fetch", `${origin}${root}__fetch`); else q.set("auth", "Basic bGVhcm5lcjo=");
  }
  const s = q.toString();
  return { url: root + path.split("/").map(encodeURIComponent).join("/") + (s ? `?${s}` : ""), title: l.title };
}
