import type { NextConfig } from "next";

const DAY = 86_400;

const nextConfig: NextConfig = {
  experimental: {
    serverActions: { bodySizeLimit: "25mb" },
  },
  poweredByHeader: false,
  async headers() {
    return [
      // The face model (4 MB) and its engine (15 MB) change only with a new release: keep them for a week.
      { source: "/mediapipe/:path*", headers: [{ key: "cache-control", value: `public, max-age=${7 * DAY}, stale-while-revalidate=${30 * DAY}` }] },
      { source: "/mediapipe/wasm/vision_wasm_internal.wasm", headers: [{ key: "content-encoding", value: "br" }, { key: "vary", value: "accept-encoding" }] },
      // Read by a sealed frame that has no origin of its own, so it needs the cross-origin header. Public open-source files only.
      { source: "/python/:path*", headers: [{ key: "access-control-allow-origin", value: "*" }, { key: "cache-control", value: `public, max-age=${7 * DAY}` }] },
      { source: "/site/:path*", headers: [{ key: "cache-control", value: `public, max-age=${DAY}, stale-while-revalidate=${30 * DAY}` }] },
    ];
  },
};

export default nextConfig;
