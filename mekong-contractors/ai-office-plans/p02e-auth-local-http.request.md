# P02-E · Auth chạy local qua http (loopback)

Cho phép `BETTER_AUTH_URL` và trusted origins dùng http khi host là loopback chính xác (`localhost`, `127.0.0.1`, `[::1]`) ngay cả khi `NODE_ENV=production`, để container Docker local chạy `next start` ở `http://localhost:3200` đăng nhập được. Mọi host khác vẫn bắt https. Một task backend, không schema. Chi tiết xem requirements.md, architecture.md, acceptance.md.
