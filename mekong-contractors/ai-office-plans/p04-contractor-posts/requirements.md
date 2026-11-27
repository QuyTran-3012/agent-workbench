# Yêu cầu P04 · Bài công trình nhà thầu

Phạm vi duy nhất: **BF-02; FR-002/003/004**. Màn hình/phạm vi: **T02–T03**.

[Business Flow](../../docs/business-flow.md) · [Phân quyền](../../docs/access-and-content.md) · [Architecture](../../docs/software-architecture.md) · [System Design](../../docs/system-design.md) · [UI/UX](../../docs/ui-ux.md) · [Design System](../../docs/design-system.md) · [Quyết định](../../docs/README.md#quyết-định-còn-mở) · [Bảng task §3](../../ai-office-plan.md#3-bảng-plan-và-task)

## Quy tắc áp dụng

- Owner contractor đã approved/active mới CRUD bài Title/detail, nháp và revision; stale expectedVersion bị từ chối. Sửa nháp không sửa đè revision đã xác nhận.
- Mỗi bài tối đa 10 ảnh và 2 video riêng từng loại, tính cả slot còn giữ khi gửi đồng thời; không bắt tải đủ. Media comment không thuộc gallery bài.
- P04-A nháp/revision độc lập policy publication. P04-B xuất bản/ẩn theo D-01; public read chỉ chọn revision đủ điều kiện. T03 giữ input hợp lệ khi upload lỗi.

Trích theo [Business Flow §1–2](../../docs/business-flow.md#1-kịch-bản-người-dùng-và-nghiệm-thu--user-scenarios--testing) và [Access and Content §1–6](../../docs/access-and-content.md#2-ma-trận-quyền). Các yêu cầu có nhãn đề xuất trong nguồn tiếp tục là đề xuất; tài liệu này không chuyển thành quyết định đã duyệt.

## Ranh giới

Không chat trong app, payment, e-sign, escrow hay native app. Khách không chấp nhận báo giá hoặc xác nhận hoàn thành. Không sửa demo/, project khác, .env*. Không suy ra byte/duration từ trần 10/2 và 5/1.

## Điểm chưa chốt

- **D-01:** P04-B và publish/hide ở P04-C chờ policy hiện bài và hiệu lực revision/xác nhận; P04-A nháp/revision không chờ policy xuất bản.
- **MEDIA-01:** P04-B và upload/quota UI P04-C chờ byte/duration/codec, quota tổng, retention/budget qua P05-A; 10/2 đã chốt.
- **TECH-01:** P04-B chờ storage/worker adapter liên quan; P04-A dùng persistence nền đã bàn giao.
- **DS-01:** P04-C chờ tokens/component và kiểm render.
- **UI-01:** P04-C chờ duyệt hình T02 mới; T03 dùng panel Nhà thầu và board, khung D-01 không giải quyết policy.

Theo [docs/README — Quyết định còn mở](../../docs/README.md#quyết-định-còn-mở) và [ai-office-plan §3 — Điểm duyệt còn mở](../../ai-office-plan.md#3-bảng-plan-và-task). Không đề xuất phương án đóng các cổng này. Quyết định không liệt kê chỉ không chặn trực tiếp lát này; không có nghĩa đã đóng toàn dự án.
