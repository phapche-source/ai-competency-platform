// Copies MediaPipe's WebAssembly runtime into public/ so proctoring needs no third-party CDN.
import { cpSync, existsSync, mkdirSync } from "node:fs";
const src = "node_modules/@mediapipe/tasks-vision/wasm";
const dst = "public/mediapipe/wasm";
if (existsSync(src)) {
  mkdirSync(dst, { recursive: true });
  for (const f of ["vision_wasm_internal.js", "vision_wasm_internal.wasm"]) cpSync(`${src}/${f}`, `${dst}/${f}`);
}
