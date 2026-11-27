# P08 · Nhu cầu và báo giá nội bộ

Bàn giao: nhu cầu và báo giá nội bộ trong app Mekong.
Phạm vi: BF-05; FR-010/013.
Màn hình/phạm vi: A03, T05.
Nguồn task/dependency: [ai-office-plan §3](../ai-office-plan.md#3-bảng-plan-và-task).
Nghiệp vụ: [Business Flow](../docs/business-flow.md) và [Access](../docs/access-and-content.md).
Kỹ thuật: [Architecture](../docs/software-architecture.md) và [System Design](../docs/system-design.md).
Giao diện: [UI/UX](../docs/ui-ux.md) và [Design System](../docs/design-system.md).
Điểm mở: [docs/README](../docs/README.md#quyết-định-còn-mở).
Thứ tự: A → B và C.
Prerequisite trước Start (đã merge trên nhánh mekong-contractors): P08-A: P02-B, D-02; P08-B: P02-D, P08-A; P08-C: P02-D, P08-A.
Cổng phần tương ứng: D-02: P08-A quy trình tiếp nhận/invitation/quote/award và P08-B/C thao tác tương ứng chờ D-02; không coi luồng đề xuất là quy trình được duyệt.; TECH-01: P08-A chờ persistence/outbox adapter tương ứng; không tự chọn provider/topology.; DS-01: P08-B/C chờ InternalQuotePanel, form/bảng, tokens và kiểm render.; UI-01: P08-B A03 chỉ có chữ, cần chốt cách kiểm/vẽ bổ sung; P08-C chờ duyệt hình T05 mới..
Không tự chọn đáp án cho quyết định còn mở; xem requirements.md để biết phần chờ.
Phạm vi file, test và lựa chọn chia file đề xuất: xem plan.md, tasks.json, acceptance.md.
Không sửa demo/, project khác, .env*; không chat/payment/e-sign hoặc khách accept quote/nghiệm thu.
Đây là nguồn import để orchestrator review; không có thay đổi app/DB hay phát hành.
