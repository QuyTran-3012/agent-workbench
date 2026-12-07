# Nghiệm thu P10 · Sẵn sàng phát hành trên VPS

Các lệnh dưới là verification khi task thực thi, chưa chạy trong lượt tài liệu. Từ repo root bằng Node22; DB chỉ mekong_contractors_test qua harness, cần dump trước thao tác DB theo rule; không dùng dev DB.

## P10-A · VPS, image, backup và kiểm tải staging

Kết quả §3: Compose VPS web/PG/worker/Caddy có RAM limits; build image dev/ship docker save qua ssh docker load, không next build VPS. Backup pg_dump giữ 7/rsync media và restore thật, swap/log/disk alert 80%, rate-limit/429/ISR, drift fail, autocannon staging dev~50 users; BE/ops không FE.

BE/ops theo TECH-01: Compose VPS web/PG/worker/Caddy với RAM limits, pg-boss concurrency 1, pool 5–10 và PG max_connections~30/shared_buffers 256 MB. Build image trên dev rồi docker save | ssh … docker load, không next build trên VPS; staging trên dev, không GH Actions/GHCR. Scripts backup pg_dump hằng ngày giữ 7 + rsync media về dev, restore thật tách môi trường, runbook swap 2 GB/log limits/disk alert 80%. Kiểm login 429/counterPG, publicISR, media volume/private routes, drift fail; thêm autocannon staging~50 users và report RAM/pool/queue/disk/latency. Không FE files, không sửa schema để chữa drift, không tự deploy production.

Chờ: P01-D và các lát active trong đợt release (không P08).

```bash
npm --prefix mekong-contractors/app run db:status
npm --prefix mekong-contractors/app run db:generate
npm --prefix mekong-contractors/app run lint
npm --prefix mekong-contractors/app run typecheck
npm --prefix mekong-contractors/app run test -- tests/p10-a.test.ts
npm --prefix mekong-contractors/app run test:integration
npm --prefix mekong-contractors/app run build
npm --prefix mekong-contractors/app run test:e2e -- tests/e2e/smoke.spec.ts
node mekong-contractors/app/scripts/release/check-config.mjs
docker compose -f mekong-contractors/app/ops/compose.vps.yml config --quiet
bash -n mekong-contractors/app/scripts/release/ship-image.sh
bash -n mekong-contractors/app/scripts/release/backup.sh
bash -n mekong-contractors/app/scripts/release/restore.sh
node mekong-contractors/app/scripts/release/drift-check.mjs
node mekong-contractors/app/scripts/release/load-test.mjs --users 50
bash mekong-contractors/app/scripts/release/restore.sh --test
npm --prefix mekong-contractors/app run test -- tests/release/login-rate-limit.test.ts tests/release/ops-config.test.ts
```

Entrypoint ops ở trên là file task phải thêm. Load-test dùng autocannon (đề xuất công cụ) ~50 users và target staging dev cấu hình riêng, không production; ghi latency/errors/429/RAM/pool/queue/disk. restore.sh --test phải kiểm đúng môi trường restore riêng, tắt outbound/email/jobs rồi đối chiếu dump/media/verification unique/favorites, ghi RPO/RTO. Drift-check dùng harness và migrate diff --exit-code:0 pass,1/2 fail; không sửa schema. Config/syntax pass không thay backup/restore/load drill thật. Ship script phải triển khai docker save | ssh … docker load, không next build trên VPS.

## P10-B · Luồng tích hợp giữa các vai trò

Kết quả §3: E2E liên vai trò active: auth/email/token/reverify, guest comment hiện ngay/report-hide, media/quota/favorite và status/share public; lưu report, không quote/Project đợt hoãn.

E2E liên vai trò trên bản tích hợp của các lát active: approval/login 429, guest bài/comment hiện ngay/report-hide, media 10/2–5/1/byte/quota, favorite isolation, email match/token 14 ngày/resend/withdraw/edit-reverify và status/share public. Không chạy quote/award/Project/timeline đã bỏ scope. Lưu Playwright report và kết quả load/restore P10-A để reviewer đối chiếu, không thay test từng task.

Chờ: P10-A và các lát active trong đợt release (không P08).

Browser QA / E2E: Verification chạy Playwright liên vai trò trên bản tích hợp active, lưu HTML/JSON report; không quote/Project.

```bash
npm --prefix mekong-contractors/app run db:generate
npm --prefix mekong-contractors/app run lint
npm --prefix mekong-contractors/app run typecheck
npm --prefix mekong-contractors/app run test -- tests/p10-b.test.ts
npm --prefix mekong-contractors/app run test:integration
npm --prefix mekong-contractors/app run build
npm --prefix mekong-contractors/app run test:e2e -- tests/e2e/release/ --reporter=html,json
```


Đề xuất cấu hình: Caddy RAM 128 MB và autocannon là devDependency do P10-A sở hữu manifest/lock sau các task active đã merge. `drift-check.mjs` nạp harness kiểm DB test, dùng cwd app rồi spawn Prisma `migrate diff --config prisma.config.ts --from-config-datasource --to-schema prisma/schema.prisma --exit-code` với DATABASE_URL ánh xạ từ URL test đã kiểm; không in URL/credential.
