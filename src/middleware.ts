import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

type Block = { path: string; status: "MAINTENANCE" | "OFF" };
let blocks: { at: number; list: Block[] } = { at: 0, list: [] };

/** Parts of the site that staff switched off (Hệ thống > Bật tắt), asked again every 20 seconds. If the question fails, the last answer stands. */
async function closedParts(url: string, key: string): Promise<Block[]> {
  if (Date.now() - blocks.at < 20_000) return blocks.list;
  blocks = { ...blocks, at: Date.now() }; // one request asks, the others go on with the last answer
  try {
    const r = await fetch(`${url}/rest/v1/rpc/app_module_blocks`, { method: "POST", headers: { apikey: key, "content-type": "application/json" }, body: "{}", signal: AbortSignal.timeout(1500), cache: "no-store" });
    if (r.ok) blocks = { at: Date.now(), list: (await r.json()) as Block[] };
  } catch { /* keep the last answer */ }
  return blocks.list;
}

export async function middleware(request: NextRequest) {
  // Server components cannot see the address; redirects back after the second sign-in step need it.
  request.headers.set("x-path", request.nextUrl.pathname);
  let response = NextResponse.next({ request });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return response;

  const path = request.nextUrl.pathname;
  const closed = (await closedParts(url, key)).find((b) => path === b.path || path.startsWith(`${b.path}/`));
  if (closed) {
    if (path.startsWith("/api/")) return NextResponse.json({ error: closed.status }, { status: 503, headers: { "retry-after": "600" } });
    const page = request.nextUrl.clone();
    page.pathname = "/tam-dung";
    page.search = `?p=${encodeURIComponent(closed.path)}`;
    return NextResponse.rewrite(page, { request, status: 503, headers: { "retry-after": "600" } });
  }

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });
  // Checks the token's signature here and renews it when it is about to expire. Pages ask the
  // auth server itself (getSessionUser), so a locked account is still turned away there.
  const { data } = await supabase.auth.getClaims();
  const signedIn = Boolean(data?.claims.sub);

  const p = request.nextUrl.pathname;
  if (!signedIn && (p.startsWith("/quan-tri") || p.startsWith("/thi") || p.startsWith("/ket-qua") || p.startsWith("/ho-so") || p.startsWith("/chung-chi") || p.startsWith("/thuc-hanh") || p.startsWith("/dang-ky-thi/") || p.startsWith("/tai-khoan") || p.startsWith("/doi-tac") || p.startsWith("/thong-bao") || p.startsWith("/xac-thuc-2-lop"))) {
    const login = request.nextUrl.clone();
    login.pathname = "/dang-nhap";
    login.searchParams.set("next", request.nextUrl.pathname);
    return NextResponse.redirect(login);
  }
  return response;
}

export const config = {
  matcher: ["/((?!api/ping|mediapipe/|site/|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
