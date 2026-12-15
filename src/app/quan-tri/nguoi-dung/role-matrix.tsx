"use client";
import { useActionState, useState, useTransition } from "react";
import { ROLE_GROUPS, ROLE_LABEL } from "@/lib/roles";
import { cancelInviteAction, inviteAction, setRoleAction } from "./actions";

type U = { id: string; email: string; name: string | null; roles: string[]; self: boolean };
type Inv = { id: string; email: string; roles: string[]; label: string | null; status: string; created_at: string };

export function RoleMatrix({ users, canEdit }: { users: U[]; canEdit: boolean }) {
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
  return (
    <div className="space-y-2">
      {err && <p className="rounded bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}
      <div className="card overflow-x-auto p-0">
        <table className="tbl text-xs">
          <thead>
            <tr>
              <th className="sticky left-0 bg-white">Người dùng</th>
              {ROLE_GROUPS.flatMap((g) => g.codes).map((c) => <th key={c} className="whitespace-nowrap [writing-mode:vertical-rl] rotate-180 !py-3" title={c}>{ROLE_LABEL[c]}</th>)}
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td className="sticky left-0 bg-white whitespace-nowrap"><b>{u.name ?? u.email}</b>{u.name && <div className="text-slate-500">{u.email}</div>}{u.self && <span className="badge">bạn</span>}</td>
                {ROLE_GROUPS.flatMap((g) => g.codes).map((c) => (
                  <td key={c} className="text-center">
                    <input type="checkbox" aria-label={`${ROLE_LABEL[c]} cho ${u.email}`} checked={state[u.id].has(c)} disabled={!canEdit || pending} onChange={() => toggle(u, c)} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-slate-500">Mỗi lần tích hoặc bỏ tích được ghi lại kèm người thực hiện và thời gian. Không ai tự cấp được vai trò quyền cao cho chính mình.</p>
    </div>
  );
}

export function InviteForm({ invites }: { invites: Inv[] }) {
  const [state, action, pending] = useActionState(inviteAction, undefined);
  const [busy, start] = useTransition();
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <form action={action} className="card space-y-3">
        <h2 className="font-semibold">Mời người mới</h2>
        <label className="block text-sm">Email<input name="email" type="email" required className="input mt-1" /></label>
        <label className="block text-sm">Chức danh / ban (không bắt buộc)<input name="label" className="input mt-1" placeholder="Ví dụ: Ban thẩm định chuyên môn" /></label>
        <fieldset className="space-y-2 text-sm">
          <legend className="font-medium">Vai trò sẽ được cấp khi người này đăng ký</legend>
          {ROLE_GROUPS.map((g) => (
            <div key={g.title}>
              <p className="text-xs uppercase text-slate-400">{g.title}</p>
              <div className="flex flex-wrap gap-x-4 gap-y-1">
                {g.codes.map((c) => <label key={c} className="flex items-center gap-1"><input type="checkbox" name="roles" value={c} />{ROLE_LABEL[c]}</label>)}
              </div>
            </div>
          ))}
        </fieldset>
        {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
        {state?.ok && <p className="text-sm text-emerald-700">{state.ok}</p>}
        <button className="btn" disabled={pending}>{pending ? "Đang mời…" : "Gửi lời mời"}</button>
      </form>
      <div className="card">
        <h2 className="mb-2 font-semibold">Lời mời</h2>
        {!invites.length ? <p className="text-sm text-slate-500">Chưa có lời mời nào.</p> : (
          <table className="tbl text-sm">
            <thead><tr><th>Email</th><th>Vai trò</th><th>Trạng thái</th><th /></tr></thead>
            <tbody>
              {invites.map((i) => (
                <tr key={i.id}>
                  <td>{i.email}{i.label && <div className="text-xs text-slate-500">{i.label}</div>}</td>
                  <td className="text-xs">{i.roles.map((r) => ROLE_LABEL[r] ?? r).join(", ")}</td>
                  <td>{i.status === "PENDING" ? "Chờ đăng ký" : i.status === "ACCEPTED" ? "Đã đăng ký" : "Đã hủy"}</td>
                  <td>{i.status === "PENDING" && <button className="btn-ghost !px-2 !py-1 text-xs" disabled={busy} onClick={() => start(async () => { await cancelInviteAction(i.id); })}>Hủy</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
