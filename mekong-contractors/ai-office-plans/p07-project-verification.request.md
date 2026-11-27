# P07 · Xác thực công trình

Bàn giao: xác thực công trình trong app Mekong.
Phạm vi: BF-08; FR-018–020/023.
Màn hình/phạm vi: T04, C03–C04, trạng thái G03/T02.
Nguồn task/dependency: [ai-office-plan §3](../ai-office-plan.md#3-bảng-plan-và-task).
Nghiệp vụ: [Business Flow](../docs/business-flow.md) và [Access](../docs/access-and-content.md).
Kỹ thuật: [Architecture](../docs/software-architecture.md) và [System Design](../docs/system-design.md).
Giao diện: [UI/UX](../docs/ui-ux.md) và [Design System](../docs/design-system.md).
Điểm mở: [docs/README](../docs/README.md#quyết-định-còn-mở).
Thứ tự: A → B và C.
Prerequisite trước Start (đã merge trên nhánh mekong-contractors): P07-A: P02-A, P04-A, D-01; P07-B: P02-C, P04-C, P07-A; P07-C: P03-C, P04-C, P07-A; xếp sau P05-C nếu sửa cùng file G03.
Cổng phần tương ứng: D-01: P07-A eligibility/bằng chứng/gán khách, revision/tranh chấp và public identity chờ D-01; P07-B câu xác nhận/người nhận và P07-C nhãn hiện hành/danh tính public cùng chờ.; MEDIA-01: P07-B phần đọc media revision chỉ dùng derivative từ P04/P05 đã đủ điều kiện; không chọn chuẩn evidence upload mới khi MEDIA-01 còn mở.; TECH-01: P07-A chờ auth/persistence/notification adapter tương ứng từ nền; không tự chọn provider.; DS-01: P07-B/C chờ panel/badge, token và mức kiểm render.; UI-01: P07-B chờ duyệt hình T04/C03 mới; C04 dùng panel Customer; P07-C phần T02 chờ duyệt hình mới..
Không tự chọn đáp án cho quyết định còn mở; xem requirements.md để biết phần chờ.
Phạm vi file, test và lựa chọn chia file đề xuất: xem plan.md, tasks.json, acceptance.md.
Không sửa demo/, project khác, .env*; không chat/payment/e-sign hoặc khách accept quote/nghiệm thu.
Đây là nguồn import để orchestrator review; không có thay đổi app/DB hay phát hành.
