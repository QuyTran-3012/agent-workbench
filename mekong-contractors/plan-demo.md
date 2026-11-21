# Kế hoạch demo website Nhà Thầu Miền Tây

Ngày lập: 2026-11-20. **Trạng thái: mới ghi kế hoạch, chưa triển khai demo.**

## Mục tiêu

Làm demo frontend tương tác bằng dữ liệu mẫu để anh và khách hàng bấm thử, xem giao diện trên điện thoại/máy tính và góp ý trước khi xây hệ thống thật.

Nguồn nghiệp vụ: [Business Flow đã chốt](docs/business-flow.md). Tham chiếu [UI/UX](docs/ui-ux.md), [Design System](docs/design-system.md) và [hồ sơ thiết kế](docs/README.md). Demo rút gọn mức độ triển khai, không thay đổi phạm vi sản phẩm.

## Phạm vi màn hình

| Trang | Nội dung minh họa |
|---|---|
| Danh sách nhà thầu | Card, tìm kiếm và lọc địa phương/dịch vụ trên dữ liệu mẫu |
| Chi tiết nhà thầu | Thông tin, điện thoại/Zalo minh họa, bài công trình và nút yêu thích |
| Chi tiết công trình | Title/detail, ảnh/video mẫu, bình luận; form tối đa 5 ảnh và 1 video mỗi lần gửi |
| Đăng nhập/đăng ký mô phỏng | Chọn tài khoản mẫu và quay lại đúng thao tác xác thực hoặc lưu yêu thích |
| Xác thực công trình | Khách xem đúng đề nghị/công trình và chọn xác nhận hoặc từ chối |
| Yêu thích | Danh sách riêng của tài khoản mẫu, lưu và bỏ yêu thích |
| Khu vực nhà thầu | Hồ sơ, danh sách bài, tạo bài giới hạn 10 ảnh và 2 video mỗi bài |
| Admin | Duyệt nhà thầu bằng trạng thái mẫu; bảng nhu cầu/báo giá minh họa |
| Tiến độ công khai | Các mốc và cập nhật mẫu; khách chỉ xem |

## Cách làm đề xuất

- Next.js + TypeScript + Tailwind/shadcn, bám quy chuẩn thiết kế đã có; kiểm tra phiên bản khi bắt đầu khởi tạo.
- Khoảng **3 nhà thầu, 6 bài công trình**, vài bình luận, đề nghị xác thực, nhu cầu/báo giá và tiến độ mẫu.
- Bộ chuyển ngữ cảnh demo: khách vãng lai, khách đăng nhập, nhà thầu và Admin. Có thêm trạng thái nhà thầu chờ duyệt để minh họa điều kiện login.
- Lưu yêu thích và một số thay đổi mẫu trong trình duyệt, tách theo tài khoản mẫu; chưa đồng bộ giữa thiết bị.
- Chọn ảnh/video chỉ để xem trước trong phiên, chưa upload lên máy chủ. Không lưu file media lớn vào localStorage hoặc hứa giữ file sau khi tải lại trang.
- Gắn nhãn rõ **“Demo — dữ liệu và đăng nhập mô phỏng”**. Phân quyền demo chỉ minh họa hành vi, không phải bảo mật production.
- Đề xuất nút khôi phục dữ liệu mẫu để trình diễn lại từ đầu.

Skill khi thực hiện: `ui-ux-pro-max` cho bố cục/luồng, `design-system-patterns` cho tính nhất quán; tham khảo `shadcn` và `vercel-react-best-practices` bên personal-workspace khi xây frontend. Đọc SKILL.md tương ứng trước khi dùng; chưa cài thêm trong bước ghi kế hoạch này.

## Phần 1 — Chuẩn bị dữ liệu và khung demo

- [ ] Chốt danh sách màn hình và thứ tự trình diễn.
- [ ] Chuẩn bị dữ liệu mẫu tiếng Việt, không dùng thông tin cá nhân hoặc hồ sơ khách hàng thật.
- [ ] Chuẩn bị ảnh/video có quyền sử dụng hoặc placeholder rõ ràng; video bấm để phát, không autoplay.
- [ ] Chuẩn bị tài khoản mẫu, trạng thái duyệt và đề nghị xác thực gắn đúng công trình.
- [ ] Khởi tạo frontend demo, token, header/điều hướng và bố cục responsive.
- [ ] Thêm nhãn demo, chuyển ngữ cảnh và cách khôi phục dữ liệu mẫu.

### Theo dõi

| Ngày | Việc đã làm | Kết quả | Ghi chú |
|---|---|---|---|
| | | | |

## Phần 2 — Làm luồng công khai trước

- [ ] Làm danh sách nhà thầu và bộ lọc hoạt động trên dữ liệu mẫu.
- [ ] Làm trang nhà thầu với thông tin và bài của đúng nhà thầu.
- [ ] Làm chi tiết bài, gallery ảnh/video và bình luận mẫu.
- [ ] Làm form comment không cần login, bộ đếm ảnh 0/5 và video 0/1, preview và phản hồi vượt trần.
- [ ] Gửi comment vào trạng thái demo đúng bài, giữ nội dung khi lỗi, tránh gửi trùng khi đang xử lý.
- [ ] Làm trang tiến độ công khai chỉ xem; không hiện giá hoặc dữ liệu riêng.

### Theo dõi

| Ngày | Việc đã làm | Kết quả | Ghi chú |
|---|---|---|---|
| | | | |

## Phần 3 — Login mô phỏng, yêu thích và xác thực

- [ ] Làm màn login/đăng ký mô phỏng; không lưu hoặc gửi mật khẩu thật.
- [ ] Bấm yêu thích/xác thực khi chưa login thì đi qua bước login và quay lại đúng đối tượng.
- [ ] Cho lưu, xem và bỏ yêu thích theo tài khoản mẫu; lưu lặp không tạo mục trùng.
- [ ] Làm đề nghị xác thực, hiển thị đúng nhà thầu/công trình/phiên bản và nút xác nhận/từ chối.
- [ ] Chỉ thay đổi kết quả đúng công trình; không lan sang bài khác hoặc tự xác nhận sau login.
- [ ] Phân biệt khách xác thực công trình với Admin duyệt nhà thầu và nghiệm thu thi công.

Demo dùng quan hệ khách–công trình chuẩn bị sẵn. Đây là kịch bản minh họa D-01, không chứng minh đã giải quyết xác minh danh tính hoặc quan hệ ngoài đời.

### Theo dõi

| Ngày | Việc đã làm | Kết quả | Ghi chú |
|---|---|---|---|
| | | | |

## Phần 4 — Màn hình nhà thầu và Admin

- [ ] Làm dashboard nhà thầu với hồ sơ và danh sách bài mẫu.
- [ ] Làm form Title/detail, bộ đếm ảnh 0/10, video 0/2, preview và thêm bài vào trạng thái demo.
- [ ] Minh họa nhà thầu chờ duyệt không vào được khu vực quản lý; Admin duyệt mẫu rồi mới vào được.
- [ ] Làm trang Admin và các trạng thái duyệt/khóa minh họa.
- [ ] Thêm bảng nhu cầu/báo giá nội bộ và tiến độ mẫu; chưa xây đầy đủ quy trình thật.
- [ ] Không thêm nút khách chọn báo giá, sửa mốc hoặc xác nhận hoàn thành.

### Theo dõi

| Ngày | Việc đã làm | Kết quả | Ghi chú |
|---|---|---|---|
| | | | |

## Phần 5 — Kiểm tra và trình diễn để duyệt

- [ ] Đi hết luồng danh sách → nhà thầu → bài → bình luận khi chưa login.
- [ ] Đi hết luồng login mô phỏng → yêu thích và login mô phỏng → xác thực, giữ đúng ngữ cảnh.
- [ ] Kiểm tra bài: 10 ảnh/2 video hợp lệ; ảnh thứ 11 hoặc video thứ 3 bị chặn.
- [ ] Kiểm tra comment: 5 ảnh/1 video hợp lệ; ảnh thứ 6 hoặc video thứ 2 bị chặn.
- [ ] Kiểm tra yêu thích, bài và xác thực không gắn nhầm tài khoản/công trình mẫu.
- [ ] Kiểm tra responsive, nội dung dài, trạng thái rỗng/lỗi và nút quay lại.
- [ ] Có hướng dẫn chạy local và kịch bản trình diễn ngắn.
- [ ] Ghi nhận phản hồi để sửa demo và cập nhật thiết kế trước hệ thống thật.

### Theo dõi

| Ngày | Việc đã làm | Kết quả | Ghi chú |
|---|---|---|---|
| | | | |

## Giới hạn bàn giao

Demo có giao diện và tương tác mẫu; chưa có database, backend nghiệp vụ, auth thật, upload/storage/transcode, quét file, thông báo thật hoặc hạ tầng production. Dữ liệu trình duyệt không có tính riêng tư/bảo mật tương đương hệ thống nhiều người dùng.

D-01–D-03 còn mở được trình diễn bằng giả định có nhãn, không tự chuyển thành quyết định production. Không thêm native app, chat, ký điện tử, thanh toán, giữ tiền hoặc vật liệu. Chưa chốt báo giá hoặc thời hạn mới.

**Việc ghi kế hoạch chưa phải thực hiện demo. Chỉ bắt đầu code khi có yêu cầu triển khai tiếp theo.**
