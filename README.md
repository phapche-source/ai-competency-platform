# V-THRIVE · Hệ thống Đánh giá năng lực AI (AIVAC Việt Nam)

Ứng dụng web đánh giá và chứng nhận năng lực AI theo khung **V-THRIVE 1.2 (USAII)**:
6 khung đối tượng F1–F6 · 8 miền D1–D8 · 24 năng lực · 5 cấp L1–L5.
Thay thế giao diện cũ làm bằng Readdy; dữ liệu vẫn ở Supabase `AI-Competency-Platform` (`qkxnckegzoalgfhydwvx`).

## Công nghệ

- Next.js 15 (App Router, TypeScript, Tailwind) — một ứng dụng gồm trang công khai, cổng thí sinh và khu quản trị.
- Supabase: đăng nhập (Auth), cơ sở dữ liệu, lưu file.
- Thao tác đặc quyền (nhập ngân hàng câu hỏi, chấm điểm, cấp chứng chỉ) chạy phía máy chủ bằng service-role key,
  luôn kiểm tra vai trò người dùng trước (`requireRole` trong `src/lib/auth.ts`, cùng luật với `public.has_any_role()`).
- Triển khai: Railway, nối từ nhánh `main` (giống trang ITEP).

## Chạy trên máy

```bash
cp .env.example .env.local   # điền anon key và service-role key
npm install
npm run dev                  # http://localhost:3000
```

Kiểm tra một tệp Excel ngân hàng câu hỏi mà không ghi vào DB:

```bash
node scripts/check-import.ts "F6 Theory Merged V1.1.xlsx" F6 THEORY
```

## Biến môi trường (Railway → service → Variables)

| Biến | Ghi chú |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | `https://qkxnckegzoalgfhydwvx.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | khóa công khai |
| `SUPABASE_SERVICE_ROLE_KEY` | **bí mật**, chỉ dán vào Railway, không đưa vào mã nguồn |

## Lộ trình (theo Bảng nghiệm thu V-THRIVE, 4 giai đoạn)

| GĐ | Nội dung | Trạng thái |
|---|---|---|
| 1 | Nền tảng & học thuật: đăng nhập, phân quyền, tra cứu khung, nhập ngân hàng câu hỏi từ Excel, độ phủ theo blueprint | đang làm |
| 2 | Thi lý thuyết: đăng ký, ráp đề A/B 130 câu, làm bài, chấm điểm M, xác định cấp thực hành được dự thi | |
| 3 | Thực hành, chấm rubric (2 giám khảo), quyết định cấp, chứng chỉ có QR xác minh | |
| 4 | Giám sát, phúc khảo, báo cáo, cổng công khai; mở rộng V-THRIVE-O và năng lực số TT02/TT18 | |

Thay đổi cấu trúc DB (migration) do luồng "Hoàn thiện database" phụ trách; bản nháp đặt ở thư mục dự án `database/migrations/` với tiền tố `app_`.
