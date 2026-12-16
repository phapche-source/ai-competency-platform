import "server-only";
import { createUserClient } from "@/lib/supabase/server";

export type CandidateProfile = {
  full_name: string | null;
  dob: string | null;
  national_id_last4: string | null;
  has_portrait: boolean;
  has_cccd: boolean;
  reference_photo_ref: string | null;
  consents: { type: string; granted: boolean; granted_at: string; policy_version: string }[];
};

/** The signed-in candidate's profile, or null if the DB side (app_05) is not installed yet. */
export async function myCandidateProfile(): Promise<CandidateProfile | null | "not_ready"> {
  const supabase = await createUserClient();
  const { data, error } = await supabase.rpc("app_my_candidate_profile");
  if (error) return /does not exist|could not find the function/i.test(error.message) ? "not_ready" : null;
  return (data as CandidateProfile | null) ?? null;
}

/** Short-lived link to view a private image the user may read. */
export async function signedImage(ref: string | null, seconds = 300): Promise<string | null> {
  if (!ref) return null;
  const [bucket, ...rest] = ref.split("/");
  const supabase = await createUserClient();
  const { data } = await supabase.storage.from(bucket).createSignedUrl(rest.join("/"), seconds);
  return data?.signedUrl ?? null;
}

export type CheckinIdentity = { fullName: string | null; dob: string | null; idLast4: string | null; photoUrl: string | null; complete: boolean };

/** What the candidate registered, shown at check-in so they confirm it before the face match. */
export async function checkinIdentity(): Promise<CheckinIdentity> {
  const p = await myCandidateProfile();
  if (!p || p === "not_ready") return { fullName: null, dob: null, idLast4: null, photoUrl: null, complete: false };
  return {
    fullName: p.full_name, dob: p.dob, idLast4: p.national_id_last4,
    photoUrl: await signedImage(p.reference_photo_ref, 900),
    complete: !!(p.full_name && p.has_portrait && p.has_cccd),
  };
}
