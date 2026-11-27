# P10 · Sẵn sàng phát hành trên VPS

A → B → reviewer quyết định release.

- TASK-1001 · P10-A · VPS, image, backup và kiểm tải staging · backend-feature
- TASK-1002 · P10-B · Luồng tích hợp giữa các vai trò · backend-feature

## Prerequisite và ownership

- P10-A · Chờ: P01-D và các lát active trong đợt release (không P08).
- P10-B · Chờ: P10-A và các lát active trong đợt release (không P08).

Task khác plan phải COMPLETED và đã merge vào nhánh tích hợp `mekong-contractors` trước Start. Mapping: P10-A = TASK-1001, P10-B = TASK-1002. Không đổi key hoặc thứ tự A/B/C; P09 dùng ý nghĩa mới, không kế thừa brief Project cũ.

Schema chain: P02-A (nếu đổi schema) → P02-B → P04-A → P05-A → P04-B → P05-B → P06-A (nếu đổi schema) → P07-A. Không hai task sửa schema song song. Chỉ tạo một migration mới khi delta bằng `--name pNN_x`, Prisma tự đặt thư mục; không sửa/đổi tên/xóa migration cũ hoặc migration_lock.toml. P08 không ở chain, P09 chỉ đọc nên không có schema delta, P10 chỉ kiểm drift.

## Release TECH-01

Active full release: TASK-201–204/301–303/401–403/501–503/601–602/701–703/901–903 và P01-D (TASK-103); không TASK-801–803. Tập release nhỏ hơn phải được orchestrator ghi trước Start cùng dependency của nó, không tự bỏ lát để báo pass. CI/checks và build chạy dev; GH Actions/GHCR để sau. Compose VPS và Caddy nằm app/ops/, scripts ship/backup/restore/load trong app/scripts/release; không FE allowlist. Image ship bằng docker save | ssh … docker load; không next build trên VPS. Backup và restore phải chạy thật khi được cấp môi trường riêng, không chỉ syntax/dry-run.

## Điểm còn mở

- DS-01: kiểm bằng chứng UI của các lát active trước release; P10 không tự dựng FE. Wireframes đã duyệt (UI-01, 2026-11-27) là nguồn so sánh; Browser QA vẫn liệt kê mọi độ lệch.
- Tranh chấp xác thực Admin (phần còn mở của D-01): giữ riêng phần thủ tục Admin, không tự chốt quy trình; các quy tắc email/token/uniqueness/post-moderation đã chốt vẫn triển khai.

## Lựa chọn triển khai

File/module/API/fixture ID và tên Prisma field đề xuất được ghi ở architecture.md/tasks.json; không tự coi đã triển khai. BE priority high, FE medium; enum status là ánh xạ kỹ thuật cho nhãn đã chốt. Test/fixture chia file từng task; sửa chung UI có predecessor merge như trên. Không dùng tên thư mục migration cố định.

Đề xuất triển khai P10-A: autocannon devDependency (manifest/lock trong allowlist), Caddy limit128MB; tổng service RAM và mọi pool vẫn phải nằm budget TECH-01 qua kiểm config/load thật. Drift-check wrapper dùng harness rồi spawn `prisma migrate diff --config prisma.config.ts --from-config-datasource --to-schema prisma/schema.prisma --exit-code` tại appDir, env datasource chỉ DB test đã kiểm, không log URL.
