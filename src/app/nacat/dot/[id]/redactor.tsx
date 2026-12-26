"use client";
import { useEffect, useRef, useState } from "react";
import { useT } from "@/i18n/client";

type Box = { x: number; y: number; w: number; h: number };
const MAX_SIDE = 3000;

/**
 * Black boxes drawn over a picture. The result is a new JPEG made from the canvas, so what is under the boxes and
 * the camera's own data (place, device) are gone; the original never leaves the computer.
 */
export function Redactor({ file, onDone }: { file: File; onDone: (file: File, boxes: number) => void }) {
  const { t } = useT();
  const ref = useRef<HTMLCanvasElement>(null);
  const image = useRef<ImageBitmap | null>(null);
  const from = useRef<{ x: number; y: number } | null>(null);
  const [boxes, setBoxes] = useState<Box[]>([]);

  useEffect(() => {
    let gone = false;
    setBoxes([]);
    createImageBitmap(file).then((b) => {
      if (gone || !ref.current) return b.close();
      image.current = b;
      const k = Math.min(1, MAX_SIDE / Math.max(b.width, b.height));
      ref.current.width = Math.round(b.width * k);
      ref.current.height = Math.round(b.height * k);
      paint([]);
    }).catch(() => undefined);
    return () => { gone = true; image.current?.close(); image.current = null; };
  }, [file]);

  function paint(list: Box[]) {
    const c = ref.current, g = c?.getContext("2d");
    if (!c || !g || !image.current) return;
    g.fillStyle = "#fff";
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(image.current, 0, 0, c.width, c.height);
    g.fillStyle = "#000";
    for (const b of list) g.fillRect(b.x, b.y, b.w, b.h);
  }
  const at = (e: React.PointerEvent) => {
    const c = ref.current!, r = c.getBoundingClientRect();
    return { x: ((e.clientX - r.left) * c.width) / r.width, y: ((e.clientY - r.top) * c.height) / r.height };
  };
  const box = (e: React.PointerEvent): Box | null => {
    if (!from.current) return null;
    const p = at(e), s = from.current;
    return { x: Math.min(p.x, s.x), y: Math.min(p.y, s.y), w: Math.abs(p.x - s.x), h: Math.abs(p.y - s.y) };
  };
  return (
    <div className="space-y-2 rounded-xl border border-slate-200 p-3">
      <p className="text-sm font-medium">{t("nacat.redactTool")}</p><p className="text-xs text-slate-600">{t("nacat.redactHelp")}</p>
      <canvas ref={ref} role="img" aria-label={t("nacat.redactTool")} className="max-h-[70vh] max-w-full cursor-crosshair touch-none border border-slate-200"
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); from.current = at(e); }}
        onPointerMove={(e) => { const b = box(e); if (b) paint([...boxes, b]); }}
        onPointerCancel={() => { from.current = null; paint(boxes); }}
        onPointerUp={(e) => { const b = box(e); from.current = null; const next = b && b.w > 4 && b.h > 4 ? [...boxes, b] : boxes; setBoxes(next); paint(next); }} />
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-ghost disabled:opacity-50" disabled={!boxes.length} onClick={() => { const next = boxes.slice(0, -1); setBoxes(next); paint(next); }}>{t("nacat.redactUndo")}</button>
        <button type="button" className="btn disabled:opacity-50" disabled={!boxes.length} onClick={() => ref.current?.toBlob((b) => b && onDone(new File([b], `${file.name.replace(/\.[^.]+$/, "")}-da-che.jpg`, { type: "image/jpeg" }), boxes.length), "image/jpeg", 0.9)}>{t("nacat.redactUse")}</button>
      </div>
    </div>
  );
}
