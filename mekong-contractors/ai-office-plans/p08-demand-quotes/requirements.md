# Yêu cầu P08 · Nhu cầu và báo giá nội bộ

Phạm vi duy nhất: **BF-05; FR-010/013**. Màn hình/phạm vi: **A03, T05**.

[Business Flow](../../docs/business-flow.md) · [Phân quyền](../../docs/access-and-content.md) · [Architecture](../../docs/software-architecture.md) · [System Design](../../docs/system-design.md) · [UI/UX](../../docs/ui-ux.md) · [Design System](../../docs/design-system.md) · [Quyết định](../../docs/README.md#quyết-định-còn-mở) · [Bảng task §3](../../ai-office-plan.md#3-bảng-plan-và-task)

## Quy tắc áp dụng

- Admin tiếp nhận/phân phối theo D-02; contractor approved/active chỉ xem đúng invitation và gửi quote của mình, không xem giá đối thủ.
- Quote có phiên bản, submitted bất biến; tiền decimal chính xác, JSON chuỗi. Admin ghi nhận thỏa thuận ngoài website, không quyết định thay khách.
- Transaction award kiểm version/state/hiệu lực và unique request, tạo project/audit/outbox cùng transaction. Customer không có accept quote hoặc completion confirmation.

Trích theo [Business Flow §1–2](../../docs/business-flow.md#1-kịch-bản-người-dùng-và-nghiệm-thu--user-scenarios--testing) và [Access and Content §1–6](../../docs/access-and-content.md#2-ma-trận-quyền). Các yêu cầu có nhãn đề xuất trong nguồn tiếp tục là đề xuất; tài liệu này không chuyển thành quyết định đã duyệt.

## Ranh giới

Không chat trong app, payment, e-sign, escrow hay native app. Khách không chấp nhận báo giá hoặc xác nhận hoàn thành. Không sửa demo/, project khác, .env*. Không suy ra byte/duration từ trần 10/2 và 5/1.

## Điểm chưa chốt

- **D-02:** P08-A quy trình tiếp nhận/invitation/quote/award và P08-B/C thao tác tương ứng chờ D-02; không coi luồng đề xuất là quy trình được duyệt.
- **TECH-01:** P08-A chờ persistence/outbox adapter tương ứng; không tự chọn provider/topology.
- **DS-01:** P08-B/C chờ InternalQuotePanel, form/bảng, tokens và kiểm render.
- **UI-01:** P08-B A03 chỉ có chữ, cần chốt cách kiểm/vẽ bổ sung; P08-C chờ duyệt hình T05 mới.

Theo [docs/README — Quyết định còn mở](../../docs/README.md#quyết-định-còn-mở) và [ai-office-plan §3 — Điểm duyệt còn mở](../../ai-office-plan.md#3-bảng-plan-và-task). Không đề xuất phương án đóng các cổng này. Quyết định không liệt kê chỉ không chặn trực tiếp lát này; không có nghĩa đã đóng toàn dự án.
