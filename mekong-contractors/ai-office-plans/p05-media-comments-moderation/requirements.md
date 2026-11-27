# Yêu cầu P05 · Media, bình luận khách và duyệt nội dung

Phạm vi duy nhất: **BF-04/07; FR-007–009/012/015/016**. Màn hình/phạm vi: **G03, A02**.

[Business Flow](../../docs/business-flow.md) · [Phân quyền](../../docs/access-and-content.md) · [Architecture](../../docs/software-architecture.md) · [System Design](../../docs/system-design.md) · [UI/UX](../../docs/ui-ux.md) · [Design System](../../docs/design-system.md) · [Quyết định](../../docs/README.md#quyết-định-còn-mở) · [Bảng task §3](../../ai-office-plan.md#3-bảng-plan-và-task)

## Quy tắc áp dụng

- Guest comment không cần login/OTP; ticket upload chỉ cấp scope draft/post, không phải danh tính hay quyền xác thực. Comment.userId nullable.
- Mỗi submission tối đa 5 ảnh và 1 video; tính slot đồng thời, retry không nhân đôi. Media comment không nhập gallery bài; file lỗi giữ text/media hợp lệ.
- Asset intent → quarantine → finalize kiểm object → derivative usable/rejected; scanner lỗi giữ pending. Original/private file không phát public.
- Moderation bài và comment có lý do, audit riêng, không gắn comment thành xác minh chủ nhà/rating. Nếu bài bị ẩn khi gửi thì không phát hành comment vào bài đó.

Trích theo [Business Flow §1–2](../../docs/business-flow.md#1-kịch-bản-người-dùng-và-nghiệm-thu--user-scenarios--testing) và [Access and Content §1–6](../../docs/access-and-content.md#2-ma-trận-quyền). Các yêu cầu có nhãn đề xuất trong nguồn tiếp tục là đề xuất; tài liệu này không chuyển thành quyết định đã duyệt.

## Ranh giới

Không chat trong app, payment, e-sign, escrow hay native app. Khách không chấp nhận báo giá hoặc xác nhận hoàn thành. Không sửa demo/, project khác, .env*. Không suy ra byte/duration từ trần 10/2 và 5/1.

## Điểm chưa chốt

- **D-01:** P05-B moderation bài/comment và phản hồi trạng thái P05-C chờ chính sách duyệt/ẩn; không mặc định mọi bài/comment phải premoderate.
- **MEDIA-01:** P05-A và upload P05-B/C chờ byte/duration/codec, rate/quota tổng, retention và budget; 10/2 và 5/1 giữ nguyên.
- **TECH-01:** P05-A chờ storage/provider, queue/worker topology và package tương thích; không tự mua/cấu hình provider production.
- **DS-01:** P05-C chờ tokens/component hai theme và tiêu chí kiểm render.
- **UI-01:** P05-C chờ duyệt hình A02 mới; G03 dùng panel Public và board.

Theo [docs/README — Quyết định còn mở](../../docs/README.md#quyết-định-còn-mở) và [ai-office-plan §3 — Điểm duyệt còn mở](../../ai-office-plan.md#3-bảng-plan-và-task). Không đề xuất phương án đóng các cổng này. Quyết định không liệt kê chỉ không chặn trực tiếp lát này; không có nghĩa đã đóng toàn dự án.
