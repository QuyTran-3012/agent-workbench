# Nghiệm thu P03 · Trang chủ và danh mục công khai

Đây là tiêu chí cần chạy khi triển khai; chưa có kết quả test. Lệnh chạy từ repo root bằng Node 22.

Các test DB mới tên `tests/db/pXX-y.test.ts` (không đặt tên `integration.test.ts` vì script `test` loại tên đó), tự gọi harness của P01, chỉ dùng `mekong_contractors_test`. `test:integration` hiện chỉ chạy `tests/db/integration.test.ts`; không truyền file mới làm positional argument vào runner. Trước thao tác DB cần dump theo rule thực thi; thiếu DB test hoặc credential được cấp thì dừng phần DB.

## P03-A · Trang chủ thương hiệu

G00 có CTA, hero responsive, metadata và liên kết public. Chỉ hiển thị liên hệ chính thức khi đã cấu hình.

Chờ nguyên văn §3: **P01-C, duyệt G00**. Phần bị cổng quyết định chặn phải ghi rõ chưa hoàn tất, không báo pass thay policy.

Kịch bản Browser QA / E2E: G00 desktop/mobile, menu, CTA/liên hệ và metadata. So ảnh chụp desktop với `brand-homepage-concept.png`, mobile với phần mobile của `brand-homepage.png`, ghi từng chỗ lệch.

Kiểm thêm 401/403/404 an toàn, 409 stale state khi liên quan, loading/empty/error, keyboard/focus, desktop ~1440px và mobile ~390px. Mở ảnh/panel trong design-spec.md; đặt ảnh chụp cạnh nguồn và liệt kê từng lệch bố cục/thứ tự/màu/chữ/nhãn/trạng thái, giải thích mọi lệch. Không có report chạy thật pass thì chưa nghiệm thu UI.

```bash
npm --prefix mekong-contractors/app run lint
npm --prefix mekong-contractors/app run typecheck
npm --prefix mekong-contractors/app run test -- tests/p03-a.test.ts
npm --prefix mekong-contractors/app run test:e2e -- tests/e2e/p03-a.spec.ts
```

## P03-B · Public read API và projection

Filter theo địa bàn/dịch vụ, phân trang và DTO bài đã xuất bản. Kiểm bài ẩn/nháp và trường riêng tư.

Chờ nguyên văn §3: **P02-B cho profile, P04-B cho bài**. Phần bị cổng quyết định chặn phải ghi rõ chưa hoàn tất, không báo pass thay policy.

```bash
npm --prefix mekong-contractors/app run lint
npm --prefix mekong-contractors/app run typecheck
npm --prefix mekong-contractors/app run test -- tests/p03-b.test.ts
npm --prefix mekong-contractors/app run test -- tests/db/p03-b.test.ts
npm --prefix mekong-contractors/app run test:integration
```

## P03-C · Danh sách, profile và trang bài

G01/G02/G03 xem được khi chưa login, trạng thái rỗng/lỗi, gallery và phone/Zalo. P05, P06, P07 gắn bổ sung vào phần giao diện do chúng sở hữu.

Chờ nguyên văn §3: **P01-C, P03-B**. Phần bị cổng quyết định chặn phải ghi rõ chưa hoàn tất, không báo pass thay policy.

Kịch bản Browser QA / E2E: Guest lọc danh sách, mở profile/bài, kiểm empty state và gallery. Header, nav và kiểu chữ khớp G00; G03 so với panel Public của wireframe.

Kiểm thêm 401/403/404 an toàn, 409 stale state khi liên quan, loading/empty/error, keyboard/focus, desktop ~1440px và mobile ~390px. Mở ảnh/panel trong design-spec.md; đặt ảnh chụp cạnh nguồn và liệt kê từng lệch bố cục/thứ tự/màu/chữ/nhãn/trạng thái, giải thích mọi lệch. Không có report chạy thật pass thì chưa nghiệm thu UI.

```bash
npm --prefix mekong-contractors/app run lint
npm --prefix mekong-contractors/app run typecheck
npm --prefix mekong-contractors/app run test -- tests/p03-c.test.ts
npm --prefix mekong-contractors/app run test:e2e -- tests/e2e/p03-c.spec.ts
```
