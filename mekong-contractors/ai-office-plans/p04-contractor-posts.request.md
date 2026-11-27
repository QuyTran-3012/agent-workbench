# P04 · Bài công trình nhà thầu

Bàn giao: bài công trình nhà thầu trong app Mekong.
Phạm vi: BF-02; FR-002/003/004.
Màn hình/phạm vi: T02–T03.
Nguồn task/dependency: [ai-office-plan §3](../ai-office-plan.md#3-bảng-plan-và-task).
Nghiệp vụ: [Business Flow](../docs/business-flow.md) và [Access](../docs/access-and-content.md).
Kỹ thuật: [Architecture](../docs/software-architecture.md) và [System Design](../docs/system-design.md).
Giao diện: [UI/UX](../docs/ui-ux.md) và [Design System](../docs/design-system.md).
Điểm mở: [docs/README](../docs/README.md#quyết-định-còn-mở).
Thứ tự: A → B → C.
Prerequisite trước Start (đã merge trên nhánh mekong-contractors): P04-A: P02-B; P04-B: P04-A, P05-A, D-01; P04-C: P01-C, P04-B.
Cổng phần tương ứng: D-01: P04-B và publish/hide ở P04-C chờ policy hiện bài và hiệu lực revision/xác nhận; P04-A nháp/revision không chờ policy xuất bản.; MEDIA-01: P04-B và upload/quota UI P04-C chờ byte/duration/codec, quota tổng, retention/budget qua P05-A; 10/2 đã chốt.; TECH-01: P04-B chờ storage/worker adapter liên quan; P04-A dùng persistence nền đã bàn giao.; DS-01: P04-C chờ tokens/component và kiểm render.; UI-01: P04-C chờ duyệt hình T02 mới; T03 dùng panel Nhà thầu và board, khung D-01 không giải quyết policy..
Không tự chọn đáp án cho quyết định còn mở; xem requirements.md để biết phần chờ.
Phạm vi file, test và lựa chọn chia file đề xuất: xem plan.md, tasks.json, acceptance.md.
Không sửa demo/, project khác, .env*; không chat/payment/e-sign hoặc khách accept quote/nghiệm thu.
Đây là nguồn import để orchestrator review; không có thay đổi app/DB hay phát hành.
