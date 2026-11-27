# P05 · Media, bình luận khách và duyệt nội dung

Bàn giao: media, bình luận khách và duyệt nội dung trong app Mekong.
Phạm vi: BF-04/07; FR-007–009/012/015/016.
Màn hình/phạm vi: G03, A02.
Nguồn task/dependency: [ai-office-plan §3](../ai-office-plan.md#3-bảng-plan-và-task).
Nghiệp vụ: [Business Flow](../docs/business-flow.md) và [Access](../docs/access-and-content.md).
Kỹ thuật: [Architecture](../docs/software-architecture.md) và [System Design](../docs/system-design.md).
Giao diện: [UI/UX](../docs/ui-ux.md) và [Design System](../docs/design-system.md).
Điểm mở: [docs/README](../docs/README.md#quyết-định-còn-mở).
Thứ tự: A → B → C.
Prerequisite trước Start (đã merge trên nhánh mekong-contractors): P05-A: P01-B, MEDIA-01; P05-B: P04-A, P05-A, D-01; P05-C: P03-C, P05-B.
Cổng phần tương ứng: D-01: P05-B moderation bài/comment và phản hồi trạng thái P05-C chờ chính sách duyệt/ẩn; không mặc định mọi bài/comment phải premoderate.; MEDIA-01: P05-A và upload P05-B/C chờ byte/duration/codec, rate/quota tổng, retention và budget; 10/2 và 5/1 giữ nguyên.; TECH-01: P05-A chờ storage/provider, queue/worker topology và package tương thích; không tự mua/cấu hình provider production.; DS-01: P05-C chờ tokens/component hai theme và tiêu chí kiểm render.; UI-01: P05-C chờ duyệt hình A02 mới; G03 dùng panel Public và board..
Không tự chọn đáp án cho quyết định còn mở; xem requirements.md để biết phần chờ.
Phạm vi file, test và lựa chọn chia file đề xuất: xem plan.md, tasks.json, acceptance.md.
Không sửa demo/, project khác, .env*; không chat/payment/e-sign hoặc khách accept quote/nghiệm thu.
Đây là nguồn import để orchestrator review; không có thay đổi app/DB hay phát hành.
