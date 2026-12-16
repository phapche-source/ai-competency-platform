import "server-only";
import { CompareFacesCommand, DetectFacesCommand, RekognitionClient } from "@aws-sdk/client-rekognition";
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
  const ref = await referencePhoto().catch(() => null);
  if (!ref) return { score: null, faces: null, reason: "no_reference" };
  return compareFaces(ref, new Uint8Array(await photo.arrayBuffer()));
}

/** Similarity 0..1 of the best face in `target` against the face in `source` (both JPEG/PNG bytes). */
export async function compareFaces(source: Uint8Array, target: Uint8Array): Promise<FaceMatch> {
  if (!faceMatchEnabled()) return { score: null, faces: null, reason: "disabled" };
  try {
    const out = await rekognition().send(new CompareFacesCommand({
      SourceImage: { Bytes: source },
      TargetImage: { Bytes: target },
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

export type PhotoQuality = { faces: number; sharpness: number | null; brightness: number | null; sunglasses: boolean; eyesOpen: boolean | null } | null;

/** Face count and image quality of a portrait (null when Rekognition is not configured or fails). */
export async function photoQuality(bytes: Uint8Array): Promise<PhotoQuality> {
  if (!faceMatchEnabled()) return null;
  try {
    const out = await rekognition().send(new DetectFacesCommand({ Image: { Bytes: bytes }, Attributes: ["ALL"] }));
    const f = out.FaceDetails?.[0];
    return {
      faces: out.FaceDetails?.length ?? 0,
      sharpness: f?.Quality?.Sharpness ?? null,
      brightness: f?.Quality?.Brightness ?? null,
      sunglasses: Boolean(f?.Sunglasses?.Value),
      eyesOpen: f?.EyesOpen?.Value ?? null,
    };
  } catch {
    return null;
  }
}
