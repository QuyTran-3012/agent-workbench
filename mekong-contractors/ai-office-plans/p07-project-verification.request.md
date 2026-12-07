# P07 · Xác thực email một khách mỗi bài

Bàn giao: T04/C03/C04 và trạng thái G03/T02.
Phạm vi: BF-08; FR-018–020/023.
Nguồn quyết định: [docs/README](../docs/README.md#quyết-định-còn-mở), [Business Flow §4.2](../docs/business-flow.md).
Kiến trúc: [Architecture](../docs/software-architecture.md) và [System Design](../docs/system-design.md).
Quyền: [Access](../docs/access-and-content.md); UI: [UI/UX](../docs/ui-ux.md), [Design System](../docs/design-system.md).
Task/dependency: [ai-office-plan §3](../ai-office-plan.md#3-bảng-plan-và-task).
Chờ code merge mekong-contractors: P02-A, P04-A; schema tuần tự sau P06-A nếu sửa schema, nếu không sau P05-B; P02-C, P04-C, P07-A; P03-C, P04-C, P07-A, P05-C (cùng file G03).
D-01/D-03/TECH-01/MEDIA-01 đã chốt 2026-11-27; D-02 hoãn, không P08 hoặc Project/timeline trong đợt active.
DS-01 và thủ tục Tranh chấp xác thực đã duyệt 2026-11-27; chỉ D-02 hoãn, không còn gate quyết định khác của đợt active. Wireframes đã duyệt (UI-01, 2026-11-27) là nguồn so sánh; Browser QA vẫn liệt kê mọi độ lệch.
Schema tuần tự theo plan.md; typed Prisma cùng migration, không sửa migration cũ/lock.
Chi tiết quyền file, verification và lựa chọn kỹ thuật xem tasks.json/acceptance.md/architecture.md. API gỡ xác thực do TASK-701 sở hữu; nút A04 do TASK-503 dựng, TASK-703 không sửa Admin files.
Không sửa demo/, project khác, .env*; không chat/payment/e-sign, quote acceptance hoặc nghiệm thu khách.
Đây là nguồn để review/import; lượt này không chạy app/DB/import/git.
