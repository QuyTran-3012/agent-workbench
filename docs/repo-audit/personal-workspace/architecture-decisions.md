# Quyết định kiến trúc

[← Tổng quan repo](../README.md) · Nhãn bằng chứng: [chú giải](../README.md#nhãn-bằng-chứng)

## Hiện trạng ngắn

- Dự án chưa có thư mục ADR. Lý do quyết định nằm rải ở `personal-workspace/design-architecture.md` mục 2 (bảng "Quyết định kiến trúc ban đầu", ghi rõ là baseline đề xuất), các spec trong `docs/superpowers/specs/`, các plan trong `personal-workspace/docs/` và `memory.md` **[Tài liệu]**.
- Một số quyết định trong `design-architecture.md` khác code hiện tại: kho file S3-compatible và Docker Compose trên VPS là đích đến, còn code dùng đĩa local và chạy trên máy nhà **[Tài liệu]** **[Code]**.
- Khi không tìm thấy lý do, bảng dưới ghi "chưa có tài liệu ghi nhận". Đó không có nghĩa quyết định sai, chỉ là lý do chưa được viết ra.

## Thuật ngữ

| Từ | Nghĩa |
|---|---|
| ADR | Architecture Decision Record: một file ngắn ghi một quyết định, bối cảnh, phương án khác và hệ quả. |
| Baseline | Phương án khởi đầu, chưa khóa. |
| Fallback | Phương án dự phòng khi phương án chính không dùng được. |
| Superseded | ADR bị một ADR mới thay thế. |

## Bảng quyết định

| Chủ đề | Lựa chọn hiện tại | Bằng chứng | Lý do được ghi nhận | Đánh đổi | Khi cần xem xét lại |
|---|---|---|---|---|---|
| Khung app | Một app Next.js App Router chia module | `app/src/modules/`, `app/package.json` | "Triển khai và sửa tính năng gọn, giữ ranh giới nghiệp vụ" (`design-architecture.md` mục 2) | Một tiến trình web chung cho mọi module | Khi một module cần vòng đời triển khai riêng (theo tài liệu) |
| Ghi dữ liệu | Server action, REST chỉ khi cần cho worker/tích hợp | 14 file `"use server"`, `app/api/tasks/` | REST "cần thiết cho worker hoặc tích hợp ngoài, không tạo API công khai cho mọi component" (`design-architecture.md`) | Không có hợp đồng API máy đọc cho action | Khi có client thứ hai ngoài web và `delegate-tasks.mjs` |
| DB | PostgreSQL 17 + Prisma 7.10.1 | `prisma/schema.prisma`, `package.json` | Dữ liệu quan hệ và transaction; Prisma 7 vì adapter Better Auth chưa hỗ trợ Prisma 8 (spec auth, `personal-workspace/AGENTS.md`) | Kẹt ở Prisma 7 tới khi adapter cập nhật | Khi Better Auth hỗ trợ Prisma 8 |
| Auth | Better Auth 1.7.18, email/mật khẩu, đăng ký công khai | `server/auth.ts` | Spec `2026-11-08-personal-workspace-auth-database-design.md` (người dùng duyệt) | Ai vào được trang đều đăng ký được | Khi mở app ra internet |
| Vai trò | Một admin duy nhất, cấp bằng CLI | partial unique `users_single_admin`, `scripts/promote-admin.ts` | Spec auth | Không có admin dự phòng; mất tài khoản admin thì phải sửa DB | Khi có người thứ hai cần quản trị |
| Hàng đợi | Bảng PostgreSQL, `FOR UPDATE SKIP LOCKED`, lease | `studio/jobs.ts`, `prompts/jobs/` | "chưa bắt buộc Redis" (`youtube-studio-platform-plan.md`); "Bản đầu dùng hàng đợi PostgreSQL, chưa thêm Redis" (`prompt-crawl-management-plan.md`) | DB gánh thêm tải polling; ít công cụ giám sát hàng đợi | Khi đo thấy polling hàng đợi là tải chính của DB ([system-design.md](system-design.md#kế-hoạch-đo)) |
| Realtime | `pg_notify` + `LISTEN` + SSE, chỉ cho crawl | `modules/realtime/` | chưa có tài liệu ghi nhận | Không thêm hạ tầng; payload NOTIFY giới hạn 8000 byte | Khi Studio cần realtime, hoặc web chạy nhiều bản |
| Worker | Hai tiến trình riêng; Studio có ba làn `main`/`login`/`render` | `worker/main.ts`, `studio/jobs.ts:10` | "Không giữ request web trong thời gian render" (`design-architecture.md`); lý do tách làn chưa có tài liệu ghi nhận | Thêm tiến trình phải bật cùng web (Compose chưa có) | Khi chạy trên máy chủ thật |
| Muse | Gọi Python Muse CLI qua bridge stdin/stdout, Playwright điều khiển Chromium | `studio/muse/python-bridge.ts`, `automation/muse/` | chưa có tài liệu ghi nhận (commit `a2d0d8e` ghi việc chuyển, không ghi lý do) | Thêm runtime Python; tiến trình con nhận toàn bộ env ([security.md](security.md#secret-và-biến-môi-trường)) | Khi Muse có API chính thức |
| File | Đĩa local ngoài git (`STUDIO_STORAGE_DIR`, media prompt) | `studio/storage.ts` | Tài liệu đặt đích S3-compatible ("File lớn có vòng đời khác bản ghi") | Không tự sao lưu; gắn với một máy | Khi chuyển sang VPS (theo tài liệu) |
| Triển khai | `dev-local.bat` trên máy nhà; Compose web + db | `dev-local.bat`, `docker-compose.yml` | Tài liệu đặt đích Compose trên VPS + GitHub Actions + GHCR | Chưa có CI, chưa có production | Khi cần truy cập ngoài LAN |
| Tasks API | Cookie phiên, bỏ token riêng (2026-11-13) | migration `remove_task_api_tokens` | `personal-workspace/memory.md` 2026-11-13 ghi việc đổi; lý do chưa có tài liệu ghi nhận | Agent phải dùng phiên của người dùng, có toàn quyền Tasks | Khi có agent chạy không người giám sát |
| Key AI | AES-256-GCM với khóa chủ trong env, hiện 4 ký tự cuối | `api-keys/secret.ts`, `studio/secret.ts` | Spec Studio, memory 2026-11-13 (reveal cần xác nhận) | Mất khóa chủ là mất mọi key; chưa có xoay khóa | Khi có nhiều người dùng |
| UI | shadcn `base-nova`, Tailwind v4, Be Vietnam Pro | `app/components.json`, `globals.css` | `design-system.md` (bản đề xuất) | Token thiếu success/warning ([design-system.md](design-system.md#khoảng-trống-và-đề-xuất)) | Khi thêm nhiều trạng thái màu |
| Dựng video | Remotion cho demo render | `worker/`, làn `render` | `youtube-studio-platform-plan.md`: Remotion nhận dữ liệu đã chuẩn bị để dựng; giấy phép Free cho ≤ 3 người (`memory.md` 2026-11-11) | Phụ thuộc điều kiện giấy phép | Khi nhóm vượt 3 người hoặc dùng thương mại |

## Ứng viên ADR

Những quyết định nên viết ADR trước, vì đã có code phụ thuộc và lý do chưa được ghi đủ **[Đề xuất]**:

1. Dùng PostgreSQL làm hàng đợi và kênh sự kiện, không Redis.
2. Chuyển Muse sang Python bridge.
3. Bỏ token Tasks, dùng cookie phiên cho agent.
4. Đĩa local thay S3 ở giai đoạn hiện tại (và điều kiện chuyển).
5. Một admin duy nhất, cấp bằng CLI.
6. Tách làn worker `main`/`login`/`render`.

Nơi đặt đề xuất: `personal-workspace/docs/adr/NNNN-<tên>.md`. Cần người dùng đồng ý vì thêm một loại tài liệu mới vào dự án.

## Mẫu ADR

```markdown
# NNNN. <Tên quyết định>

- Trạng thái: đề xuất | đã chấp nhận | bị thay bởi NNNN
- Ngày: YYYY-MM-DD

## Bối cảnh
Vấn đề gì, ràng buộc nào (quy mô, máy, ngân sách, rule repo).

## Quyết định
Chọn gì, phạm vi tới đâu.

## Phương án khác
- Phương án A: vì sao không chọn.
- Phương án B: vì sao không chọn.

## Hệ quả
- Được gì.
- Mất gì, việc phải làm thêm.
- Dấu hiệu cần xem lại.
```

## Khoảng trống và đề xuất

| Vấn đề | Đề xuất |
|---|---|
| `design-architecture.md` mục 2 trộn đích đến và hiện trạng | Thêm cột "Hiện trạng" hoặc ghi chú ngày, giữ nguyên lý do gốc |
| Lý do của Python bridge, bỏ token Tasks, làn worker không có | Viết ADR ngắn cho ba mục này trước |
| Không biết quyết định nào đã khóa | Trạng thái ADR (đề xuất / đã chấp nhận) trả lời câu này |

## Bài học và câu hỏi tự kiểm tra

Bài học: code cho biết đã chọn gì, không cho biết vì sao. Sau vài tháng, quyết định không ghi lý do sẽ bị đổi lại mà không ai nhớ cái giá đã cân nhắc.

1. Vì sao dự án vẫn dùng Prisma 7 dù spec ban đầu chọn Prisma 8?
2. Với quyết định "PostgreSQL làm hàng đợi", dấu hiệu đo được nào cho thấy cần xem lại?
3. Bỏ token Tasks đổi rủi ro gì cho agent tự động?
4. Viết phần "Phương án khác" cho quyết định lưu file trên đĩa local.
