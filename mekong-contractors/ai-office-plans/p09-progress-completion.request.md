# P09 · Trạng thái bài và chia sẻ công khai

Bàn giao: G00/G02 thẻ bài và G03/G04 cùng URL bài.
Phạm vi: D-03 thay phạm vi BF-06/FR-011 cũ: chỉ trạng thái bài/share, không Project hoặc nghiệm thu.
Nguồn quyết định: [docs/README](../docs/README.md#quyết-định-còn-mở), [Business Flow §4.2](../docs/business-flow.md).
Kiến trúc: [Architecture](../docs/software-architecture.md) và [System Design](../docs/system-design.md).
Quyền: [Access](../docs/access-and-content.md); UI: [UI/UX](../docs/ui-ux.md), [Design System](../docs/design-system.md).
Task/dependency: [ai-office-plan §3](../ai-office-plan.md#3-bảng-plan-và-task).
Chờ code merge mekong-contractors: P03-B, P04-B, P07-A; P03-A, P03-C, P09-A; P03-C, P07-C, P09-A.
D-01/D-03/TECH-01/MEDIA-01 đã chốt 2026-11-27; D-02 hoãn, không P08 hoặc Project/timeline trong đợt active.
DS-01 và thủ tục Tranh chấp xác thực đã duyệt 2026-11-27; chỉ D-02 hoãn, không còn gate quyết định khác của đợt active. Wireframes đã duyệt (UI-01, 2026-11-27) là nguồn so sánh; Browser QA vẫn liệt kê mọi độ lệch.
Schema tuần tự theo plan.md; typed Prisma cùng migration, không sửa migration cũ/lock.
Chi tiết quyền file, verification và lựa chọn kỹ thuật xem tasks.json/acceptance.md/architecture.md.
Không sửa demo/, project khác, .env*; không chat/payment/e-sign, quote acceptance hoặc nghiệm thu khách.
Đây là nguồn để review/import; lượt này không chạy app/DB/import/git.
