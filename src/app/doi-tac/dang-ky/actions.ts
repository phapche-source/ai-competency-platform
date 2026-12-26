"use server";
import type { Confirmed, Preview } from "@/app/quan-tri/don-vi/shared";
import { confirmBatch, previewBatch } from "@/lib/partner/register";

/* The database books for the caller's own organisation only, and only for its administrator. */
export async function previewOwnAction(form: FormData): Promise<{ error?: string; preview?: Preview }> {
  return previewBatch(form, null);
}
export async function confirmOwnAction(batchId: string): Promise<{ error?: string; done?: Confirmed }> {
  return confirmBatch(batchId, "/doi-tac");
}
