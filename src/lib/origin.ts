import "server-only";
import { headers } from "next/headers";

/** Public origin of this request (https://thi.aivac.com.vn behind Railway's proxy). */
export async function requestOrigin() {
  if (process.env.PUBLIC_APP_URL) return process.env.PUBLIC_APP_URL.replace(/\/$/, "");
  const h = await headers();
  return `${h.get("x-forwarded-proto") ?? "https"}://${h.get("x-forwarded-host") ?? h.get("host")}`;
}

export const safeNext = (next: unknown) => {
  const n = String(next ?? "");
  return n.startsWith("/") && !n.startsWith("//") ? n : "";
};
