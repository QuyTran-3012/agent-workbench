# Kiến trúc P02-E

Chỉ chạm hàm đọc cấu hình auth trong `mekong-contractors/app/src/server/auth/auth.ts`: kiểm tra giao thức của `BETTER_AUTH_URL` và hàm gom trusted origins (tham số `requireHttps`).

Thêm một hàm thuần `isLoopbackHost(hostname)` so sánh chính xác với `localhost`, `127.0.0.1`, `[::1]` (không dùng `includes`/`endsWith`). Quy tắc: `https` luôn hợp lệ; `http` chỉ hợp lệ khi `isLoopbackHost(parsed.hostname)`.

Cookie: dùng giá trị mặc định của Better Auth theo giao thức của base URL; không ép thuộc tính Secure cho http loopback, và không tắt Secure cho https.

Rủi ro: container đã bind `127.0.0.1` (compose `-H 127.0.0.1`), nên http loopback không lộ ra LAN. Không thêm biến môi trường mới.
