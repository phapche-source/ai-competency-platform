import "server-only";
import { CompareFacesCommand, RekognitionClient } from "@aws-sdk/client-rekognition";
import { createUserClient } from "@/lib/supabase/server";

/**
 * 1:1 face verification with Amazon Rekognition CompareFaces: the candidate's
 * registration portrait vs a webcam photo. Enabled only when AWS credentials
 * are set on the server (AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, AWS_REGION).
 * Images are sent to AWS for comparison only; Rekognition does not store them.
 */
export const faceMatchEnabled = () => Boolean(process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY);

let client: RekognitionClient | null = null;
const rekognition = () => (client ??= new RekognitionClient({ region: process.env.AWS_REGION || "ap-southeast-1" }));

const refCache = new Map<string, { bytes: Uint8Array; at: number }>();

async function referencePhoto(): Promise<Uint8Array | null> {
  const supabase = await createUserClient();
  const { data: prof } = await supabase.rpc("app_my_candidate_profile");
  const ref = (prof as { reference_photo_ref?: string | null } | null)?.reference_photo_ref;
  if (!ref) return null;
  const hit = refCache.get(ref);
  if (hit && Date.now() - hit.at < 30 * 60_000) return hit.bytes;
  const [bucket, ...rest] = ref.split("/");
  const { data } = await supabase.storage.from(bucket).download(rest.join("/"));
  if (!data) return null;
  const bytes = new Uint8Array(await data.arrayBuffer());
  refCache.set(ref, { bytes, at: Date.now() });
  if (refCache.size > 500) refCache.delete(refCache.keys().next().value!);
  return bytes;
}

export type FaceMatch = { score: number | null; faces: number | null; reason?: string };

/** Similarity 0..1 between the registration portrait and this photo; null when it cannot be compared. */
export async function matchAgainstReference(photo: Blob): Promise<FaceMatch> {
  if (!faceMatchEnabled()) return { score: null, faces: null, reason: "disabled" };
  try {
    const ref = await referencePhoto();
    if (!ref) return { score: null, faces: null, reason: "no_reference" };
    const out = await rekognition().send(new CompareFacesCommand({
      SourceImage: { Bytes: ref },
      TargetImage: { Bytes: new Uint8Array(await photo.arrayBuffer()) },
      SimilarityThreshold: 0,
      QualityFilter: "AUTO",
    }));
    const faces = (out.FaceMatches?.length ?? 0) + (out.UnmatchedFaces?.length ?? 0);
    const best = Math.max(0, ...(out.FaceMatches ?? []).map((m) => m.Similarity ?? 0));
    return { score: faces ? Math.round(best * 10) / 1000 : 0, faces };
  } catch (e) {
    const name = e instanceof Error ? e.name : "error";
    // InvalidParameterException = no face found in one of the images.
    return name === "InvalidParameterException" ? { score: 0, faces: 0, reason: "no_face" } : { score: null, faces: null, reason: name };
  }
}
