# Yêu cầu P07 · Xác thực công trình

Phạm vi duy nhất: **BF-08; FR-018–020/023**. Màn hình/phạm vi: **T04, C03–C04, trạng thái G03/T02**.

[Business Flow](../../docs/business-flow.md) · [Phân quyền](../../docs/access-and-content.md) · [Architecture](../../docs/software-architecture.md) · [System Design](../../docs/system-design.md) · [UI/UX](../../docs/ui-ux.md) · [Design System](../../docs/design-system.md) · [Quyết định](../../docs/README.md#quyết-định-còn-mở) · [Bảng task §3](../../ai-office-plan.md#3-bảng-plan-và-task)

## Quy tắc áp dụng

- Login chỉ là điều kiện cần; phản hồi cần đúng customer/eligibility, đúng bài/revision và trạng thái còn hợp lệ. Không coi mở link/login là đồng ý.
- Xác nhận/từ chối ghi response unique, thời điểm và lịch sử không sửa đè; replay vẫn kiểm quyền. Sửa nháp khác xuất bản revision mới; nhãn không lan sang bài khác.
- Tách nhãn Admin approval, publication, customer verification. Pending/declined/expired không được coi confirmed; không tự công khai tên/email/phone khách.
- Contractor không tự xác nhận bài mình; Admin không phản hồi thay khách. Xác thực không chuyển project completed hoặc accept quote.

Trích theo [Business Flow §1–2](../../docs/business-flow.md#1-kịch-bản-người-dùng-và-nghiệm-thu--user-scenarios--testing) và [Access and Content §1–6](../../docs/access-and-content.md#2-ma-trận-quyền). Các yêu cầu có nhãn đề xuất trong nguồn tiếp tục là đề xuất; tài liệu này không chuyển thành quyết định đã duyệt.

## Ranh giới

Không chat trong app, payment, e-sign, escrow hay native app. Khách không chấp nhận báo giá hoặc xác nhận hoàn thành. Không sửa demo/, project khác, .env*. Không suy ra byte/duration từ trần 10/2 và 5/1.

## Điểm chưa chốt

- **D-01:** P07-A eligibility/bằng chứng/gán khách, revision/tranh chấp và public identity chờ D-01; P07-B câu xác nhận/người nhận và P07-C nhãn hiện hành/danh tính public cùng chờ.
- **MEDIA-01:** P07-B phần đọc media revision chỉ dùng derivative từ P04/P05 đã đủ điều kiện; không chọn chuẩn evidence upload mới khi MEDIA-01 còn mở.
- **TECH-01:** P07-A chờ auth/persistence/notification adapter tương ứng từ nền; không tự chọn provider.
- **DS-01:** P07-B/C chờ panel/badge, token và mức kiểm render.
- **UI-01:** P07-B chờ duyệt hình T04/C03 mới; C04 dùng panel Customer; P07-C phần T02 chờ duyệt hình mới.

Theo [docs/README — Quyết định còn mở](../../docs/README.md#quyết-định-còn-mở) và [ai-office-plan §3 — Điểm duyệt còn mở](../../ai-office-plan.md#3-bảng-plan-và-task). Không đề xuất phương án đóng các cổng này. Quyết định không liệt kê chỉ không chặn trực tiếp lát này; không có nghĩa đã đóng toàn dự án.
