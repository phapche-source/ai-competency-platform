"use client";
import { useActionState } from "react";
import { signUp } from "./actions";

export default function SignUpPage() {
  const [state, action, pending] = useActionState(signUp, undefined);
  if (state?.ok)
    return (
      <div className="card mx-auto max-w-sm space-y-3">
        <h1 className="text-xl font-semibold">Kiểm tra email của bạn</h1>
        <p className="text-sm text-slate-600">Hệ thống đã gửi thư xác nhận. Bấm vào liên kết trong thư rồi đăng nhập.</p>
        <a href="/dang-nhap" className="btn w-full justify-center">Đến trang đăng nhập</a>
      </div>
    );
  return (
    <form action={action} className="card mx-auto max-w-sm space-y-4">
      <h1 className="text-xl font-semibold">Đăng ký tài khoản</h1>
      <p className="text-sm text-slate-500">Trong giai đoạn thử nghiệm, chỉ email đã được AIVAC mời mới đăng ký được.</p>
      <label className="block text-sm">Họ và tên<input name="name" required className="input mt-1" /></label>
      <label className="block text-sm">Email<input name="email" type="email" required className="input mt-1" /></label>
      <label className="block text-sm">Mật khẩu (ít nhất 8 ký tự)<input name="password" type="password" minLength={8} required className="input mt-1" /></label>
      {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
      <button className="btn w-full justify-center" disabled={pending}>{pending ? "Đang đăng ký…" : "Đăng ký"}</button>
      <p className="text-center text-sm text-slate-500">Đã có tài khoản? <a href="/dang-nhap" className="text-[var(--brand)] underline">Đăng nhập</a></p>
    </form>
  );
}
