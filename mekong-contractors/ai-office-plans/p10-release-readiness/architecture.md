# Kiến trúc P10 · Sẵn sàng phát hành trên VPS

[Quyết định 2026-11-27](../../docs/README.md#quyết-định-còn-mở) · [Business Flow §4.2](../../docs/business-flow.md#42-ba-quyết-định-cần-chốt-trước-kế-hoạch-triển-khai) · [Access](../../docs/access-and-content.md) · [Architecture](../../docs/software-architecture.md) · [System Design](../../docs/system-design.md) · [UI/UX](../../docs/ui-ux.md) · [Design System](../../docs/design-system.md)

Presentation → application use case/policy → domain; infrastructure triển khai port storage/email/persistence. Domain không import Next/Prisma; transaction ngắn giữ mutation/audit/outbox cùng commit, email sau commit.

## Module, data model và API

Không thay schema/migrations. P10 chỉ db:status + prisma migrate diff --exit-code, drift hoặc lỗi đều fail. Compose/shell/Node ops files trong app/, không FE; giữ thông tin host/user/image destination qua tham số cấu hình không secrets.

### P10-A · VPS, image, backup và kiểm tải staging

BE/ops theo TECH-01: Compose VPS web/PG/worker/Caddy với RAM limits, pg-boss concurrency 1, pool 5–10 và PG max_connections~30/shared_buffers 256 MB. Build image trên dev rồi docker save | ssh … docker load, không next build trên VPS; staging trên dev, không GH Actions/GHCR. Scripts backup pg_dump hằng ngày giữ 7 + rsync media về dev, restore thật tách môi trường, runbook swap 2 GB/log limits/disk alert 80%. Kiểm login 429/counterPG, publicISR, media volume/private routes, drift fail; thêm autocannon staging~50 users và report RAM/pool/queue/disk/latency. Không FE files, không sửa schema để chữa drift, không tự deploy production.

### P10-B · Luồng tích hợp giữa các vai trò

E2E liên vai trò trên bản tích hợp của các lát active: approval/login 429, guest bài/comment hiện ngay/report-hide, media 10/2–5/1/byte/quota, favorite isolation, email match/token 14 ngày/resend/withdraw/edit-reverify và status/share public. Không chạy quote/award/Project/timeline đã bỏ scope. Lưu Playwright report và kết quả load/restore P10-A để reviewer đối chiếu, không thay test từng task.

## Quyền và lỗi

Identity lấy từ session; contractor active/approved/owner; customer D-01 phải email verified match, admin đúng chức trách không trả lời thay khách. API `/api/v1` theo inventory System Design; path mới như reports/withdrawals và tên field/model là đề xuất, không coi đã có code. Public DTO chỉ dữ liệu public còn visibility, không email/token/PII private; private file đi route kiểm quyền, không alias cả /data/media qua Caddy. 401/403/404/409/422/429 có payload an toàn; replay vẫn kiểm quyền hiện hành.

## Schema, migration và kiểm chứng

Schema chain active: P02-A (nếu đổi schema) → P02-B → P04-A → P05-A → P04-B → P05-B → P06-A (nếu đổi schema) → P07-A. Chờ task schema trước COMPLETED và merge vào `mekong-contractors`; không song song shared schema. P03/P09 không đổi schema; P08 hoãn, P10 chỉ kiểm drift. Task có schema delta sở hữu schema.prisma + prisma/migrations/, chỉ tạo đúng một migration qua `npm --prefix mekong-contractors/app run db:migrate -- --name pNN_x`, rồi db:generate/db:status/test:integration và dùng typed client. Không sửa/đổi tên/xóa migration cũ hay migration_lock.toml, không reset/drop/accept-data-loss; không delta bỏ migration.

Test DB dùng loadWorktreeTestEnv/createTestPrismaClient và chỉ mekong_contractors_test, thiếu/sai thì fail trước kết nối, không fallback dev. Test DB riêng tên pNN-x.test.ts chạy script test; test:integration của P01 chỉ cố định tests/db/integration.test.ts. Thao tác DB khi task chạy phải dump theo rule, tài liệu này không thực hiện DB.

P10-A không được sửa schema/migrations/prisma.config.ts. `db:status` sạch và migrate diff `--exit-code` phải 0; 1 lỗi/2 drift đều fail. Drift check wrapper gọi harness kiểm test DB rồi spawn Prisma diff với datasource test; không chữa drift bằng schema mutation. Compose và script ship/backup/restore chỉ cấu hình host/image bằng tham số, không nhúng SSH/secret; restore --test chỉ môi trường restore riêng đã được cấp và tắt outbound. Autocannon chạy từ dev vào staging dev ~50 users, không load production. Không build trên VPS.

Đề xuất triển khai P10-A: autocannon devDependency (manifest/lock trong allowlist), Caddy limit 128 MB; tổng service RAM và mọi pool vẫn phải nằm budget TECH-01 qua kiểm config/load thật. Drift-check wrapper dùng harness rồi spawn `prisma migrate diff --config prisma.config.ts --from-config-datasource --to-schema prisma/schema.prisma --exit-code` tại appDir, env datasource chỉ DB test đã kiểm, không log URL.
