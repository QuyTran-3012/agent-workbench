# Nhà Thầu Miền Tây — nghiệp vụ và tính năng hiện hành

Phiên bản0.3 · 2026-11-20. Đồng bộ [Business Flow đã được người dùng chốt](docs/business-flow.md); chi tiết D-01–D-03 giữ trạng thái còn mở. Giải pháp chi tiết xem [hồ sơ thiết kế](docs/README.md), chưa triển khai code.

## 1. Nền tảng và nhóm quyền

Web responsive dùng trên điện thoại và máy tính. Có tài khoản Admin, nhà thầu và khách. Khách chỉ xem/tìm hiểu nhà thầu thì không cần đăng nhập; khách tạo tài khoản/đăng nhập khi muốn xác thực công trình cho nhà thầu hoặc lưu yêu thích. Nhà thầu chỉ được đăng nhập sau khi Admin duyệt.

| Nhóm | Quyền và tính năng |
|---|---|
| Admin | Duyệt nhà thầu, quản lý thông tin/nội dung và các nghiệp vụ nhu cầu, báo giá, tiến độ theo quyền |
| Nhà thầu đã duyệt | Đăng nhập, quản lý thông tin mình; đăng bài công trình với title/detail, tối đa 10 ảnh + 2 video mỗi bài; có trang công khai riêng tổng hợp bài; tham gia nhu cầu, báo giá và cập nhật tiến độ |
| Khách không đăng nhập | Xem danh sách nhà thầu, trang nhà thầu, bài công trình; gửi comment vào từng bài với tối đa 5 ảnh + 1 video mỗi lần gửi; trong luồng thi công chỉ xem tiến độ |
| Khách đã đăng nhập | Có thêm quyền xác thực theo từng công trình/ngôi nhà và lưu nhà thầu yêu thích; không tự có quyền chọn báo giá hoặc cập nhật tiến độ |

## 2. Nghiệp vụ chính

| # | Nghiệp vụ | Tóm tắt |
|---|---|---|
| 1 | Duyệt và cấp quyền đăng nhập | Admin duyệt nhà thầu trước khi có quyền login; chưa duyệt/đình chỉ thì không được dùng khu vực nhà thầu |
| 2 | Hồ sơ nhà thầu | Thông tin nhà thầu, dịch vụ, địa bàn, liên hệ điện thoại/Zalo; có trang chi tiết công khai riêng |
| 3 | Bài công trình đã xây | Nhà thầu nhập Title và detail, đăng tư liệu một ngôi nhà đã xây; tối đa 10 ảnh và 2 video mỗi bài |
| 4 | Danh sách và chi tiết công khai | Khách xem nhà thầu và các bài trên profile, không bị yêu cầu đăng nhập |
| 5 | Bình luận kèm media | Comment gắn đúng một bài nhà thầu, tối đa 5 ảnh và 1 video cho mỗi lần gửi; media không nhập vào gallery của bài |
| 6 | Nhu cầu và kết nối | Giữ nghiệp vụ nhu cầu; phương án cập nhật để Admin tiếp nhận/quản lý và phân phối cho nhà thầu phù hợp |
| 7 | Báo giá | Giữ nhà thầu gửi báo giá và Admin quản lý; không thêm màn hình khách chọn báo giá khi khách đã xác nhận chỉ xem tiến độ |
| 8 | Tiến độ | Nhà thầu cập nhật, Admin quản lý; khách chỉ xem phần tiến độ được phép công khai |
| 9 | Quản trị và thông báo | Duyệt, xử lý nội dung và bình luận, quản lý tài khoản, thông báo cho Admin/nhà thầu và nghiệp vụ khiếu nại theo thiết kế |
| 10 | Khách xác thực công trình | Khi nhà thầu muốn khách xác thực, khách tạo tài khoản nếu cần và đăng nhập; kết quả gắn từng công trình/ngôi nhà, tách khỏi Admin duyệt tài khoản nhà thầu |
| 11 | Yêu thích nhà thầu | Khách đăng nhập để lưu nhà thầu; đề xuất có danh sách riêng và thao tác bỏ yêu thích |

## 3. Giới hạn media đã chốt

| Nội dung | Ảnh tối đa | Video tối đa | Đơn vị tính |
|---|---:|---:|---|
| Bài công trình của nhà thầu | 10 | 2 | Mỗi bài |
| Bình luận của khách | 5 | 1 | Mỗi lần gửi bình luận |

Đây là số tối đa, không phải yêu cầu tải đủ. Byte, thời lượng, codec và số lần gửi theo thời gian chưa được chốt. Không áp tổng 5 ảnh/1 video lên mọi bình luận của một khách hoặc một bài.

## 4. Luồng chính

1. Admin tiếp nhận hồ sơ nhà thầu và duyệt; cách tiếp nhận/kích hoạt cụ thể còn là đề xuất.
2. Nhà thầu đã duyệt đăng nhập, sửa thông tin mình và tạo bài ngôi nhà đã xây.
3. Trang riêng nhà thầu hiển thị thông tin công khai và các bài đủ điều kiện hiển thị.
4. Khách xem danh sách → nhà thầu → bài công trình, rồi có thể gửi comment/ảnh/video mà không login.
5. Nhu cầu/báo giá/tiến độ tiếp tục được giữ; giao diện khách trong luồng này chỉ xem tiến độ. Phương án Admin tiếp nhận nhu cầu và ghi nhận lựa chọn ngoài website cần duyệt chi tiết.
6. Khi nhận đề nghị xác thực công trình hoặc muốn lưu yêu thích, khách đăng ký/đăng nhập rồi thực hiện đúng thao tác đã chọn.

## 5. Ranh giới

- Khách không phải đăng ký, đăng nhập, nhập OTP hoặc tạo tài khoản để xem công khai/gửi bình luận.
- Khách cần tài khoản và đăng nhập để xác thực từng công trình hoặc lưu yêu thích. Đây là phạm vi được bổ sung mới; không đồng nghĩa buộc mọi người ghé xem đăng nhập.
- Khách xem tiến độ, không có thao tác chọn báo giá hoặc xác nhận hoàn thành trong giao diện hiện tại. Khả năng bình luận công khai vẫn được giữ.
- Bài công trình giới thiệu khác hồ sơ thi công riêng. Không công khai báo giá, địa chỉ riêng, giấy tờ hoặc toàn bộ hồ sơ thi công khi cho khách xem tiến độ.
- Bình luận không mặc nhiên là review có sao hoặc xác thực công trình. Đã chốt người xác thực là khách đăng nhập, theo từng công trình; điều kiện chứng minh khách liên quan và quy trình kiểm duyệt còn cần chốt.
- Liên hệ bằng số điện thoại/link Zalo; không chat trong app, ký điện tử, thanh toán trong website, giữ tiền hoặc giao dịch vật liệu.

## 6. Tài liệu thiết kế

[Phân quyền và nội dung](docs/access-and-content.md) ghi yêu cầu mới. [Software Architecture](docs/software-architecture.md), [System Design](docs/system-design.md), [UI/UX](docs/ui-ux.md) và [Design System](docs/design-system.md) được cập nhật theo mô hình này. Bản v0.1 được lưu ở [archive](docs/archive/marketplace-v0-1/README.md), không dùng để ép khách đăng nhập hoặc thao tác báo giá.
