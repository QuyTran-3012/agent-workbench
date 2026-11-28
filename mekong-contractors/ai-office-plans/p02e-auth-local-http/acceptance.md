# Nghiệm thu P02-E

- `BETTER_AUTH_URL=http://localhost:3200`, `http://127.0.0.1:3200`, `http://[::1]:3200` hợp lệ khi `NODE_ENV=production`.
- `BETTER_AUTH_URL=http://example.com`, `http://localhost.evil.com`, `http://127.0.0.1.nip.io` bị từ chối trong production với lỗi https.
- `https://...` vẫn hợp lệ ở mọi môi trường.
- Trusted origins: origin http loopback được giữ trong production; origin http khác bị bỏ; hành vi dev/test không đổi.
- Test mới trong `tests/p02-e.test.ts` bao phủ các ca trên; `tests/p02-a.test.ts` hiện có vẫn pass.

```bash
npm --prefix mekong-contractors/app run lint
npm --prefix mekong-contractors/app run typecheck
npm --prefix mekong-contractors/app run test -- tests/p02-a.test.ts tests/p02-e.test.ts
```

Không migration, không đổi schema.
