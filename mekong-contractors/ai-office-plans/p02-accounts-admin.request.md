# P02 · Tài khoản, nhà thầu và Admin

Bàn giao: tài khoản, nhà thầu và admin trong app Mekong.
Phạm vi: BF-01; FR-001/002/014/018/020.
Màn hình/phạm vi: C01, C05, T01, A01, A05.
Nguồn task/dependency: [ai-office-plan §3](../ai-office-plan.md#3-bảng-plan-và-task).
Nghiệp vụ: [Business Flow](../docs/business-flow.md) và [Access](../docs/access-and-content.md).
Kỹ thuật: [Architecture](../docs/software-architecture.md) và [System Design](../docs/system-design.md).
Giao diện: [UI/UX](../docs/ui-ux.md) và [Design System](../docs/design-system.md).
Điểm mở: [docs/README](../docs/README.md#quyết-định-còn-mở).
Thứ tự: A → B → D; A → C.
Prerequisite trước Start (đã merge trên nhánh mekong-contractors): P02-A: P01-B; P02-B: P02-A; P02-C: P01-C, P02-A; P02-D: P01-C, P02-B.
Cổng phần tương ứng: TECH-01: P02-A chờ lựa chọn auth/version và tương thích adapter; P02-B chờ phần persistence/auth còn liên quan. P01 có nền Next.js/Prisma không đồng nghĩa toàn bộ TECH-01 đã chốt.; DS-01: P02-C/D chờ tokens, palette và tiêu chí kiểm giao diện render tương ứng.; UI-01: P02-C/D chờ duyệt hình C01/C05/T01/A05 mới; A01 đối chiếu panel Admin hiện có..
Không tự chọn đáp án cho quyết định còn mở; xem requirements.md để biết phần chờ.
Phạm vi file, test và lựa chọn chia file đề xuất: xem plan.md, tasks.json, acceptance.md.
Không sửa demo/, project khác, .env*; không chat/payment/e-sign hoặc khách accept quote/nghiệm thu.
Đây là nguồn import để orchestrator review; không có thay đổi app/DB hay phát hành.
