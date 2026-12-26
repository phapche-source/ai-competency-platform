import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { contentLang, dateLocale } from "@/i18n/config";
import { getT } from "@/i18n/server";
import { getSessionUser } from "@/lib/auth";
import { createUserClient } from "@/lib/supabase/server";
import type { Me } from "./types";

/** Reads with a nacato_* function; a fault is shown by the page's error boundary. */
export async function readNacat<T>(fn: string, args: Record<string, unknown> = {}): Promise<T | null> {
  const supabase = await createUserClient();
  const { data, error } = await supabase.rpc(`nacato_${fn}`, args);
  if (error) throw new Error(error.message);
  return data as T | null;
}

/** The signed-in person's place in NACAT-O. Sends visitors to the sign-in page. */
export const nacatMe = cache(async (path: string): Promise<Me | null> => {
  if (!(await getSessionUser())) redirect(`/dang-nhap?next=${encodeURIComponent(path)}`);
  return readNacat<Me>("me");
});

/** Text in the reader's language from *_vi / *_en pairs, and dates in Vietnam time. */
export async function nacatText() {
  const { t, locale } = await getT();
  const vi = contentLang(locale) === "vi";
  const zone = { timeZone: "Asia/Ho_Chi_Minh" } as const;
  return {
    t, locale,
    two: (a: string | null | undefined, b: string | null | undefined) => (vi ? a : b) || a || b || "",
    name: (n: { vi?: string; en?: string } | null) => (vi ? n?.vi : n?.en) || n?.vi || "",
    day: (d: string | null | undefined) => (d ? new Date(d.length === 10 ? `${d}T00:00:00+07:00` : d).toLocaleDateString(dateLocale(locale), { ...zone, day: "2-digit", month: "2-digit", year: "numeric" }) : "—"),
    time: (d: string | null | undefined) => (d ? new Date(d).toLocaleString(dateLocale(locale), { ...zone, day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—"),
    /** Value for a datetime-local field, in Vietnam time. */
    field: (d: string | null | undefined) => (d ? new Date(Date.parse(d) + 7 * 3600_000).toISOString().slice(0, 16) : ""),
    num: (n: number | null | undefined) => (n == null ? "—" : n.toLocaleString(dateLocale(locale), { maximumFractionDigits: 2 })),
  };
}
export type Txt = Awaited<ReturnType<typeof nacatText>>;
