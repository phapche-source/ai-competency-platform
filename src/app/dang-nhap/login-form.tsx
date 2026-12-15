"use client";
import { useActionState } from "react";
import { signIn } from "./actions";

export function LoginForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState(signIn, undefined);
  return (
    <form action={action} className="card mx-auto max-w-sm space-y-4">
      <h1 className="text-xl font-semibold">Đăng nhập</h1>
      <input type="hidden" name="next" value={next} />
      <label className="block text-sm">Email<input name="email" type="email" required className="input mt-1" /></label>
      <label className="block text-sm">Mật khẩu<input name="password" type="password" required className="input mt-1" /></label>
      {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
      <button className="btn w-full justify-center" disabled={pending}>{pending ? "Đang đăng nhập…" : "Đăng nhập"}</button>
      <p className="text-center text-sm text-slate-500">Chưa có tài khoản? <a href="/dang-ky" className="text-[var(--brand)] underline">Đăng ký</a></p>
    </form>
  );
}
