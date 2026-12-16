import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { AI_MODEL } from "./generate-items";

export type CccdFields = { full_name: string | null; date_of_birth: string | null; id_number: string | null; readable: boolean };

const PROMPT = `This is the FRONT side of a Vietnamese citizen identity card (Căn cước công dân / Căn cước).
Read it and return ONLY a JSON object, no other text:
{"readable": true|false, "full_name": "HỌ VÀ TÊN exactly as printed, with Vietnamese diacritics", "date_of_birth": "YYYY-MM-DD", "id_number": "the 12-digit (or 9-digit) number"}
Use null for any field you cannot read with confidence. Set readable=false if the image is not a Vietnamese ID card front, is too blurry, or is a photo of a screen.`;

/** Reads name, date of birth and ID number from a CCCD front photo so the form can be prefilled. */
export async function readCccdFront(image: Uint8Array, mediaType: "image/jpeg" | "image/png" | "image/webp"): Promise<CccdFields | null> {
  if (!process.env.ANTHROPIC_API_KEY) return null;
  const client = new Anthropic();
  const res = await client.messages.create({
    model: AI_MODEL,
    max_tokens: 1000,
    messages: [{
      role: "user",
      content: [
        { type: "image", source: { type: "base64", media_type: mediaType, data: Buffer.from(image).toString("base64") } },
        { type: "text", text: PROMPT },
      ],
    }],
  });
  const text = res.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) return null;
  try {
    const j = JSON.parse(m[0]) as Partial<CccdFields>;
    const id = typeof j.id_number === "string" ? j.id_number.replace(/\D/g, "") : null;
    const dob = typeof j.date_of_birth === "string" && /^\d{4}-\d{2}-\d{2}$/.test(j.date_of_birth) ? j.date_of_birth : null;
    return {
      readable: j.readable !== false,
      full_name: typeof j.full_name === "string" && j.full_name.trim() ? j.full_name.trim().slice(0, 120) : null,
      date_of_birth: dob,
      id_number: id && (id.length === 12 || id.length === 9) ? id : null,
    };
  } catch {
    return null;
  }
}
