# P05 · Media, bình luận và hậu kiểm

Bàn giao: G03/A02.
Phạm vi: BF-04/07; FR-007–009/012/015/016.
Nguồn quyết định: [docs/README](../docs/README.md#quyết-định-còn-mở), [Business Flow §4.2](../docs/business-flow.md).
Kiến trúc: [Architecture](../docs/software-architecture.md) và [System Design](../docs/system-design.md).
Quyền: [Access](../docs/access-and-content.md); UI: [UI/UX](../docs/ui-ux.md), [Design System](../docs/design-system.md).
Task/dependency: [ai-office-plan §3](../ai-office-plan.md#3-bảng-plan-và-task).
Chờ code merge mekong-contractors: P01-B; schema tuần tự sau P04-A; P04-A, P05-A; schema tuần tự sau P04-B; P03-C, P05-B.
D-01/D-03/TECH-01/MEDIA-01 đã chốt 2026-11-27; D-02 hoãn, không P08 hoặc Project/timeline trong đợt active.
DS-01 và thủ tục Tranh chấp xác thực đã duyệt 2026-11-27; chỉ D-02 hoãn, không còn gate quyết định khác của đợt active. Wireframes đã duyệt (UI-01, 2026-11-27) là nguồn so sánh; Browser QA vẫn liệt kê mọi độ lệch.
Schema tuần tự theo plan.md; typed Prisma cùng migration, không sửa migration cũ/lock.
Chi tiết quyền file, verification và lựa chọn kỹ thuật xem tasks.json/acceptance.md/architecture.md. A04 Gỡ xác thực do TASK-503 sở hữu; chờ API TASK-701 merge, không tạo màn mới.
Không sửa demo/, project khác, .env*; không chat/payment/e-sign, quote acceptance hoặc nghiệm thu khách.
Đây là nguồn để review/import; lượt này không chạy app/DB/import/git.
