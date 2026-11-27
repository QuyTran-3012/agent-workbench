# Yêu cầu P10 · Sẵn sàng phát hành

Phạm vi duy nhất: **BF/FR của các lát trong đợt release; đối chiếu BF-01–BF-09 và FR-001–FR-023**. Màn hình/phạm vi: **Staging, CI, vận hành/khôi phục và luồng tích hợp**.

[Business Flow](../../docs/business-flow.md) · [Phân quyền](../../docs/access-and-content.md) · [Architecture](../../docs/software-architecture.md) · [System Design](../../docs/system-design.md) · [UI/UX](../../docs/ui-ux.md) · [Design System](../../docs/design-system.md) · [Quyết định](../../docs/README.md#quyết-định-còn-mở) · [Bảng task §3](../../ai-office-plan.md#3-bảng-plan-và-task)

## Quy tắc áp dụng

- CI giữ lint/typecheck/unit/integration/E2E/build; staging tách DB/bucket/secret, test không fallback dev. Không ghi credential vào tài liệu hoặc artifacts.
- Backup DB và file được kiểm restore ở môi trường riêng; tắt outbound/job, đối chiếu quan hệ revision/response/favorite/award và asset trước mở lại. Ghi RPO/RTO đo được, không cam kết các số giả định.
- Rollback image cần schema tương thích; migration expand/contract, không reset DB để sửa lỗi. P10-B kiểm liên module/chéo role/media/public trên bản tích hợp, ngoài verification mỗi task.
- Release/deploy có quyết định riêng; task không tự phát hành production.

Trích theo [Business Flow §1–2](../../docs/business-flow.md#1-kịch-bản-người-dùng-và-nghiệm-thu--user-scenarios--testing) và [Access and Content §1–6](../../docs/access-and-content.md#2-ma-trận-quyền). Các yêu cầu có nhãn đề xuất trong nguồn tiếp tục là đề xuất; tài liệu này không chuyển thành quyết định đã duyệt.

## Ranh giới

Không chat trong app, payment, e-sign, escrow hay native app. Khách không chấp nhận báo giá hoặc xác nhận hoàn thành. Không sửa demo/, project khác, .env*. Không suy ra byte/duration từ trần 10/2 và 5/1.

## Điểm chưa chốt

- **D-01:** P10-B chỉ đưa lát publication/moderation/verification vào release khi D-01 tương ứng đã đóng; không cho test tự chọn policy.
- **D-02:** P10-B lát nhu cầu/quote/hoàn thành chờ D-02 và P08/P09 liên quan.
- **D-03:** P10-B lát public progress chờ D-03 và P09-A public/P09-C.
- **MEDIA-01:** P10-A backup/lifecycle/budget media và P10-B media E2E chờ chính sách media của lát release.
- **TECH-01:** P10-A CI/staging/provider/topology/backup chờ TECH-01 tương ứng.
- **DS-01:** P10-B đối chiếu UI của lát release cần DS-01 tương ứng; không tạo component ở P10.
- **UI-01:** P10-B các màn mới trong release cần hình/cách QA tương ứng được xử lý; A03/G04 còn thiếu hình đầy đủ.

Theo [docs/README — Quyết định còn mở](../../docs/README.md#quyết-định-còn-mở) và [ai-office-plan §3 — Điểm duyệt còn mở](../../ai-office-plan.md#3-bảng-plan-và-task). Không đề xuất phương án đóng các cổng này. Quyết định không liệt kê chỉ không chặn trực tiếp lát này; không có nghĩa đã đóng toàn dự án.
