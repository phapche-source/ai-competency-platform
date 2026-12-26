"use client";
/**
 * Works around a stuck navigation in the production build of Next.js 15.5 with React 19.1 (also in 15.5.31).
 * When a long page arrives in many small pieces, React can miss the signal that the last piece is there: the
 * address does not change and the click (or the refresh after saving) seems to do nothing. A response handed over in one piece never gets
 * stuck. Admin pages are the only long ones, so only their navigation and form answers are collected first.
 * Remove this after a framework upgrade, once clicking between long admin pages works without it.
 */
if (typeof window !== "undefined" && !("adminFetch" in window)) {
  const original = window.fetch;
  Object.assign(window, { adminFetch: true });
  window.fetch = async (input, init) => {
    const res = await original(input, init);
    const url = new URL(input instanceof Request ? input.url : String(input), window.location.href);
    if (!url.pathname.startsWith("/quan-tri") || !res.ok || !res.headers.get("content-type")?.startsWith("text/x-component")) return res;
    const whole = new Response(await res.arrayBuffer(), { status: res.status, headers: res.headers });
    // The router reads these two, and a Response made here would not have them.
    Object.defineProperties(whole, { url: { value: res.url }, redirected: { value: res.redirected } });
    return whole;
  };
}

export function WholePageNavigation() {
  return null;
}
