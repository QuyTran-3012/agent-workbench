# Nghiệm thu P05 · Media, bình luận và hậu kiểm

Các lệnh dưới là verification khi task thực thi, chưa chạy trong lượt tài liệu. Từ repo root bằng Node22; DB chỉ mekong_contractors_test qua harness, cần dump trước thao tác DB theo rule; không dùng dev DB.

## P05-A · Storage, upload stream và vòng đời media

Kết quả §3: Browser resize 1920 px webp/jpg~80% bỏ EXIF/GPS và poster; upload stream kiểm loại thật vào storage put/get /data/media. H.264 mp4≤ 30 s/25 MB, quota 500 MB/contractor/10 GB tổng, warning 80%/block 100%, 30 file/giờ/account; worker concurrency 1 giữ deleted 30 ngày/dọn incomplete 24 h, không transcode/ffmpeg/sharp server/MinIO.

Asset pipeline stream vào storage put/get local /data/media, real content-type/codec/size/duration validation, slot/byte reservation nguyên tử và private read kiểm quyền. Browser-only ảnh 1920 px webp/jpg~80% bỏ EXIF/GPS và poster; mp4 H.264≤ 30 giây≤ 25 MB, không ffmpeg/sharp server/MinIO/transcode. Quota 500 MB/contractor, tổng 10 GB, warning 80%/block 100%, 30 file/giờ/account; guest không ép login. Job pg-boss concurrency 1 giữ deleted media 30 ngày, dọn incomplete 24 h; lỗi upload giữ phần nhập. Không queue duyệt nội dung; processing chỉ validation kỹ thuật.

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

Kết quả §3: Guest comment 5/1 hiện ngay, media tách gallery; report bài/comment → Admin hide có lý do/audit, không premoderation; scope/slot/replay/private read kiểm trên server; thêm reason Tranh chấp xác thực đã duyệt 2026-11-27, model/validation/list DTO.

Guest draft/ticket/comment không login, quota 5/1 mỗi submission và media tách gallery; comment hợp lệ hiện ngay. Thêm public report bài/comment và Admin report list/hide có lý do/audit; không pre-approval queue, không tự biến comment thành xác minh. Kiểm hidden-post race, submit replay và private file read; hạch toán qua asset service đã bàn giao.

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

Test trong `tests/db/p05-b.test.ts`: Report reason Tranh chấp xác thực được validate/lưu/list đúng post, không tự gỡ hoặc xác thực bài. Quy trình này đã duyệt 2026-11-27.

## P05-C · Bình luận công khai và Admin xử lý báo cáo

Kết quả §3: G03 guest form 5/1/browser processing/lỗi giữ draft và bình luận hiện ngay; report → A02 Admin ẩn bài/comment, không queue duyệt trước. Tranh chấp xác thực đã duyệt 2026-11-27: ReportForm reason và A04 Gỡ xác thực có lý do gọi API P07-A; không màn mới.

G03 guest form/comment list/report, quota 5/1 và browser xử lý media theo MEDIA-01, lỗi giữ draft; A02 danh sách báo cáo rồi Admin ẩn bài/comment. Gửi hợp lệ hiện ngay, file validating không giả usable; không màn chờ Admin duyệt trước. Tranh chấp xác thực đã duyệt 2026-11-27: dùng Báo cáo với reason Tranh chấp xác thực, Admin xử lý tại A02/A04, không màn mới. Admin chỉ có thêm Gỡ xác thực, không xác thực thay khách: reason bắt buộc, transaction chuyển verification revoked + bài Đã xong chưa xác thực + VerificationEvent/audit, queue email cho contractor và verifier. Sau revoke contractor được mời email khác hoặc mời lại cùng khách trên record postId cũ; liên hệ hai bên ngoài app qua email/phone, không chat và không SLA.

Chờ: P03-C, P05-B, P07-A (API gỡ xác thực).

Browser QA / E2E: Guest gửi comment 5/1 hiện ngay, vượt 6 ảnh/2 video bị chặn; report → Admin ẩn, không pre-approval; draft giữ khi upload lỗi.

Chụp ~1440 px/~390 px, đặt cạnh nguồn design-spec và liệt kê mọi lệch layout/thứ tự/màu/chữ/nhãn/state; keyboard/focus/reflow, loading/empty/error. Không có report chạy thật pass thì chưa nghiệm thu UI. DS-01 đã duyệt 2026-11-27, áp mức kiểm FE đã chốt theo màn. Wireframes đã duyệt (UI-01, 2026-11-27) là nguồn so sánh; Browser QA vẫn liệt kê mọi độ lệch.

```bash
npm --prefix mekong-contractors/app run lint
npm --prefix mekong-contractors/app run typecheck
npm --prefix mekong-contractors/app run test -- tests/p05-c.test.ts
npm --prefix mekong-contractors/app run test:e2e -- tests/e2e/p05-c.spec.ts
npm --prefix mekong-contractors/app run test:e2e -- tests/e2e/p05-c.spec.ts --grep "axe serious-critical"
```


DS-01 đã duyệt 2026-11-27: giữ tokens Design System v0.5; public G00–G04 forest/amber, heading Georgia; quản lý teal #0F766E và neutral. Mỗi task FE kiểm WCAG AA 4.5:1 cho chữ thường, 3:1 cho chữ lớn và viền/focus UI; axe qua @axe-core/playwright trong spec E2E đang sở hữu, fail serious/critical; Tab tới mọi control khả dụng, focus ring rõ; screenshot khoảng 1440/390 và liệt kê mọi độ lệch. Không screen-reader testing hoặc audit thủ công toàn site trong đợt này.

Trong `tests/e2e/p05-c.spec.ts` thêm case `axe serious-critical`: AxeBuilder qua @axe-core/playwright, tags wcag2a/wcag2aa/wcag21a/wcag21aa/wcag22aa; kiểm mỗi route được giao với đúng role/fixture, fail serious/critical. Tab qua các control khả dụng, focus rõ; kiểm tương phản theo ngưỡng đã duyệt, không screen-reader/full-site manual audit. @axe-core/playwright phải có từ TASK-201 đã merge.

D-01 đã duyệt 2026-11-27: G03 chọn Báo cáo → Tranh chấp xác thực; Admin mở A02/A04, nhập reason → Gỡ xác thực → trạng thái/unavailable feedback đúng kết quả, audit và hai email queued. Case `admin revokes verification after dispute report` nằm trong spec `tests/e2e/p05-c.spec.ts` đã sở hữu. Nút mới so theo chữ, chưa có trong A04 PNG đã duyệt; không route/screen mới. Chờ TASK-701 merge, P07-C không sửa Admin files.
