"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useT } from "@/i18n/client";

/** A page failed: say so plainly, let the person try again, and give a code the organizers can look up in the server log. */
export default function ErrorPage({ error }: { error: Error & { digest?: string } }) {
  const { t } = useT();
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    console.error(error);
    setOffline(!navigator.onLine);
    const back = () => setOffline(false);
    window.addEventListener("online", back);
    return () => window.removeEventListener("online", back);
  }, [error]);
  return (
    <div className="card mx-auto max-w-lg space-y-3 text-center" role="alert">
      <h1 className="text-xl font-bold">{t("sys.errorTitle")}</h1>
      <p className="text-slate-600">{offline ? t("sys.offline") : t("sys.errorText")}</p>
      <div className="flex flex-wrap justify-center gap-2">
        <button type="button" className="btn" onClick={() => window.location.reload()}>{t("sys.retry")}</button>
        <Link className="btn-ghost" href="/">{t("sys.home")}</Link>
      </div>
      {error.digest && <p className="text-xs text-slate-400">{t("sys.errorCode", { code: error.digest })}</p>}
    </div>
  );
}
