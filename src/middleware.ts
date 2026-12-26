import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function middleware(request: NextRequest) {
  // Server components cannot see the address; redirects back after the second sign-in step need it.
  request.headers.set("x-path", request.nextUrl.pathname);
  let response = NextResponse.next({ request });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return response;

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
