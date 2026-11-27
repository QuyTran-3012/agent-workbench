# Nghiệm thu P10 · Sẵn sàng phát hành

Đây là tiêu chí cần chạy khi triển khai; chưa có kết quả test. Lệnh chạy từ repo root bằng Node 22.

Các test DB mới tên `tests/db/pXX-y.test.ts` (không đặt tên `integration.test.ts` vì script `test` loại tên đó), tự gọi harness của P01, chỉ dùng `mekong_contractors_test`. `test:integration` hiện chỉ chạy `tests/db/integration.test.ts`; không truyền file mới làm positional argument vào runner. Trước thao tác DB cần dump theo rule thực thi; thiếu DB test hoặc credential được cấp thì dừng phần DB.

## P10-A · CI, staging và vận hành

CI giữ cổng lint/typecheck/build/test; cấu hình staging, giám sát, backup/restore và hướng dẫn rollback có kiểm chứng.

Chờ nguyên văn §3: **P01-D và các lát trong đợt release**. Phần bị cổng quyết định chặn phải ghi rõ chưa hoàn tất, không báo pass thay policy.

```bash
npm --prefix mekong-contractors/app run db:status
DATABASE_URL="${DATABASE_URL_TEST:?DATABASE_URL_TEST is required}" npm --prefix mekong-contractors/app exec -- prisma migrate diff --config mekong-contractors/app/prisma.config.ts --from-config-datasource --to-schema mekong-contractors/app/prisma/schema.prisma --exit-code
npm --prefix mekong-contractors/app run db:generate
npm --prefix mekong-contractors/app run lint
npm --prefix mekong-contractors/app run typecheck
npm --prefix mekong-contractors/app run test -- tests/p10-a.test.ts
npm --prefix mekong-contractors/app run test:integration
npm --prefix mekong-contractors/app run build
npm --prefix mekong-contractors/app run test:e2e -- tests/e2e/smoke.spec.ts
node mekong-contractors/app/scripts/release/check-config.mjs
node mekong-contractors/app/scripts/release/restore-drill.mjs --dry-run
node mekong-contractors/app/scripts/release/restore-drill.mjs
```

`check-config.mjs` và `restore-drill.mjs` là entrypoint đề xuất task này phải thêm trong allowlist. Dry-run chỉ kiểm cấu hình, không thay restore drill thật: chạy drill bằng cùng script bỏ `--dry-run` trên môi trường restore riêng được cấp, tắt outbound email/job, restore DB + file và đối chiếu asset/revision/response/favorite/award, ghi RPO/RTO; kiểm rollback image tương thích schema trên staging và lưu bằng chứng. Thiếu môi trường thì báo chưa đạt phần drill.

Kiểm drift chỉ đọc: môi trường phải cấp `DATABASE_URL_TEST` đúng `mekong_contractors_test` đã qua harness; lệnh diff ánh xạ riêng datasource sang DB test, không dùng DB dev. `db:status` phải sạch; `prisma migrate diff --exit-code` trả 0 mới đạt, trả 2 là có drift, trả 1 là lỗi — cả hai đều fail. P10-A không sửa schema/migration hoặc reset DB để chữa kết quả.

## P10-B · Luồng tích hợp giữa các vai trò

Bổ sung bộ E2E tích hợp theo BF của đợt release, kiểm truy cập chéo role, media và quyền public. Đây là bộ kiểm liên module dùng khi phát hành, bên cạnh Verification của từng task.

Chờ nguyên văn §3: **P10-A và các lát trong đợt release**. Phần bị cổng quyết định chặn phải ghi rõ chưa hoàn tất, không báo pass thay policy.

Kịch bản Browser QA / E2E: Verification chạy suite Playwright trên bản tích hợp và lưu report.

```bash
npm --prefix mekong-contractors/app run db:generate
npm --prefix mekong-contractors/app run lint
npm --prefix mekong-contractors/app run typecheck
npm --prefix mekong-contractors/app run test -- tests/p10-b.test.ts
npm --prefix mekong-contractors/app run test:integration
npm --prefix mekong-contractors/app run build
npm --prefix mekong-contractors/app run test:e2e -- tests/e2e/release/ --reporter=html,json
```
