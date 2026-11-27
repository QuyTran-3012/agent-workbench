# P06 · Yêu thích

Bàn giao: yêu thích trong app Mekong.
Phạm vi: BF-09; FR-018/020–022.
Màn hình/phạm vi: Nút ở G02, C02.
Nguồn task/dependency: [ai-office-plan §3](../ai-office-plan.md#3-bảng-plan-và-task).
Nghiệp vụ: [Business Flow](../docs/business-flow.md) và [Access](../docs/access-and-content.md).
Kỹ thuật: [Architecture](../docs/software-architecture.md) và [System Design](../docs/system-design.md).
Giao diện: [UI/UX](../docs/ui-ux.md) và [Design System](../docs/design-system.md).
Điểm mở: [docs/README](../docs/README.md#quyết-định-còn-mở).
Thứ tự: A → B.
Prerequisite trước Start (đã merge trên nhánh mekong-contractors): P06-A: P02-A, P03-B; P06-B: P02-C, P03-C, P06-A.
Cổng phần tương ứng: TECH-01: P06-A sử dụng auth/persistence của P02-A; phần tương ứng TECH-01 chưa đóng phải chờ, không chọn stack mới.; DS-01: P06-B chờ FavoriteButton/FavoritesList và trạng thái render.; UI-01: P06-B phần nút G02 chờ duyệt hình G02 mới; C02 dùng panel Customer hiện có..
Không tự chọn đáp án cho quyết định còn mở; xem requirements.md để biết phần chờ.
Phạm vi file, test và lựa chọn chia file đề xuất: xem plan.md, tasks.json, acceptance.md.
Không sửa demo/, project khác, .env*; không chat/payment/e-sign hoặc khách accept quote/nghiệm thu.
Đây là nguồn import để orchestrator review; không có thay đổi app/DB hay phát hành.
