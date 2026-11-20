# Phân quyền và nội dung — Nhà Thầu Miền Tây

Phiên bản 0.3 · 2026-11-20. Bản tóm tắt đồng bộ [Business Flow đã chốt](business-flow.md), không thay thế nguồn nghiệp vụ đó. Giải pháp kỹ thuật ở [System Design](system-design.md).

## 1. Các trạng thái sử dụng

| Trạng thái | Quyền |
|---|---|
| Khách vãng lai | Xem public profile/bài/tiến độ được xuất bản và gửi comment không login |
| Khách đăng nhập | Có thêm xác thực từng công trình và danh sách nhà thầu yêu thích riêng |
| Nhà thầu chưa duyệt hoặc bị khóa | Không login/use khu vực nhà thầu; quyền xem public như người ghé website |
| Nhà thầu đã duyệt | Quản lý hồ sơ/bài mình; gửi đề nghị xác thực; nhu cầu/báo giá/tiến độ đúng assignment |
| Admin | Duyệt nhà thầu, điều phối nội bộ và moderation theo chức trách; không trả lời thay khách |

Không có quy tắc loại bỏ toàn bộ tài khoản khách. Đăng ký/login khách không tạo quyền contractor/Admin. Chưa bổ sung mô hình một tài khoản tự chuyển nhiều vai trò.

## 2. Ma trận quyền

| Hành động | Khách vãng lai | Khách đăng nhập | Nhà thầu đã duyệt | Admin |
|---|---|---|---|---|
| Xem nội dung công khai | Có | Có | Có | Có |
| Gửi comment 5 ảnh/1 video mỗi lần | Có | Có | Qua luồng public, không giả khách xác nhận | Moderation |
| Xác thực từng bài/ngôi nhà | Cần login trước | Đúng người/điều kiện D-01 | Không tự xác nhận bài mình | Không giả customer response |
| Lưu/xem/bỏ yêu thích | Cần login trước | Danh sách mình | Không mặc định có quyền customer | Không tự sửa danh sách khách |
| Tạo/sửa bài 10 ảnh/2 video | Không | Không | Đúng owner | Quản lý theo quyền |
| Nhận nhu cầu/gửi quote | Không | Không | Đúng assignment | Điều phối/quản lý |
| Xem tiến độ dành cho khách | Phần được phép hiển thị | Phần được phép hiển thị | Theo quyền | Theo quyền |
| Sửa/duyệt mốc, ghi nhận hoàn thành | Không | Không | Cập nhật/đề nghị theo nghiệp vụ | Quản lý nội bộ D-02 |
| Duyệt account nhà thầu | Không | Không | Không | Admin có chức trách |

## 3. Các đối tượng khác nhau

- ContractorApproval: Admin duyệt quyền đăng nhập nhà thầu.
- Publication/Moderation: điều kiện nội dung bài/comment được công khai.
- CustomerVerification: khách đăng nhập xác nhận một ngôi nhà/bài và revision cụ thể; không có nghĩa xác nhận toàn nhà thầu hoặc nghiệm thu.
- Favorite: quan hệ lưu riêng tài khoản–nhà thầu; không phải review/thuê thầu/xác nhận.
- ShowcasePost: bài công khai Title/detail/media.
- Project/PublicProgress: hồ sơ thi công riêng và phần tiến độ được phép xuất bản, không tự đưa quote/địa chỉ riêng ra ngoài.

## 4. Trần media

| Parent | Ảnh tối đa | Video tối đa |
|---|---:|---:|
| Mỗi bài nhà thầu | 10 | 2 |
| Mỗi lần gửi comment | 5 | 1 |

Hai trần độc lập theo loại. Media comment không cộng gallery bài. Không buộc tải đủ. Giới hạn byte/duration/codec/rate/quota tổng chưa được chốt; không dùng giới hạn bản vẽ PDF làm giới hạn cho video công khai.

## 5. Luồng hiện hành

Admin duyệt nhà thầu → contractor login → profile/bài → public xem/comment. Khi contractor muốn khách xác thực: đề nghị đúng công trình → khách tạo tài khoản/login nếu cần → xem nội dung và chủ động xác nhận/từ chối theo D-01. Khi muốn lưu yêu thích: customer login → lưu/xem/bỏ của mình. Nhu cầu/báo giá/tiến độ theo BF-05/BF-06; khách chỉ xem projection tiến độ.

## 6. Chi tiết còn mở

D-01: quan hệ khách–nhà, bằng chứng, moderation, hiệu lực revision và quyền công khai danh tính. D-02: tiếp nhận nhu cầu/ghi nhận thỏa thuận và hoàn thành bên ngoài. D-03: thông tin, đối tượng người xem và đường tìm tiến độ. Chỉ đồng bộ cấu trúc để đáp ứng, không tự mở quyền khi các policy này chưa được chọn.
