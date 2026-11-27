# P09 · Tiến độ và hoàn thành

Bàn giao: tiến độ và hoàn thành trong app Mekong.
Phạm vi: BF-06; FR-011.
Màn hình/phạm vi: A04, T06, G04.
Nguồn task/dependency: [ai-office-plan §3](../ai-office-plan.md#3-bảng-plan-và-task).
Nghiệp vụ: [Business Flow](../docs/business-flow.md) và [Access](../docs/access-and-content.md).
Kỹ thuật: [Architecture](../docs/software-architecture.md) và [System Design](../docs/system-design.md).
Giao diện: [UI/UX](../docs/ui-ux.md) và [Design System](../docs/design-system.md).
Điểm mở: [docs/README](../docs/README.md#quyết-định-còn-mở).
Thứ tự: A → B và C.
Prerequisite trước Start (đã merge trên nhánh mekong-contractors): P09-A: P08-A, D-03 cho phần public; P09-B: P01-C, P09-A phần nội bộ; P09-C: P09-A phần public, D-03.
Cổng phần tương ứng: D-02: P09-A/B phần Admin ghi nhận hoàn thành ngoài website chờ quy trình D-02 từ P08; nhà thầu chỉ đề nghị.; D-03: P09-A phần projection và quyền xuất bản A04 ở P09-B chờ trường/người xem/đường tìm; P09-C toàn bộ public progress chờ D-03. Nội bộ P09-A không bị suy thành public.; MEDIA-01: P09-A/B/C phần media projection chỉ dùng asset đã được duyệt qua pipeline; chờ cấu hình media liên quan nếu chưa đóng.; TECH-01: P09-A chờ adapter/topology persistence và public cache tương ứng.; DS-01: P09-B/C chờ timeline/form/badge, tokens và kiểm render.; UI-01: P09-B chờ duyệt hình T06/A04 mới; P09-C G04 chỉ có chữ, cần chốt cách kiểm/vẽ bổ sung..
Không tự chọn đáp án cho quyết định còn mở; xem requirements.md để biết phần chờ.
Phạm vi file, test và lựa chọn chia file đề xuất: xem plan.md, tasks.json, acceptance.md.
Không sửa demo/, project khác, .env*; không chat/payment/e-sign hoặc khách accept quote/nghiệm thu.
Đây là nguồn import để orchestrator review; không có thay đổi app/DB hay phát hành.
