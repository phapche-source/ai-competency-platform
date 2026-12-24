"use client";
import { useActionState, useState, useTransition } from "react";
import { ROLE_GROUPS } from "@/lib/roles";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/config";

function useRoleName() {
  const { t } = useT();
  return { t, role: (c: string) => { const k = `adm.role.${c}` as MessageKey; const v = t(k); return v === k ? c : v; } };
}
import { cancelInviteAction, inviteAction, setLockedAction, setRoleAction } from "./actions";

type U = { id: string; email: string; name: string | null; roles: string[]; locked: boolean; self: boolean };
type Inv = { id: string; email: string; roles: string[]; label: string | null; status: string; created_at: string };

export function RoleMatrix({ users, canEdit }: { users: U[]; canEdit: boolean }) {
  const { t, role } = useRoleName();
  const [state, setState] = useState(() => Object.fromEntries(users.map((u) => [u.id, new Set(u.roles)])));
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const toggle = (u: U, code: string) => {
    const on = !state[u.id].has(code);
    start(async () => {
      const r = await setRoleAction(u.id, code, on);
      if (r.error) { setErr(`${u.email}: ${r.error}`); return; }
      setErr(null);
      setState((s) => { const n = new Set(s[u.id]); if (on) n.add(code); else n.delete(code); return { ...s, [u.id]: n }; });
    });
  };
  const lock = (u: U) => {
    const reason = u.locked ? null : window.prompt(t("ops.lockReason", { email: u.email }));
    if (!u.locked && !reason?.trim()) return;
    start(async () => {
      const r = await setLockedAction(u.id, !u.locked, reason);
      setErr(r.error ? `${u.email}: ${r.error}` : null);
    });
  };
  return (
    <div className="space-y-2">
      {err && <p className="rounded bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}
      <div className="card overflow-x-auto p-0">
        <table className="tbl text-xs">
          <thead>
            <tr>
              <th className="sticky left-0 bg-white">{t("adm.usUser")}</th>
              {ROLE_GROUPS.flatMap((g) => g.codes).map((c) => <th key={c} className="whitespace-nowrap [writing-mode:vertical-rl] rotate-180 !py-3" title={c}>{role(c)}</th>)}
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td className="sticky left-0 bg-white whitespace-nowrap"><b>{u.name ?? u.email}</b>{u.name && <div className="text-slate-500">{u.email}</div>}{u.self && <span className="badge">{t("adm.usYou")}</span>}
                  {u.locked && <span className="badge !bg-red-100 !text-red-800">{t("ops.locked")}</span>}
                  {canEdit && !u.self && <button type="button" className="ml-2 text-xs text-[var(--brand)] underline" disabled={pending} onClick={() => lock(u)}>{t(u.locked ? "ops.unlock" : "ops.lock")}</button>}</td>
                {ROLE_GROUPS.flatMap((g) => g.codes).map((c) => (
                  <td key={c} className="text-center">
                    <input type="checkbox" aria-label={t("adm.usFor", { role: role(c), email: u.email })} checked={state[u.id].has(c)} disabled={!canEdit || pending} onChange={() => toggle(u, c)} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-slate-500">{t("adm.usAudit")}</p>
    </div>
  );
}

export function InviteForm({ invites }: { invites: Inv[] }) {
  const { t, role } = useRoleName();
  const [state, action, pending] = useActionState(inviteAction, undefined);
  const [busy, start] = useTransition();
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <form action={action} className="card space-y-3">
        <h2 className="font-semibold">{t("adm.usInvite")}</h2>
        <label className="block text-sm">{t("auth.email")}<input name="email" type="email" required className="input mt-1" /></label>
        <label className="block text-sm">{t("adm.usLabel")}<input name="label" className="input mt-1" placeholder={t("adm.usLabelPh")} /></label>
        <fieldset className="space-y-2 text-sm">
          <legend className="font-medium">{t("adm.usRolesOnSignup")}</legend>
          {ROLE_GROUPS.map((g) => (
            <div key={g.title}>
              <p className="text-xs uppercase text-slate-400">{t(`adm.roleGroup.${g.title}` as MessageKey)}</p>
              <div className="flex flex-wrap gap-x-4 gap-y-1">
                {g.codes.map((c) => <label key={c} className="flex items-center gap-1"><input type="checkbox" name="roles" value={c} />{role(c)}</label>)}
              </div>
            </div>
          ))}
        </fieldset>
        {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
        {state?.ok && <p className="text-sm text-emerald-700">{state.ok}</p>}
        <button className="btn" disabled={pending}>{pending ? t("adm.usInviting") : t("adm.usSendInvite")}</button>
      </form>
      <div className="card">
        <h2 className="mb-2 font-semibold">{t("adm.usInvites")}</h2>
        {!invites.length ? <p className="text-sm text-slate-500">{t("adm.usNoInvites")}</p> : (
          <table className="tbl text-sm">
            <thead><tr><th>{t("auth.email")}</th><th>{t("adm.usRoles")}</th><th>{t("adm.status")}</th><th /></tr></thead>
            <tbody>
              {invites.map((i) => (
                <tr key={i.id}>
                  <td>{i.email}{i.label && <div className="text-xs text-slate-500">{i.label}</div>}</td>
                  <td className="text-xs">{i.roles.map(role).join(", ")}</td>
                  <td>{i.status === "PENDING" ? t("adm.usPending") : i.status === "ACCEPTED" ? t("adm.usAccepted") : t("adm.usCancelled")}</td>
                  <td>{i.status === "PENDING" && <button className="btn-ghost !px-2 !py-1 text-xs" disabled={busy} onClick={() => start(async () => { await cancelInviteAction(i.id); })}>{t("adm.usCancel")}</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
