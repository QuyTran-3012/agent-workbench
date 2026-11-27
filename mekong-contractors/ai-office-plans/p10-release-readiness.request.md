# P10 · Sẵn sàng phát hành

Bàn giao: sẵn sàng phát hành trong app Mekong.
Phạm vi: BF/FR của các lát trong đợt release; đối chiếu BF-01–BF-09 và FR-001–FR-023.
Màn hình/phạm vi: Staging, CI, vận hành/khôi phục và luồng tích hợp.
Nguồn task/dependency: [ai-office-plan §3](../ai-office-plan.md#3-bảng-plan-và-task).
Nghiệp vụ: [Business Flow](../docs/business-flow.md) và [Access](../docs/access-and-content.md).
Kỹ thuật: [Architecture](../docs/software-architecture.md) và [System Design](../docs/system-design.md).
Giao diện: [UI/UX](../docs/ui-ux.md) và [Design System](../docs/design-system.md).
Điểm mở: [docs/README](../docs/README.md#quyết-định-còn-mở).
Thứ tự: A → B → duyệt release.
Prerequisite trước Start (đã merge trên nhánh mekong-contractors): P10-A: P01-D và các lát trong đợt release; P10-B: P10-A và các lát trong đợt release.
Cổng phần tương ứng: D-01: P10-B chỉ đưa lát publication/moderation/verification vào release khi D-01 tương ứng đã đóng; không cho test tự chọn policy.; D-02: P10-B lát nhu cầu/quote/hoàn thành chờ D-02 và P08/P09 liên quan.; D-03: P10-B lát public progress chờ D-03 và P09-A public/P09-C.; MEDIA-01: P10-A backup/lifecycle/budget media và P10-B media E2E chờ chính sách media của lát release.; TECH-01: P10-A CI/staging/provider/topology/backup chờ TECH-01 tương ứng.; DS-01: P10-B đối chiếu UI của lát release cần DS-01 tương ứng; không tạo component ở P10.; UI-01: P10-B các màn mới trong release cần hình/cách QA tương ứng được xử lý; A03/G04 còn thiếu hình đầy đủ..
Không tự chọn đáp án cho quyết định còn mở; xem requirements.md để biết phần chờ.
Phạm vi file, test và lựa chọn chia file đề xuất: xem plan.md, tasks.json, acceptance.md.
Không sửa demo/, project khác, .env*; không chat/payment/e-sign hoặc khách accept quote/nghiệm thu.
Đây là nguồn import để orchestrator review; không có thay đổi app/DB hay phát hành.
