# Yêu cầu P06 · Yêu thích

Phạm vi duy nhất: **BF-09; FR-018/020–022**. Màn hình/phạm vi: **Nút ở G02, C02**.

[Business Flow](../../docs/business-flow.md) · [Phân quyền](../../docs/access-and-content.md) · [Architecture](../../docs/software-architecture.md) · [System Design](../../docs/system-design.md) · [UI/UX](../../docs/ui-ux.md) · [Design System](../../docs/design-system.md) · [Quyết định](../../docs/README.md#quyết-định-còn-mở) · [Bảng task §3](../../ai-office-plan.md#3-bảng-plan-và-task)

## Quy tắc áp dụng

- Customer ID lấy từ session; GET/PUT/DELETE chỉ danh sách mình, unique customer–contractor và idempotent khi retry. Không public cache danh sách.
- Guest xem G02 tự do; khi bấm lưu mới login rồi về đúng contractor, hoàn tất lưu chủ động. Lưu không xác thực công trình, thuê thầu hay accept quote.
- C02 xem/bỏ lưu riêng từng khách; nhà thầu không còn public hiện không khả dụng mà không lộ dữ liệu đã ẩn.

Trích theo [Business Flow §1–2](../../docs/business-flow.md#1-kịch-bản-người-dùng-và-nghiệm-thu--user-scenarios--testing) và [Access and Content §1–6](../../docs/access-and-content.md#2-ma-trận-quyền). Các yêu cầu có nhãn đề xuất trong nguồn tiếp tục là đề xuất; tài liệu này không chuyển thành quyết định đã duyệt.

## Ranh giới

Không chat trong app, payment, e-sign, escrow hay native app. Khách không chấp nhận báo giá hoặc xác nhận hoàn thành. Không sửa demo/, project khác, .env*. Không suy ra byte/duration từ trần 10/2 và 5/1.

## Điểm chưa chốt

- **TECH-01:** P06-A sử dụng auth/persistence của P02-A; phần tương ứng TECH-01 chưa đóng phải chờ, không chọn stack mới.
- **DS-01:** P06-B chờ FavoriteButton/FavoritesList và trạng thái render.
- **UI-01:** P06-B phần nút G02 chờ duyệt hình G02 mới; C02 dùng panel Customer hiện có.

Theo [docs/README — Quyết định còn mở](../../docs/README.md#quyết-định-còn-mở) và [ai-office-plan §3 — Điểm duyệt còn mở](../../ai-office-plan.md#3-bảng-plan-và-task). Không đề xuất phương án đóng các cổng này. Quyết định không liệt kê chỉ không chặn trực tiếp lát này; không có nghĩa đã đóng toàn dự án.
