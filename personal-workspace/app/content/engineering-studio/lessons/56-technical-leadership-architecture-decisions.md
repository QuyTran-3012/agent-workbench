# Phần 10: Senior: ra quyết định và dẫn dắt

Viết ADR/RFC, giải quyết nợ kỹ thuật, kiến trúc di chuyển Strangler Fig, FinOps và dẫn dắt kỹ thuật.

> **Thời gian:** Tuần 18–19

## Mục tiêu

- Kỹ năng soạn thảo ADR (Architecture Decision Record) và RFC (Request for Comments) chuẩn mực.
- Ma trận quyết định Build vs Buy: Đánh giá chi phí sở hữu lâu dài (Total Cost of Ownership - TCO).
- Đo lường, phân loại và thuyết phục ban lãnh đạo đầu tư trả nợ kỹ thuật (Technical Debt).
- Mẫu thiết kế di chuyển hệ thống lớn Strangler Fig: Dual Write, Phân tích Shadow Traffic, Rollback.
- Kiến thức FinOps: Tối ưu chi phí đám mây, loại bỏ tài nguyên lãng phí.
- Văn hóa review thiết kế hệ thống, hướng dẫn và giao việc hiệu quả cho các thành viên trong team.
- Viết 2 ADR cho các quyết định kiến trúc đã thực thi trong Personal Workspace.
- Viết 1 RFC cho một thay đổi kiến trúc lớn, gửi cho một người hoặc AI phản biện.
- Lập kế hoạch di chuyển Strangler Fig từng bước chi tiết.

## Kỹ năng Dẫn dắt Kỹ thuật: ADR, RFC, Build vs Buy, Nợ Kỹ thuật & Strangler Fig

> **Thời lượng:** 4 giờ

Một Senior / Staff Engineer cần bổ sung cho kỹ năng triển khai năng lực ra quyết định, giao tiếp và dẫn dắt nhóm. Một quyết định kiến trúc sai lầm có thể khiến toàn bộ công ty trả giá bằng hàng tháng làm lại hệ thống. Mọi quyết định kỹ thuật lớn đều phải được ghi lại bằng ADR: nêu rõ bối cảnh, các phương án đã xem xét, lý do chọn phương án này và cái giá phải đánh đổi.

### Danh mục trọng tâm
- [ ] ADR và RFC: khi nào cần, viết thế nào cho người khác review được
- [ ] Build vs buy, chọn công nghệ, chi phí sở hữu lâu dài
- [ ] Nợ kỹ thuật: đo, ưu tiên, thuyết phục để trả nợ
- [ ] Migration hệ thống lớn: strangler fig, chạy song song, dual write, rollback
- [ ] Chi phí đám mây (FinOps) ở mức cơ bản
- [ ] Review thiết kế của người khác, hướng dẫn và giao việc trong team
- [ ] Làm việc với product, design, các team khác: thống nhất phạm vi và đánh đổi

### Ví dụ thực tế: ADR Chọn Better Auth & Prisma trong Personal Workspace

Trong ví dụ ADR của Personal Workspace, quyết định sử dụng Better Auth và Prisma ORM được lưu trong `design-architecture.md`. ADR nêu rõ: Chọn Better Auth vì hỗ trợ email/password native, session quản lý an toàn trong PostgreSQL, adapter Prisma chính thức và kiểm tra quyền tập trung; đánh đổi là phải pin Prisma 7.10.1 do Better Auth chưa hỗ trợ Prisma 8.

### Điểm cốt lõi
- Nếu bạn không thể thuyết phục ban lãnh đạo trả nợ kỹ thuật bằng ngôn ngữ kinh doanh (rủi ro downtime, tốc độ ra mắt tính năng mới, chi phí vận hành), việc xin thời gian refactor sẽ khó có cơ sở để được ưu tiên.
- Strangler Fig giảm phạm vi rủi ro bằng cách thay thế từng phần và cho phép kiểm chứng, rollback theo đợt. Mức an toàn còn phụ thuộc định tuyến, đồng bộ dữ liệu và khả năng vận hành song song; Big Bang Rewrite vẫn cần được so sánh theo bối cảnh.

### Cạm bẫy & Đánh đổi
- Hội chứng 'Not Invented Here' (NIH): Cố gắng tự code lại thư viện auth hoặc message broker thay vì dùng các giải pháp mã nguồn mở đã được kiểm chứng qua hàng triệu người dùng.

## 2 ADR, 1 RFC Lớn & Kế hoạch Strangler Fig

> **Thời lượng:** 4 giờ

Bộ tài liệu mẫu mực thể hiện năng lực lãnh đạo kỹ thuật của Senior Engineer: Lập luận chặt chẽ, số liệu rõ ràng, kế hoạch phân kỳ từng đợt và cơ chế kiểm soát rủi ro.

### Điểm cốt lõi
- Tài liệu kỹ thuật tốt giúp tiết kiệm thời gian họp tranh luận lặp lại.

## Từ vựng kỹ thuật

| Thuật ngữ | Tiếng Việt | Định nghĩa |
|---|---|---|
| **Strangler Fig Pattern** | Mẫu thay thế dần hệ thống cũ | Chiến lược thay thế từng phần một hệ thống cũ (Monolith) bằng hệ thống mới (Modular/Microservices) thông qua một Reverse Proxy/API Gateway định tuyến từng endpoint, thay vì thay mới toàn bộ trong một lần (Big Bang Rewrite). |

## Thực hành

### Sản phẩm bàn giao: Bộ tài liệu gồm 2 ADR, 1 RFC đã qua review và 1 Migration Plan
Minh chứng kỹ năng giao tiếp kiến trúc và ra quyết định kỹ thuật chuẩn Senior.

## Kiểm tra tự đánh giá

1. Soạn một mẫu ADR ngắn gồm 5 phần: Title, Status, Context, Decision, Consequences.
2. Làm thế nào để xử lý khi hai team kỹ thuật có nhu cầu thiết kế kiến trúc hoàn toàn trái ngược nhau?

## Tài liệu tham khảo
- Nguồn: system-design-study-plan.md (## Phần 10: Senior: ra quyết định và dẫn dắt (tuần 18–19))
- Nguồn: system-design-study-plan.md (## Phần 10: Senior: ra quyết định và dẫn dắt (tuần 18–19) - Việc cần xong)

## Liên quan

- [Bài 14: Senior Frontend System Design & Engineering Leadership](/engineering-studio/lessons/14)
- [Bài 30: Architecture Trade-offs & ADR](/engineering-studio/lessons/30)
