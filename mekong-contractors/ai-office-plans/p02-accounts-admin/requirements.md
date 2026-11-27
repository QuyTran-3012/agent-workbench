# Yêu cầu P02 · Tài khoản, nhà thầu và Admin

Phạm vi duy nhất: **BF-01; FR-001/002/014/018/020**. Màn hình/phạm vi: **C01, C05, T01, A01, A05**.

[Business Flow](../../docs/business-flow.md) · [Phân quyền](../../docs/access-and-content.md) · [Architecture](../../docs/software-architecture.md) · [System Design](../../docs/system-design.md) · [UI/UX](../../docs/ui-ux.md) · [Design System](../../docs/design-system.md) · [Quyết định](../../docs/README.md#quyết-định-còn-mở) · [Bảng task §3](../../ai-office-plan.md#3-bảng-plan-và-task)

## Quy tắc áp dụng

- Tài khoản khách chỉ được cấp role customer từ server; không tự chọn contractor/Admin. Contractor pending/rejected/suspended không được login quản lý; revoke có hiệu lực với phiên đang mở.
- Admin duyệt/từ chối/đình chỉ có lý do và audit; owner chỉ sửa hồ sơ mình. Cách tiếp nhận và bổ sung hồ sơ chưa chốt, không thêm trang đăng ký contractor công khai.
- C01 giữ target verify/favorite an toàn; login không tự xác nhận công trình. C05 quản lý phiên và bảo mật, không cấp quyền thi công.

Trích theo [Business Flow §1–2](../../docs/business-flow.md#1-kịch-bản-người-dùng-và-nghiệm-thu--user-scenarios--testing) và [Access and Content §1–6](../../docs/access-and-content.md#2-ma-trận-quyền). Các yêu cầu có nhãn đề xuất trong nguồn tiếp tục là đề xuất; tài liệu này không chuyển thành quyết định đã duyệt.

## Ranh giới

Không chat trong app, payment, e-sign, escrow hay native app. Khách không chấp nhận báo giá hoặc xác nhận hoàn thành. Không sửa demo/, project khác, .env*. Không suy ra byte/duration từ trần 10/2 và 5/1.

## Điểm chưa chốt

- **TECH-01:** P02-A chờ lựa chọn auth/version và tương thích adapter; P02-B chờ phần persistence/auth còn liên quan. P01 có nền Next.js/Prisma không đồng nghĩa toàn bộ TECH-01 đã chốt.
- **DS-01:** P02-C/D chờ tokens, palette và tiêu chí kiểm giao diện render tương ứng.
- **UI-01:** P02-C/D chờ duyệt hình C01/C05/T01/A05 mới; A01 đối chiếu panel Admin hiện có.

Theo [docs/README — Quyết định còn mở](../../docs/README.md#quyết-định-còn-mở) và [ai-office-plan §3 — Điểm duyệt còn mở](../../ai-office-plan.md#3-bảng-plan-và-task). Không đề xuất phương án đóng các cổng này. Quyết định không liệt kê chỉ không chặn trực tiếp lát này; không có nghĩa đã đóng toàn dự án.
