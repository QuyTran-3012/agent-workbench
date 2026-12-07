# P02-E · Auth chạy local qua http (loopback)

Bối cảnh: TASK-201 (P02-A) bắt `BETTER_AUTH_URL` phải là https khi `NODE_ENV=production` và bỏ qua origin http khi `requireHttps`. Container Docker local chạy `next start` (production) tại `http://localhost:3200`, bind `127.0.0.1`, nên Auth trả 500 ("BETTER_AUTH_URL must use https in production").

Yêu cầu:
- Production vẫn bắt https cho mọi host, **trừ** host loopback chính xác: `localhost`, `127.0.0.1`, `[::1]` (có thể kèm cổng).
- Trusted origins theo cùng quy tắc: origin http loopback được chấp nhận trong production; mọi origin http khác vẫn bị bỏ.
- Không nới cho host trông giống loopback (`localhost.evil.com`, `127.0.0.1.nip.io`, `evil.com/localhost`).
- Không đổi hành vi dev/test, không đổi secret/rate-limit/email/guard.
- Không đọc, ghi hay in giá trị `.env*`.
