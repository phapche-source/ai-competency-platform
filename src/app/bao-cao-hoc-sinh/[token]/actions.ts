"use server";
import type { Profile } from "@/lib/ops/school";
import { createUserClient } from "@/lib/supabase/server";

export type GuardianView = {
  ok: boolean; message?: string; approved_at?: string;
  content?: { school: string; pupil: string; grade: number; class: string | null; stage: { code: string; name_vi: string; name: string }; profile: Profile };
};

export async function openReportAction(token: string, dob: string): Promise<GuardianView> {
  if (!/^[0-9a-f]{64}$/.test(token) || !/^\d{4}-\d{2}-\d{2}$/.test(dob)) return { ok: false };
  const { data } = await (await createUserClient()).rpc("app_school_report_open", { p_token: token, p_dob: dob });
  return (data as GuardianView | null) ?? { ok: false };
}
