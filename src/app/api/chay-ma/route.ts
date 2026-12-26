import type { NextRequest } from "next/server";
import { hasSession } from "@/lib/auth";

/**
 * The sealed frame in which a marker re-runs a candidate's Python. The page has no origin of its own (sandbox), so it cannot
 * use the marker's sign-in, and its policy allows no network except our copy of Python. The code itself arrives by postMessage.
 */
export async function GET(req: NextRequest) {
  if (!(await hasSession())) return new Response(null, { status: 401 });
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? "";
  if (!/^[\w.:-]+$/.test(host)) return new Response(null, { status: 400 });
  const base = `${req.headers.get("x-forwarded-proto")?.split(",")[0] ?? "http"}://${host}/python/`;
  const worker = `
importScripts(${JSON.stringify(base + "pyodide.js")});
onmessage = async (e) => {
  let out = "";
  const add = (s) => { if (out.length < 100000) out += s + "\\n"; };
  try {
    const py = await loadPyodide({ indexURL: ${JSON.stringify(base)}, stdout: add, stderr: add });
    for (const f of e.data.files) py.FS.writeFile(f.name, f.text);
    await py.runPythonAsync(e.data.code);
  } catch (x) { add(String(x && x.message || x)); }
  postMessage(out.trim());
};`;
  const html = `<!doctype html><meta charset="utf-8"><script>
const w = new Worker(URL.createObjectURL(new Blob([${JSON.stringify(worker).replace(/</g, "\\u003c")}], { type: "text/javascript" })));
w.onmessage = (e) => parent.postMessage({ python: e.data }, "*");
w.onerror = (e) => parent.postMessage({ python: String(e.message) }, "*");
addEventListener("message", (e) => { if (e.source === parent) w.postMessage(e.data); });
parent.postMessage({ ready: true }, "*");
</script>`;
  return new Response(html, {
    headers: {
      "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-frame-options": "SAMEORIGIN",
      "content-security-policy": `sandbox allow-scripts; default-src 'none'; script-src 'unsafe-inline' 'wasm-unsafe-eval' 'unsafe-eval' blob: ${base}; worker-src blob:; connect-src ${base}`,
    },
  });
}
