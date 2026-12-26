"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { friendlyDetail, getLocale, getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/config";
import { createUserClient } from "@/lib/supabase/server";
import { readCccdFront, type CccdFields } from "@/lib/ai/cccd-ocr";
import { compareFaces, faceMatchEnabled, photoQuality } from "@/lib/proctor/face-match";
import { bookableDate, docFolder, type BookingCard } from "@/lib/booking/types";
import { loadSchedule, myBookings, notReady } from "@/lib/booking/server";
import { sendBookingReceipt } from "@/lib/email/booking-emails";

const TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX = 8 * 1024 * 1024;
/** Portrait must match the CCCD photo at least this well (Rekognition similarity 0..1). */
const MIN_ID_MATCH = 0.8;

function imageFrom(form: FormData, key: string): File | null {
  const f = form.get(key);
  return f instanceof File && f.size > 0 && TYPES.has(f.type) && f.size <= MAX ? f : null;
}
const bytes = async (f: File) => new Uint8Array(await f.arrayBuffer());

/** Read name / DOB / ID number from the CCCD front to prefill the form. */
export async function readCccdAction(form: FormData): Promise<{ fields?: CccdFields; error?: string }> {
  const { t } = await getT();
  if (!(await getSessionUser())) return { error: t("book.errors.NOT_AUTHENTICATED") };
  const f = imageFrom(form, "front");
  if (!f) return { error: t("book.errors.BAD_FILE") };
  try {
    const fields = await readCccdFront(await bytes(f), f.type as "image/jpeg");
    if (!fields) return { error: t("book.ocrUnavailable") };
    if (!fields.readable) return { error: t("book.ocrUnreadable") };
    return { fields };
  } catch {
    return { error: t("book.ocrUnavailable") };
  }
}

export type PhotoCheck = { verdict: "ok" | "mismatch" | "no_face" | "multi_face" | "blurry" | "unavailable"; score: number | null };

async function checkPhotos(portrait: File, front: File): Promise<PhotoCheck> {
  if (!faceMatchEnabled()) return { verdict: "unavailable", score: null };
  const [p, c] = [await bytes(portrait), await bytes(front)];
  const q = await photoQuality(p);
  if (q) {
    if (q.faces === 0) return { verdict: "no_face", score: null };
    if (q.faces > 1) return { verdict: "multi_face", score: null };
    if ((q.sharpness ?? 100) < 20 || (q.brightness ?? 100) < 25 || q.sunglasses) return { verdict: "blurry", score: null };
  }
  // CCCD photo is the source (one small face); the portrait is the target.
  const m = await compareFaces(c, p);
  if (m.score == null) return { verdict: "unavailable", score: null };
  if (m.reason === "no_face") return { verdict: "no_face", score: 0 };
  return { verdict: m.score >= MIN_ID_MATCH ? "ok" : "mismatch", score: m.score };
}

/** Live check while filling the form: is the portrait a clear single face that matches the CCCD photo? */
export async function checkPhotosAction(form: FormData): Promise<PhotoCheck> {
  if (!(await getSessionUser())) return { verdict: "unavailable", score: null };
  const portrait = imageFrom(form, "portrait");
  const front = imageFrom(form, "front");
  if (!portrait || !front) return { verdict: "unavailable", score: null };
  return checkPhotos(portrait, front).catch(() => ({ verdict: "unavailable" as const, score: null }));
}

type State = { error?: string } | undefined;

export async function submitBookingAction(_prev: State, form: FormData): Promise<State> {
  const { t } = await getT();
  const locale = await getLocale();
  const err = async (code: string, detail = "") => {
    const key = `book.errors.${code}` as MessageKey;
    const s = t(key, { msg: detail && (code === "OTHER" || code === "UPLOAD_FAILED") ? await friendlyDetail(detail) : "" });
    return { error: s === key ? t("book.errors.OTHER", { msg: code }) : s };
  };
  const user = await getSessionUser();
  if (!user) return err("NOT_AUTHENTICATED");

  const portrait = imageFrom(form, "portrait");
  const front = imageFrom(form, "cccd_front");
  const back = imageFrom(form, "cccd_back");
  if (!portrait || !front || !back) return err("PHOTOS_REQUIRED");

  const check = await checkPhotos(portrait, front).catch(() => ({ verdict: "unavailable" as const, score: null }));
  if (check.verdict === "no_face" || check.verdict === "multi_face" || check.verdict === "blurry") return err(`PHOTO_${check.verdict.toUpperCase()}`);
  if (check.verdict === "mismatch") return err("PHOTO_MISMATCH");

  if (form.get("c_data") !== "on" || form.get("c_bio") !== "on" || form.get("c_id") !== "on") return err("CONSENT_REQUIRED");

  const supabase = await createUserClient();
  const idNumber = String(form.get("national_id") ?? "").replace(/\D/g, "");
  if (idNumber.length !== 12 && idNumber.length !== 9) return err("BAD_NATIONAL_ID");

  // Registration closes MIN_LEAD_DAYS before the exam and never on public holidays.
  const slotId = String(form.get("slot_id") ?? "");
  const open = (await loadSchedule()).slots.find((s) => s.id === slotId);
  if (!open || !bookableDate(open.exam_date)) return err("REGISTRATION_DEADLINE_PASSED");

  // 1. Profile: name, DOB, hashed CCCD number, consents.
  const reg = await supabase.rpc("app_register_candidate", {
    p_full_name: String(form.get("full_name") ?? "").trim().slice(0, 120),
    p_date_of_birth: String(form.get("dob") ?? "") || null,
    p_national_id_number: idNumber,
    p_cccd_front_path: null, p_cccd_back_path: null, p_portrait_path: null,
    p_consents: {
      BIOMETRIC_PROCESSING: form.get("c_bio") === "on",
      ID_DOCUMENT: form.get("c_id") === "on",
      PROCTORING_RECORDING: form.get("c_rec") === "on",
    },
  });
  if (reg.error) return notReady(reg.error.message) ? err("NOT_READY") : err(codeOf(reg.error.message), reg.error.message);

  // 2. Book the slot (holds the seat 24 h, creates the payment obligation).
  const book = await supabase.rpc("app_book_exam", {
    p_session_id: slotId,
    p_framework_code: String(form.get("framework") ?? ""),
    p_phone: String(form.get("phone") ?? ""),
    p_locale: locale === "vi" ? "vi" : "en", // emails exist in vi and en; other languages get English
    p_privacy_consent: form.get("c_privacy") === "on",
    p_accuracy_consent: form.get("c_accuracy") === "on",
    p_guardian: {
      name: String(form.get("guardian_name") ?? "") || null,
      phone: String(form.get("guardian_phone") ?? "") || null,
      relation: String(form.get("guardian_relation") ?? "") || null,
      consent: form.get("guardian_consent") === "on",
    },
  });
  let card = book.data as BookingCard;
  if (book.error) {
    // A seat held by an earlier attempt whose photos failed to upload: carry on with that same seat.
    const mine = codeOf(book.error.message) === "ACTIVE_HOLD_EXISTS" ? await myBookings() : [];
    const held = mine === "not_ready" ? undefined : mine.find((b) => b.hold_status === "HELD");
    const same = held && !held.portrait_ref && held.exam_date === open.exam_date && held.start_time === open.start_time
      && held.center_code === open.center_code && held.framework_code === String(form.get("framework") ?? "");
    if (!same) {
      revalidatePath("/dang-ky-thi"); // so the held seat shows at the top of the page
      if (held) return { error: t(held.portrait_ref ? "ops.holdExists" : "ops.holdNoPhotos", { code: held.booking_code, date: held.exam_date.split("-").reverse().join("/"), time: held.start_time ?? "" }) };
      return notReady(book.error.message) ? err("NOT_READY") : err(codeOf(book.error.message), book.error.message);
    }
    card = held;
  }

  // 3. Photos go to a folder named after the candidate code: TS-2026-000014-NGUYEN-VAN-A/.
  const folder = docFolder(card.candidate_code, card.full_name);
  const paths: Record<string, string> = {};
  for (const [key, file, name] of [["portrait", portrait, "chan-dung"], ["front", front, "cccd-mat-truoc"], ["back", back, "cccd-mat-sau"]] as const) {
    const path = `${folder}/${card.candidate_code}_${name}.jpg`;
    const up = await supabase.storage.from("candidate-documents").upload(path, file, { contentType: file.type, upsert: true });
    if (up.error) {
      revalidatePath("/dang-ky-thi");
      return err("UPLOAD_FAILED", up.error.message);
    }
    paths[key] = path;
  }
  const att = await supabase.rpc("app_attach_booking_documents", {
    p_booking_id: card.id, p_portrait_path: paths.portrait, p_cccd_front_path: paths.front, p_cccd_back_path: paths.back,
  });
  if (att.error) return err(codeOf(att.error.message), att.error.message);
  card = att.data as BookingCard;

  // 4. Email: seat held + VietQR payment instructions.
  const sent = await sendBookingReceipt(card).catch((e) => ({ status: "FAILED" as const, id: null, error: String(e) }));
  await supabase.rpc("app_booking_email_result", {
    p_booking_id: card.id, p_kind: "RECEIPT", p_status: sent.status, p_message_id: sent.id, p_error: sent.error,
  });

  redirect(`/dang-ky-thi/${encodeURIComponent(card.booking_code)}?new=1`);
}

const KNOWN = [
  "RETAKE_TOO_SOON", "RETAKE_LIMIT",
  "SESSION_FULL", "SESSION_CLOSED", "SESSION_NOT_FOUND", "SESSION_IN_PAST", "REGISTRATION_DEADLINE_PASSED", "DUPLICATE_BOOKING",
  "ACTIVE_HOLD_EXISTS", "CONSENT_REQUIRED", "BAD_PHONE", "FRAMEWORK_REQUIRED", "PROFILE_INCOMPLETE", "GUARDIAN_CONSENT_REQUIRED",
  "INVALID_DATE_OF_BIRTH", "BAD_NATIONAL_ID", "FULL_NAME_REQUIRED", "BAD_PATH", "NOT_AUTHENTICATED", "PAYMENT_CONFIG_MISSING",
];
const codeOf = (msg: string) => KNOWN.find((c) => msg.includes(c)) ?? "OTHER";
