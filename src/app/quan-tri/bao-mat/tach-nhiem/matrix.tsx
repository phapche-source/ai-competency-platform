"use client";
import { useState, useTransition } from "react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/config";
import { pageDenyAction } from "../actions";

/** Which role opens which admin page. The owner can turn a role off for a page, never add one the page was not built for. */
export function PageMatrix({ pages, roles, denies, canEdit }: { pages: { href: string; label: string; roles: string[] }[]; roles: string[]; denies: [string, string][]; canEdit: boolean }) {
  const { t } = useT();
  const [off, setOff] = useState(() => new Set(denies.map(([p, r]) => `${p}|${r}`)));
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const toggle = (href: string, role: string) => {
    const key = `${href}|${role}`, deny = !off.has(key);
    start(async () => {
      const r = await pageDenyAction(href, role, deny);
      setErr(r.error ?? null);
      if (!r.error) setOff((s) => { const n = new Set(s); if (deny) n.add(key); else n.delete(key); return n; });
    });
  };
  return (
    <div className="space-y-2">
      {err && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}
      <div className="card overflow-x-auto p-0 sm:p-0">
        <table className="tbl text-xs">
          <thead><tr><th className="sticky left-0 bg-white">{t("sx.pmPage")}</th>{roles.map((r) => <th key={r} className="rotate-180 whitespace-nowrap !py-3 [writing-mode:vertical-rl]">{t(`adm.role.${r}` as MessageKey)}</th>)}</tr></thead>
          <tbody>{pages.map((p) => (
            <tr key={p.href}>
              <td className="sticky left-0 whitespace-nowrap bg-white font-medium">{p.label}</td>
              {roles.map((r) => (
                <td key={r} className="text-center">{p.roles.includes(r) ? (
                  <input type="checkbox" checked={!off.has(`${p.href}|${r}`)} disabled={!canEdit || pending || r === "PRODUCT_OWNER"} onChange={() => toggle(p.href, r)} aria-label={`${p.label}: ${t(`adm.role.${r}` as MessageKey)}`} />
                ) : <span className="text-slate-300">·</span>}</td>
              ))}
            </tr>
          ))}</tbody>
        </table>
      </div>
    </div>
  );
}
