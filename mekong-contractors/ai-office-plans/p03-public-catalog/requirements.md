# Yêu cầu P03 · Trang chủ và danh mục công khai

Phạm vi duy nhất: **BF-03; FR-005/006/017**. Màn hình/phạm vi: **G00–G03**.

[Business Flow](../../docs/business-flow.md) · [Phân quyền](../../docs/access-and-content.md) · [Architecture](../../docs/software-architecture.md) · [System Design](../../docs/system-design.md) · [UI/UX](../../docs/ui-ux.md) · [Design System](../../docs/design-system.md) · [Quyết định](../../docs/README.md#quyết-định-còn-mở) · [Bảng task §3](../../ai-office-plan.md#3-bảng-plan-và-task)

## Quy tắc áp dụng

- Danh sách → profile → bài công khai không login; hồ sơ chỉ tập hợp bài thuộc nhà thầu đó. Bài ẩn/nháp không trả nội dung qua link cũ.
- DTO công khai không chứa giấy tờ, giá, địa chỉ riêng hoặc danh tính khách chưa được phép công khai. Filter địa bàn/dịch vụ và phân trang theo allowlist.
- Liên hệ là phone/Zalo; G00 chỉ hiện từng nút khi có đích chính thức. Không dùng ảnh/copy minh họa như dữ liệu thật. P05/P06/P07 sở hữu phần bổ sung comment/favorite/verification.

Trích theo [Business Flow §1–2](../../docs/business-flow.md#1-kịch-bản-người-dùng-và-nghiệm-thu--user-scenarios--testing) và [Access and Content §1–6](../../docs/access-and-content.md#2-ma-trận-quyền). Các yêu cầu có nhãn đề xuất trong nguồn tiếp tục là đề xuất; tài liệu này không chuyển thành quyết định đã duyệt.

## Ranh giới

Không chat trong app, payment, e-sign, escrow hay native app. Khách không chấp nhận báo giá hoặc xác nhận hoàn thành. Không sửa demo/, project khác, .env*. Không suy ra byte/duration từ trần 10/2 và 5/1.

## Điểm chưa chốt

- **D-01:** P03-B/C chờ policy publication từ P04-B cho bài đủ điều kiện; nhãn/danh tính verification do P07 sở hữu, không tự suy ra.
- **MEDIA-01:** P03-B/C chờ pipeline derivative đủ điều kiện từ P04-B/P05-A; không tự chọn chuẩn media hoặc cho xem original.
- **TECH-01:** P03-B chờ adapter/provider đọc public và cache có liên quan chưa chốt.
- **DS-01:** P03-A/C chờ brand/token và mức kiểm render của public components v0.5.
- **UI-01:** P03-C chờ duyệt hình G01/G02 mới; P03-A chờ duyệt G00 chi tiết/assets/copy theo cột Chờ.

Theo [docs/README — Quyết định còn mở](../../docs/README.md#quyết-định-còn-mở) và [ai-office-plan §3 — Điểm duyệt còn mở](../../ai-office-plan.md#3-bảng-plan-và-task). Không đề xuất phương án đóng các cổng này. Quyết định không liệt kê chỉ không chặn trực tiếp lát này; không có nghĩa đã đóng toàn dự án.
