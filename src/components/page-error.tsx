"use client";
import { Component, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, unstable_rethrow } from "next/navigation";
import { useT } from "@/i18n/client";

type Failure = Error & { digest?: string };

/** A page failed: say so plainly, let the person try again, and give a code the organizers can look up in the server log. */
function PageError({ error }: { error: Failure }) {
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

type State = { error: Failure | null; path: string };

class Boundary extends Component<{ path: string; children: ReactNode }, State> {
  state: State = { error: null, path: this.props.path };
  static getDerivedStateFromError(error: Failure) {
    unstable_rethrow(error); // redirects and "not found" travel as errors and belong to Next.js
    return { error };
  }
  static getDerivedStateFromProps(props: { path: string }, state: State) {
    return props.path === state.path ? null : { error: null, path: props.path };
  }
  render() {
    return this.state.error ? <PageError error={this.state.error} /> : this.props.children;
  }
}

/**
 * Used in the layouts instead of an error.tsx file. Next.js loads error.tsx as a separate script, and when
 * that script arrives after the page, React 19 fails to take over the page (error #418) and redraws all of it:
 * about one load in seven on a busy machine.
 */
export function PageErrorBoundary({ children }: { children: ReactNode }) {
  return <Boundary path={usePathname()}>{children}</Boundary>;
}
