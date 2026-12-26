import "server-only";
import { cache } from "react";
import type { School } from "@/lib/ops/school";
import { createUserClient } from "@/lib/supabase/server";

/** The signed-in teacher's school, or null when the account belongs to none. */
export const mySchool = cache(async (): Promise<School | null> => {
  const { data } = await (await createUserClient()).rpc("app_school_home");
  return (data as School | null) ?? null;
});
