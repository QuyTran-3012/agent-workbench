# Yêu cầu P09 · Tiến độ và hoàn thành

Phạm vi duy nhất: **BF-06; FR-011**. Màn hình/phạm vi: **A04, T06, G04**.

[Business Flow](../../docs/business-flow.md) · [Phân quyền](../../docs/access-and-content.md) · [Architecture](../../docs/software-architecture.md) · [System Design](../../docs/system-design.md) · [UI/UX](../../docs/ui-ux.md) · [Design System](../../docs/design-system.md) · [Quyết định](../../docs/README.md#quyết-định-còn-mở) · [Bảng task §3](../../ai-office-plan.md#3-bảng-plan-và-task)

## Quy tắc áp dụng

- Project nội bộ khác ShowcasePost; contractor đúng assignment cập nhật mốc và đề nghị hoàn thành, Admin xử lý nội bộ. Customer không sửa/duyệt mốc hoặc xác nhận hoàn thành.
- PublicProgress là allowlist riêng, không trả nguyên Project, báo giá, địa chỉ riêng hoặc private asset. Mapping bài–tiến độ phải rõ, không suy đoán bằng tên/ảnh.
- Giữ P09-A cả nội bộ và projection; phần public chờ D-03. P09-C chờ D-03; không thay G04 bằng endpoint đọc hồ sơ nội bộ khi policy chưa chốt.

Trích theo [Business Flow §1–2](../../docs/business-flow.md#1-kịch-bản-người-dùng-và-nghiệm-thu--user-scenarios--testing) và [Access and Content §1–6](../../docs/access-and-content.md#2-ma-trận-quyền). Các yêu cầu có nhãn đề xuất trong nguồn tiếp tục là đề xuất; tài liệu này không chuyển thành quyết định đã duyệt.

## Ranh giới

Không chat trong app, payment, e-sign, escrow hay native app. Khách không chấp nhận báo giá hoặc xác nhận hoàn thành. Không sửa demo/, project khác, .env*. Không suy ra byte/duration từ trần 10/2 và 5/1.

## Điểm chưa chốt

- **D-02:** P09-A/B phần Admin ghi nhận hoàn thành ngoài website chờ quy trình D-02 từ P08; nhà thầu chỉ đề nghị.
- **D-03:** P09-A phần projection và quyền xuất bản A04 ở P09-B chờ trường/người xem/đường tìm; P09-C toàn bộ public progress chờ D-03. Nội bộ P09-A không bị suy thành public.
- **MEDIA-01:** P09-A/B/C phần media projection chỉ dùng asset đã được duyệt qua pipeline; chờ cấu hình media liên quan nếu chưa đóng.
- **TECH-01:** P09-A chờ adapter/topology persistence và public cache tương ứng.
- **DS-01:** P09-B/C chờ timeline/form/badge, tokens và kiểm render.
- **UI-01:** P09-B chờ duyệt hình T06/A04 mới; P09-C G04 chỉ có chữ, cần chốt cách kiểm/vẽ bổ sung.

Theo [docs/README — Quyết định còn mở](../../docs/README.md#quyết-định-còn-mở) và [ai-office-plan §3 — Điểm duyệt còn mở](../../ai-office-plan.md#3-bảng-plan-và-task). Không đề xuất phương án đóng các cổng này. Quyết định không liệt kê chỉ không chặn trực tiếp lát này; không có nghĩa đã đóng toàn dự án.
