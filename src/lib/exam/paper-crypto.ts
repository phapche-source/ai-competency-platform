import type { EncryptedPaper, OfflineWork } from "./room";

const fromHex = (s: string) => Uint8Array.from(s.match(/../g) ?? [], (h) => parseInt(h, 16));
const toHex = (b: ArrayBuffer | Uint8Array) => Array.from(b instanceof Uint8Array ? b : new Uint8Array(b), (x) => x.toString(16).padStart(2, "0")).join("");
const fromBase64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
function toBase64(b: Uint8Array) {
  let s = "";
  for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192));
  return btoa(s);
}

/** Opens the paper that was downloaded before the clock started. The database gives the key only after that. */
export async function decryptPaper<T>(paper: EncryptedPaper, keyHex: string): Promise<T> {
  const key = await crypto.subtle.importKey("raw", fromHex(keyHex), "AES-CBC", false, ["decrypt"]);
  const plain = await crypto.subtle.decrypt({ name: "AES-CBC", iv: fromHex(paper.iv) }, key, fromBase64(paper.data));
  return JSON.parse(new TextDecoder().decode(plain)) as T;
}

/** Locks the unsent work into a file that only the exam database can open, and that shows any later change. */
export async function packWork(sessionId: string, keyHex: string, work: OfflineWork): Promise<string> {
  const raw = fromHex(keyHex);
  const iv = crypto.getRandomValues(new Uint8Array(16));
  const enc = await crypto.subtle.importKey("raw", raw, "AES-CBC", false, ["encrypt"]);
  const body = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-CBC", iv }, enc, new TextEncoder().encode(JSON.stringify(work))));
  const signed = new Uint8Array(iv.length + body.length);
  signed.set(iv); signed.set(body, iv.length);
  const mac = await crypto.subtle.importKey("raw", raw, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return JSON.stringify({ v: 1, s: sessionId, iv: toHex(iv), c: toBase64(body), m: toHex(await crypto.subtle.sign("HMAC", mac, signed)) });
}
