# Nhà Thầu Miền Tây — nghiệp vụ chính và tóm tắt tính năng

Ngày tổng hợp: 2026-11-20. Nội dung dựa trên brief và phạm vi đã được người dùng làm rõ trong cuộc trao đổi. Các quy trình chi tiết trong [project-definition.md](../initial-project-definition.md) vẫn là đề xuất cần rà trước triển khai.

## 1. Mục tiêu

Nền tảng: web responsive cho khách hàng, nhà thầu và Admin, dùng qua trình duyệt điện thoại và máy tính.

Kết nối khách hàng có nhu cầu xây nhà, sửa nhà hoặc làm công trình với nhà thầu phù hợp tại Đồng bằng sông Cửu Long. Hỗ trợ từ lúc đăng nhu cầu, tìm nhà thầu, nhận báo giá đến theo dõi công trình và đánh giá sau hoàn thành.

## 2. Nhóm người dùng trong phạm vi hiện tại

| Nhóm | Vai trò |
|---|---|
| Khách hàng/chủ nhà | Đăng nhu cầu, tìm nhà thầu, nhận báo giá, lựa chọn nhà thầu, theo dõi công trình và đánh giá |
| Nhà thầu | Công ty xây dựng, đội thợ hoặc cá nhân nhận thi công; tạo hồ sơ, nhận nhu cầu, khảo sát, báo giá và cập nhật tiến độ |
| Admin | Quản lý tài khoản, duyệt nhà thầu, kiểm duyệt nội dung, theo dõi yêu cầu và xử lý khiếu nại |

Nhà cung cấp có trong tầm nhìn ban đầu nhưng được bỏ qua trong phạm vi hiện tại; không thêm luồng cửa hàng, đơn hàng hoặc giao dịch vật liệu.

## 3. Các nghiệp vụ chính

| # | Nghiệp vụ | Tóm tắt tính năng |
|---|---|---|
| 1 | **Tài khoản và phân quyền** | Đăng ký, đăng nhập; phân quyền khách hàng, nhà thầu và Admin; quản lý thông tin tài khoản. |
| 2 | **Hồ sơ và xác minh nhà thầu** | Nhà thầu khai báo thông tin, dịch vụ, địa bàn hoạt động, hồ sơ năng lực và ảnh công trình; Admin kiểm tra, duyệt hồ sơ. |
| 3 | **Đăng nhu cầu xây dựng** | Khách hàng mô tả nhu cầu xây/sửa, địa phương, ngân sách dự kiến; đính kèm ảnh hoặc bản vẽ; theo dõi trạng thái yêu cầu. |
| 4 | **Tìm kiếm và kết nối nhà thầu** | Khách hàng tìm nhà thầu theo địa phương, dịch vụ; hệ thống hỗ trợ phân loại nhu cầu và kết nối nhà thầu phù hợp. |
| 5 | **Khảo sát và báo giá** | Nhà thầu nhận nhu cầu, liên hệ khảo sát và gửi báo giá; khách hàng xem, so sánh và lựa chọn nhà thầu. |
| 6 | **Liên hệ hai bên** | Có số điện thoại hoặc link Zalo để khách hàng và nhà thầu trao đổi. |
| 7 | **Quản lý công trình cơ bản** | Theo dõi công trình sau khi chọn nhà thầu; nhà thầu cập nhật tiến độ, hình ảnh; khách hàng theo dõi và xác nhận hoàn thành. |
| 8 | **Đánh giá nhà thầu** | Khách hàng đánh giá và nhận xét sau khi hoàn thành công trình. |
| 9 | **Thông báo** | Thông báo kết quả duyệt, nhu cầu mới, báo giá và cập nhật tiến độ liên quan đến người dùng. |
| 10 | **Quản trị và xử lý khiếu nại** | Admin quản lý tài khoản, duyệt nhà thầu, kiểm duyệt nội dung, theo dõi nhu cầu/báo giá/công trình, xử lý khiếu nại và xem thống kê hoạt động. |

## 4. Luồng nghiệp vụ tổng thể

1. Khách hàng đăng ký và đăng nhập.
2. Khách hàng đăng nhu cầu xây dựng, chọn địa phương và bổ sung ảnh/bản vẽ nếu có.
3. Hệ thống tiếp nhận, phân loại nhu cầu theo khu vực và loại công trình.
4. Khách hàng tìm kiếm hoặc được kết nối với nhà thầu phù hợp.
5. Hai bên liên hệ bằng số điện thoại hoặc link Zalo để trao đổi và hẹn khảo sát.
6. Nhà thầu khảo sát và gửi báo giá qua ứng dụng.
7. Khách hàng xem báo giá và lựa chọn nhà thầu.
8. Hai bên thỏa thuận, ký hợp đồng và thanh toán ngoài ứng dụng.
9. Nhà thầu thi công và cập nhật tiến độ; khách hàng theo dõi.
10. Khách hàng xác nhận hoàn thành và đánh giá nhà thầu.

## 5. Tính năng theo nhóm người dùng

| Nhóm | Tính năng |
|---|---|
| Khách hàng | Tài khoản; đăng nhu cầu; chọn địa phương; đính kèm ảnh/bản vẽ; tìm và xem hồ sơ nhà thầu; nhận/xem/so sánh báo giá; lựa chọn nhà thầu; liên hệ qua điện thoại/Zalo; theo dõi công trình; đánh giá; nhận thông báo. |
| Nhà thầu | Tài khoản; nộp thông tin xác minh; hồ sơ năng lực và công trình đã làm; nhận nhu cầu phù hợp; gửi báo giá; liên hệ qua điện thoại/Zalo; quản lý công trình cơ bản; cập nhật tiến độ và ảnh; nhận thông báo. |
| Admin | Quản lý tài khoản; duyệt nhà thầu; kiểm duyệt nội dung; quản lý nhu cầu và theo dõi báo giá; hỗ trợ kết nối; theo dõi công trình; xử lý khiếu nại; thống kê hoạt động. |

## 6. Ranh giới phạm vi

- **Liên hệ là số điện thoại hoặc link Zalo**, không bổ sung chat trong app.
- **Không ký hợp đồng điện tử**; không tự thêm tính năng tải hợp đồng hoặc xác nhận hợp đồng hai bên.
- **Không thanh toán trong ứng dụng.**
- **Bỏ qua giữ tiền và giao dịch vật liệu.**
- Mô hình doanh thu trong brief là định hướng kinh doanh; không tự suy ra yêu cầu cổng thanh toán, billing hoặc đối soát.

## 7. Nội dung cần đặc tả tiếp

Cách duyệt nhu cầu, cách phân phối nhu cầu cho nhà thầu, cấu trúc báo giá, các trạng thái công trình, điều kiện đánh giá và quy trình khiếu nại cần được mô tả chi tiết trước lập trình. Các quyết định này không làm thay đổi ranh giới phạm vi đã chốt ở trên.
