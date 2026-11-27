# P03 · Trang chủ và danh mục công khai

Bàn giao: trang chủ và danh mục công khai trong app Mekong.
Phạm vi: BF-03; FR-005/006/017.
Màn hình/phạm vi: G00–G03.
Nguồn task/dependency: [ai-office-plan §3](../ai-office-plan.md#3-bảng-plan-và-task).
Nghiệp vụ: [Business Flow](../docs/business-flow.md) và [Access](../docs/access-and-content.md).
Kỹ thuật: [Architecture](../docs/software-architecture.md) và [System Design](../docs/system-design.md).
Giao diện: [UI/UX](../docs/ui-ux.md) và [Design System](../docs/design-system.md).
Điểm mở: [docs/README](../docs/README.md#quyết-định-còn-mở).
Thứ tự: B → C; A đi riêng.
Prerequisite trước Start (đã merge trên nhánh mekong-contractors): P03-A: P01-C, duyệt G00; P03-B: P02-B cho profile, P04-B cho bài; P03-C: P01-C, P03-B.
Cổng phần tương ứng: D-01: P03-B/C chờ policy publication từ P04-B cho bài đủ điều kiện; nhãn/danh tính verification do P07 sở hữu, không tự suy ra.; MEDIA-01: P03-B/C chờ pipeline derivative đủ điều kiện từ P04-B/P05-A; không tự chọn chuẩn media hoặc cho xem original.; TECH-01: P03-B chờ adapter/provider đọc public và cache có liên quan chưa chốt.; DS-01: P03-A/C chờ brand/token và mức kiểm render của public components v0.5.; UI-01: P03-C chờ duyệt hình G01/G02 mới; P03-A chờ duyệt G00 chi tiết/assets/copy theo cột Chờ..
Không tự chọn đáp án cho quyết định còn mở; xem requirements.md để biết phần chờ.
Phạm vi file, test và lựa chọn chia file đề xuất: xem plan.md, tasks.json, acceptance.md.
Không sửa demo/, project khác, .env*; không chat/payment/e-sign hoặc khách accept quote/nghiệm thu.
Đây là nguồn import để orchestrator review; không có thay đổi app/DB hay phát hành.
