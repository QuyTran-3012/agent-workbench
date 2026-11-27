# Component P05 · Media, bình luận và hậu kiểm

Nguồn chuẩn [Design System v0.5 §1–7](../../docs/design-system.md#1-nguyên-tắc-và-theme), [§9–10](../../docs/design-system.md#10-governance-và-phạm-vi-duyệt).

## Component dùng cho màn trong plan

GuestCommentForm, CommentCard, MediaQuotaCounter, VideoPlayer, AdminDecisionPanel, PublicationStatus, FormField, Banner/Toast.

P01 đã có Button/Field/Card/Badge/Alert/Dialog/Toast/Skeleton/Spinner/EmptyState, SiteHeader/SiteFooter/ManagementShell ở `app/src/components/ui/`. Dùng lại hợp đồng thật; tên nghiệp vụ ở trên là hợp đồng thiết kế đề xuất, không khẳng định P01 đã xây. Component mới chỉ trong thư mục task sở hữu; không sửa shared UI ngoài allowlist.

## Tokens

- G00–G04: public-brand-surface/on-surface `#063C2A/#FFFFFF`, public-accent-background/text `#F5AB3D/#142219`, public-editorial-surface/heading `#F7F3EA/#063C2A`; dùng `--public-*` hiện có trong globals.css, không hex cục bộ. Serif Georgia cho thương hiệu/hero/section/caption, sans cho body/nav/button/form.
- Quản lý customer/contractor/Admin: surface-page/default `#F8FAFC/#FFFFFF`, text-primary/secondary `#0F172A/#475569`, action-primary `#0F766E/#FFFFFF`, hover/focus `#115E59/#0F766E`, border-subtle/control `#CBD5E1/#64748B`; dùng semantic token, sans.
- Success `#F0FDF4/#15803D`, warning `#FFFBEB/#92400E`, danger `#FEF2F2/#B91C1C` đi cùng nhãn; approval/publication/verification là ba nghĩa khác nhau. Pending/declined/expired/revoked không dùng appearance confirmed.
- Spacing 4/8/12/16/24/32/48; radius control 8, card/dialog 12; content max 1280, mobile padding 16, desktop 24–32; CTA đề xuất cao ≥ 44 px, focus 2 px có offset, reduced motion. Thang sans 16/24, section 20/28, page 28/36 (mobile 24/32); public hero 48/56 →32/40 và section 32/40 →24/32; không khóa chiều cao chữ dài.

## States và accessibility

Button normal/hover/focus/loading/disabled có chữ/icon, chống gửi lặp. Form giữ input, label/helper/error rõ; toast không thay lỗi bền vững. Card/list/table dữ liệu thật, skeleton/empty/error tách trạng thái. Dialog có cancel, keyboard và trả focus. Public focus forest trên trắng/cream, trắng trên forest; không teal trên forest, không amber làm chữ trên nền sáng. DS-01 đã duyệt 2026-11-27: giữ tokens v0.5, kiểm tương phản/render và font tiếng Việt theo mức đã chốt; đây không phải audit toàn site, không tự đổi token.

## Quy tắc đã chốt 2026-11-27

Thêm MediaProcessing/QuotaNotice và ReportForm/ReportList (đề xuất); resize/poster ở browser, 1920 px/webp-jpg~80%, EXIF/GPS strip; video H.264 mp4≤ 30 s/25 MB. Comment hiện ngay, Admin hide theo report; PublicationStatus không có queue chờ duyệt nội dung. Lỗi file giữ input, quota 80% warning/100%block.

Nếu chữ/nhãn trong Design System hoặc PNG cũ còn chờ duyệt nội dung/Project/timeline, áp quyết định mới của README/Business Flow và requirements.md; không coi hình cũ là scope được mở. DS-01 đã duyệt 2026-11-27 cho token và mức kiểm FE, không đổi luật nghiệp vụ. Wireframes đã duyệt (UI-01, 2026-11-27) là nguồn so sánh; Browser QA vẫn liệt kê mọi độ lệch.

## Tranh chấp xác thực đã duyệt 2026-11-27

Tranh chấp xác thực đã duyệt 2026-11-27: dùng Báo cáo với reason Tranh chấp xác thực, Admin xử lý tại A02/A04, không màn mới. Admin chỉ có thêm Gỡ xác thực, không xác thực thay khách: reason bắt buộc, transaction chuyển verification revoked + bài Đã xong chưa xác thực + VerificationEvent/audit, queue email cho contractor và verifier. Sau revoke contractor được mời email khác hoặc mời lại cùng khách trên record postId cũ; liên hệ hai bên ngoài app qua email/phone, không chat và không SLA.

TASK-503 sở hữu ReportForm option Tranh chấp xác thực và A04 reason/Gỡ xác thực, chờ API TASK-701 merge; TASK-703 không dựng nút Admin. Nút mới chưa có trong A04 frame đã duyệt, so theo chữ UI/UX + Design System và liệt kê lệch trong Browser QA.
