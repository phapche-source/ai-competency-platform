"use client";

/** Last resort, when even the page frame failed. It cannot use the site's styles or translations. */
export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  return (
    <html lang="vi">
      <body style={{ fontFamily: "system-ui, sans-serif", margin: 0, minHeight: "100vh", display: "grid", placeItems: "center", background: "#EEF5FF", color: "#001A4D" }}>
        <div style={{ maxWidth: 460, margin: 16, padding: 24, background: "#fff", borderRadius: 12, textAlign: "center" }}>
          <h1 style={{ fontSize: 20 }}>Trang này chưa tải được</h1>
          <p>Hệ thống đang bận hoặc mạng vừa chập chờn. Hãy thử lại sau ít giây.</p>
          <p style={{ color: "#64748b" }}>This page could not be loaded. Please try again in a few seconds.</p>
          <button type="button" onClick={() => window.location.reload()}
            style={{ background: "#0052CC", color: "#fff", border: 0, borderRadius: 8, padding: "10px 20px", fontSize: 16, cursor: "pointer" }}>Thử lại / Try again</button>
          {error.digest && <p style={{ fontSize: 12, color: "#94a3b8" }}>{error.digest}</p>}
        </div>
      </body>
    </html>
  );
}
