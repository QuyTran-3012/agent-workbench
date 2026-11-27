> Hoãn theo D-02 (2026-11-27): không import plan này trong đợt này.

# Yêu cầu P08 · Nhu cầu và báo giá nội bộ (hoãn)

[Quyết định 2026-11-27](../../docs/README.md#quyết-định-còn-mở) · [Business Flow §4.2](../../docs/business-flow.md#42-ba-quyết-định-cần-chốt-trước-kế-hoạch-triển-khai) · [Access](../../docs/access-and-content.md) · [Architecture](../../docs/software-architecture.md) · [System Design](../../docs/system-design.md) · [UI/UX](../../docs/ui-ux.md) · [Design System](../../docs/design-system.md)

Phạm vi: **BF-05; FR-010/013 (hoãn)**; màn/phần việc **A03/T05 hoãn D-02**. Quyết định có ngày 2026-11-27 ưu tiên hơn đoạn thiết kế/bản vẽ cũ còn ghi đề xuất.

## Quy tắc đã chốt áp dụng

D-02 hoãn: không triển khai nhu cầu/quote/award; giữ thư mục và ba key lịch sử, không import/Start. Không có prerequisite của plan active phụ thuộc P08.

DS-01 đã duyệt 2026-11-27: giữ tokens Design System v0.5; public G00–G04 forest/amber, heading Georgia; quản lý teal #0F766E và neutral. Mỗi task FE kiểm WCAG AA 4.5:1 cho chữ thường, 3:1 cho chữ lớn và viền/focus UI; axe qua @axe-core/playwright trong spec E2E đang sở hữu, fail serious/critical; Tab tới mọi control khả dụng, focus ring rõ; screenshot khoảng 1440/390 và liệt kê mọi độ lệch. Không screen-reader testing hoặc audit thủ công toàn site trong đợt này.

## Điểm chưa chốt

- Hoãn D-02 là loại khỏi phạm vi đợt này, không phải điều kiện để tự Start. DS-01 đã duyệt 2026-11-27; P08 vẫn hoãn D-02, không mở task. Bộ wireframes hiện hành đã duyệt (UI-01, 2026-11-27); P08 vẫn hoãn và A03 không có khung riêng.

## Ranh giới

D-02 hoãn nhu cầu/báo giá/award; không thêm Project riêng/timeline/nghiệm thu. Không chat/payment/e-sign/native app. Không sửa demo/, project khác hoặc .env*. Credential chỉ từ môi trường đã cấp, không đưa vào artifact. Bộ này là nguồn tài liệu, chưa triển khai/test app.
