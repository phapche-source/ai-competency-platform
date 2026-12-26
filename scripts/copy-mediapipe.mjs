// Copies MediaPipe's WebAssembly runtime into public/ so proctoring needs no third-party CDN.
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { brotliCompressSync, constants } from "node:zlib";
const src = "node_modules/@mediapipe/tasks-vision/wasm";
const dst = "public/mediapipe/wasm";
if (existsSync(src)) {
  mkdirSync(dst, { recursive: true });
  cpSync(`${src}/vision_wasm_internal.js`, `${dst}/vision_wasm_internal.js`);
  // Stored already compressed (next.config.ts sends the matching header): compressing 15 MB again
  // for every candidate would keep the server busy just when a whole room opens the exam.
  const wasm = readFileSync(`${src}/vision_wasm_internal.wasm`);
  writeFileSync(`${dst}/vision_wasm_internal.wasm`, brotliCompressSync(wasm, { params: {
    [constants.BROTLI_PARAM_QUALITY]: 9, [constants.BROTLI_PARAM_LGWIN]: 22, [constants.BROTLI_PARAM_SIZE_HINT]: wasm.length,
  } }));
}

// Python for markers who re-run a candidate's code: runs in a sealed frame in the browser, never on the server.
const py = "node_modules/pyodide", pyDst = "public/python";
if (existsSync(py)) {
  mkdirSync(pyDst, { recursive: true });
  for (const f of ["pyodide.js", "pyodide.asm.mjs", "pyodide.asm.wasm", "python_stdlib.zip", "pyodide-lock.json"]) cpSync(`${py}/${f}`, `${pyDst}/${f}`);
}
