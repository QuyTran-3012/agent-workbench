# Phân quyền và nội dung — Nhà Thầu Miền Tây

Phiên bản 0.3 · 2026-11-20. Bản tóm tắt đồng bộ [Business Flow đã chốt](business-flow.md), không thay thế nguồn nghiệp vụ đó. Giải pháp kỹ thuật ở [System Design](system-design.md).

## 1. Các trạng thái sử dụng

| Trạng thái | Quyền |
|---|---|
| Khách vãng lai | Xem public profile/bài và trạng thái của bài và gửi comment không login |
| Khách đăng nhập | Có thêm xác thực từng công trình và danh sách nhà thầu yêu thích riêng |
| Nhà thầu chưa duyệt hoặc bị khóa | Không login/use khu vực nhà thầu; quyền xem public như người ghé website |
| Nhà thầu đã duyệt | Quản lý hồ sơ/bài mình; gửi link xác thực tới một email; tự đặt Đang hoàn thiện / Đã xong chưa xác thực và chia sẻ URL bài |
| Admin | Duyệt nhà thầu, ẩn bài/comment sau báo cáo và audit theo chức trách; không trả lời thay khách |

Không có quy tắc loại bỏ toàn bộ tài khoản khách. Đăng ký/login khách không tạo quyền contractor/Admin. Chưa bổ sung mô hình một tài khoản tự chuyển nhiều vai trò.

## 2. Ma trận quyền

| Hành động | Khách vãng lai | Khách đăng nhập | Nhà thầu đã duyệt | Admin |
|---|---|---|---|---|
| Xem nội dung công khai | Có | Có | Có | Có |
| Gửi comment 5 ảnh/1 video mỗi lần | Có | Có | Qua luồng public, không giả khách xác nhận | Moderation |
| Xác thực từng bài/ngôi nhà | Cần login trước | Email đã xác minh trùng email mời, bài đã xong; từ chối/rút lại của mình | Không tự xác nhận bài mình; gửi/đổi email trước lần xác thực đầu hoặc sau khách decline/withdraw hoặc Admin gỡ xác thực; đang verified không đổi | Tranh chấp xác thực đã duyệt 2026-11-27: chỉ Gỡ xác thực có reason/event/email hai bên, không giả customer response |
| Lưu/xem/bỏ yêu thích | Cần login trước | Danh sách mình | Không mặc định có quyền customer | Không tự sửa danh sách khách |
| Tạo/sửa bài 10 ảnh/2 video | Không | Không | Đúng owner | Quản lý theo quyền |
| Nhu cầu/báo giá/award | Hoãn D-02 | Hoãn D-02 | Hoãn D-02 | Hoãn D-02 |
| Xem trạng thái bài và URL chia sẻ | Có | Có | Có | Có |
| Đặt trạng thái bài | Không | Chỉ xác thực đúng D-01 tạo Đã xác thực | Chỉ Đang hoàn thiện / Đã xong chưa xác thực của bài mình | Không giả lời xác thực khách |
| Duyệt account nhà thầu | Không | Không | Không | Admin có chức trách |

## 3. Các đối tượng khác nhau

- ContractorApproval: Admin duyệt quyền đăng nhập nhà thầu.
- Publication/Moderation: bài/comment hợp lệ hiện ngay khi gửi; nhận báo cáo rồi Admin ẩn có lý do/audit, không có hàng chờ duyệt trước. Kiểm hợp lệ kỹ thuật file không phải duyệt nội dung trước.
- CustomerVerification: khách đăng nhập xác nhận một ngôi nhà/bài và revision cụ thể; không có nghĩa xác nhận toàn nhà thầu hoặc nghiệm thu.
- Favorite: quan hệ lưu riêng tài khoản–nhà thầu; không phải review/thuê thầu/xác nhận.
- ShowcasePost: bài công khai Title/detail/media.
- D-03: trạng thái nằm trên ShowcasePost: Đang hoàn thiện / Đã xong chưa xác thực / Đã xác thực. Ai cũng xem được trên URL bài; không có Project riêng hoặc timeline tiến độ trong đợt này.

## 4. Trần media

| Parent | Ảnh tối đa | Video tối đa |
|---|---:|---:|
| Mỗi bài nhà thầu | 10 | 2 |
| Mỗi lần gửi comment | 5 | 1 |

Hai trần độc lập theo loại. Media comment không cộng gallery bài. Không buộc tải đủ. MEDIA-01 đã chốt 2026-11-27: browser thu ảnh cạnh dài 1920px, webp/jpg khoảng 80%, bỏ EXIF/GPS; video chỉ mp4 H.264 ≤30 giây, ≤25 MB, poster tạo ở browser. Upload stream và kiểm loại thật; không ffmpeg, sharp server hoặc MinIO. Quota 500 MB/contractor, tổng 10 GB; cảnh báo 80%, chặn 100%; 30 file/giờ/account. Media đã xóa giữ 30 ngày, upload dở dọn sau 24 giờ. Guest không bắt đăng nhập để áp giới hạn theo account; vẫn kiểm quota parent/slot và quota tổng.

## 5. Luồng hiện hành

Admin duyệt nhà thầu → contractor login → profile/bài → bài/comment hiện ngay → báo cáo → Admin ẩn. Contractor chọn Đã xong chưa xác thực → gửi link riêng tới một email khách → customer login với email đã xác minh trùng email mời → xác nhận/từ chối. Mỗi bài đúng một người xác thực và một lời mời còn hiệu lực; link dùng một lần, hạn 14 ngày, resend vô hiệu link cũ; đổi email trước lần xác thực đầu hoặc sau decline/withdraw, không đổi khi đang verified. Sau decline/withdraw hoặc Admin gỡ xác thực được mời email khác hoặc mời lại cùng khách trên cùng record unique postId: thay invitedEmail/verifier, token mới/void token cũ, state invited và bài Đã xong chưa xác thực; người cũ không còn quyền thao tác, VerificationEvent/audit giữ cả hai lịch sử, không xóa. Sửa bài đã xác thực vẫn trả về Đã xong chưa xác thực và chính khách hiện hành đó xác thực lại, không dùng edit để đổi người. Public chỉ username, không email/token hay bằng chứng riêng. Unique postId trên bản ghi xác thực và transaction giữ bất biến. URL chia sẻ là URL bài công khai, khác link xác thực.

Customer lưu/xem/bỏ favorites riêng. D-02 hoãn nhu cầu/quote/award; không có Project riêng, tiến độ hay nghiệm thu trong đợt này.

## 6. Chi tiết còn mở

DS-01 và thủ tục Tranh chấp xác thực đã duyệt 2026-11-27; chỉ D-02 còn hoãn. UI-01 đã duyệt 2026-11-27, gồm G04 là vùng trạng thái/link chia sẻ; các màn không có khung riêng vẫn so theo chữ UI/UX + Design System. D-01 lõi xác thực, D-03, TECH-01 và MEDIA-01 đã chốt; xem [quyết định 2026-11-27](README.md#quyết-định-còn-mở). Tranh chấp xác thực đã duyệt 2026-11-27: dùng Báo cáo với reason Tranh chấp xác thực, Admin xử lý tại A02/A04, không màn mới. Chỉ thêm quyền Gỡ xác thực, không xác thực thay khách; reason bắt buộc, transaction verification revoked + bài Đã xong chưa xác thực + VerificationEvent/audit + outbox email cho contractor và verifier. Sau revoke contractor mời email khác hoặc mời lại cùng khách trên cùng record postId, token mới và token cũ mất hiệu lực; lịch sử giữ nguyên. Liên hệ hai bên ngoài app qua email/phone, không in-app chat, không SLA.

DS-01 đã duyệt 2026-11-27: giữ tokens Design System v0.5; public G00–G04 forest green/amber CTA/Georgia headings, quản lý teal #0F766E + neutral. Mỗi task FE kiểm WCAG AA 4.5:1 chữ thường, 3:1 chữ lớn và viền/focus UI; @axe-core/playwright trong spec đang sở hữu, fail serious/critical; Tab tới mọi control khả dụng, focus ring rõ, screenshot khoảng 1440/390 và liệt kê mọi độ lệch. Không screen-reader testing hoặc audit thủ công toàn site trong đợt này.
