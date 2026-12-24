"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Re-checks the booking every few seconds so the page turns into the congratulations view once the payment lands. */
export function AutoRefresh({ seconds, label }: { seconds: number; label: string }) {
  const router = useRouter();
  useEffect(() => {
    const id = setInterval(() => router.refresh(), seconds * 1000);
    return () => clearInterval(id);
  }, [router, seconds]);
  return <p className="text-xs text-slate-400">{label}</p>;
}
