"use client";

/** Shrinks a photo in the browser before upload: longest side ≤ maxSide, JPEG. Keeps uploads small (~150–400 KB). */
export async function compressImage(file: Blob, maxSide = 1600, quality = 0.82): Promise<File> {
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) return file instanceof File ? file : new File([file], "photo.jpg", { type: file.type || "image/jpeg" });
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", quality));
  return new File([blob ?? file], "photo.jpg", { type: "image/jpeg" });
}
