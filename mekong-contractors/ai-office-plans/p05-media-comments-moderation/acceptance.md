# Nghiệm thu P05 · Media, bình luận và hậu kiểm

Các lệnh dưới là verification khi task thực thi, chưa chạy trong lượt tài liệu. Từ repo root bằng Node22; DB chỉ mekong_contractors_test qua harness, cần dump trước thao tác DB theo rule; không dùng dev DB.

## P05-A · Storage, upload stream và vòng đời media

Kết quả §3: Browser resize1920px webp/jpg~80% bỏ EXIF/GPS và poster; upload stream kiểm loại thật vào storage put/get /data/media. H.264mp4≤30s/25MB, quota500MB/contractor/10GB tổng, warning80%/block100%,30file/giờ/account; worker concurrency1 giữ deleted30ngày/dọn incomplete24h, không transcode/ffmpeg/sharp server/MinIO.

Asset pipeline stream vào storage put/get local /data/media, real content-type/codec/size/duration validation, slot/byte reservation nguyên tử và private read kiểm quyền. Browser-only ảnh1920px webp/jpg~80% bỏ EXIF/GPS và poster; mp4 H.264≤30giây≤25MB, không ffmpeg/sharp server/MinIO/transcode. Quota500MB/contractor,tổng10GB, warning80%/block100%,30file/giờ/account; guest không ép login. Job pg-boss concurrency1 giữ deleted media30ngày, dọn incomplete24h; lỗi upload giữ phần nhập. Không queue duyệt nội dung; processing chỉ validation kỹ thuật.

Chờ: P01-B; schema tuần tự sau P04-A.

```bash
npm --prefix mekong-contractors/app run db:migrate -- --name p05_a
npm --prefix mekong-contractors/app run db:generate
npm --prefix mekong-contractors/app run db:status
npm --prefix mekong-contractors/app run lint
npm --prefix mekong-contractors/app run typecheck
npm --prefix mekong-contractors/app run test -- tests/p05-a.test.ts
npm --prefix mekong-contractors/app run test -- tests/db/p05-a.test.ts
npm --prefix mekong-contractors/app run test:integration
npm --prefix mekong-contractors/app run test:e2e -- tests/e2e/p05-media-processing.spec.ts
npm --prefix mekong-contractors/app run test -- tests/db/p05-quota-retention.test.ts
```

Chỉ một migration mới khi delta, không sửa/đổi tên/xóa migration cũ hoặc migration_lock.toml; baseline đủ thì bỏ migration (TASK-201/601 đặc biệt), không tạo rỗng. db:generate/status/integration vẫn bắt buộc.

## P05-B · Guest comment, report và hậu kiểm API

Kết quả §3: Guest comment5/1 hiện ngay, media tách gallery; report bài/comment → Admin hide có lý do/audit, không premoderation; scope/slot/replay/private read kiểm trên server.

Guest draft/ticket/comment không login, quota5/1 mỗi submission và media tách gallery; comment hợp lệ hiện ngay. Thêm public report bài/comment và Admin report list/hide có lý do/audit; không pre-approval queue, không tự biến comment thành xác minh. Kiểm hidden-post race, submit replay và private file read; hạch toán qua asset service đã bàn giao.

Chờ: P04-A, P05-A; schema tuần tự sau P04-B.

```bash
npm --prefix mekong-contractors/app run db:migrate -- --name p05_b
npm --prefix mekong-contractors/app run db:generate
npm --prefix mekong-contractors/app run db:status
npm --prefix mekong-contractors/app run lint
npm --prefix mekong-contractors/app run typecheck
npm --prefix mekong-contractors/app run test -- tests/p05-b.test.ts
npm --prefix mekong-contractors/app run test -- tests/db/p05-b.test.ts
npm --prefix mekong-contractors/app run test:integration
```

Chỉ một migration mới khi delta, không sửa/đổi tên/xóa migration cũ hoặc migration_lock.toml; baseline đủ thì bỏ migration (TASK-201/601 đặc biệt), không tạo rỗng. db:generate/status/integration vẫn bắt buộc.

## P05-C · Bình luận công khai và Admin xử lý báo cáo

Kết quả §3: G03 guest form5/1/browser processing/lỗi giữ draft và bình luận hiện ngay; report → A02 Admin ẩn bài/comment, không queue duyệt trước.

G03 guest form/comment list/report, quota5/1 và browser xử lý media theo MEDIA-01, lỗi giữ draft; A02 danh sách báo cáo rồi Admin ẩn bài/comment. Gửi hợp lệ hiện ngay, file validating không giả usable; không màn chờ Admin duyệt trước. Tranh chấp xác thực Admin là phần chưa định quy trình, không suy ra từ report nội dung.

Chờ: P03-C, P05-B.

Browser QA / E2E: Guest gửi comment5/1 hiện ngay, vượt6ảnh/2video bị chặn; report → Admin ẩn, không pre-approval; draft giữ khi upload lỗi.

Chụp ~1440px/~390px, đặt cạnh nguồn design-spec và liệt kê mọi lệch layout/thứ tự/màu/chữ/nhãn/state; keyboard/focus/reflow, loading/empty/error. Không có report chạy thật pass thì chưa nghiệm thu UI. DS-01 giữ gate theo màn. Wireframes đã duyệt (UI-01, 2026-11-27) là nguồn so sánh; Browser QA vẫn liệt kê mọi độ lệch.

```bash
npm --prefix mekong-contractors/app run lint
npm --prefix mekong-contractors/app run typecheck
npm --prefix mekong-contractors/app run test -- tests/p05-c.test.ts
npm --prefix mekong-contractors/app run test:e2e -- tests/e2e/p05-c.spec.ts
```

