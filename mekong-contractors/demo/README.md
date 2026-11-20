# Demo Nhà Thầu Miền Tây

Frontend demo độc lập (Next.js 16, React 19, Tailwind v4). Dữ liệu và đăng nhập đều mô phỏng, lưu trong `localStorage` của trình duyệt; không có backend, mật khẩu, chat, ký điện tử hay thanh toán. Dữ liệu mẫu hư cấu.

## Chạy local

Cần Node 22.

```powershell
cd mekong-contractors/demo
npm install
npm run dev
```

Mở http://localhost:3000. Kiểm tra: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`.

Nút "Khôi phục dữ liệu mẫu" trên thanh đầu trang xóa dữ liệu đã đổi và đăng xuất.

## Kịch bản trình diễn (khoảng 5 phút)

1. Chưa đăng nhập: `/contractors`, lọc theo khu vực/dịch vụ, mở một hồ sơ, mở bài công trình, gửi bình luận (tối đa 5 ảnh + 1 video; ảnh thứ 6 bị chặn).
2. Chọn "Nguyễn Thị Lan (Khách hàng)" ở thanh đầu trang: bấm "Lưu yêu thích" (xem tại `/customer/favorites`), vào `/customer/verifications` và xác nhận hoặc từ chối đúng một công trình.
3. Chọn "Võ Văn Mới (Nhà thầu - Chờ duyệt)": `/contractor/posts/new` bị chặn "Tài khoản đang chờ Admin duyệt".
4. Chọn "Quản trị viên": `/admin/contractors`, bấm "Duyệt" cho Võ Văn Mới; xem bảng nhu cầu/báo giá nội bộ và tiến độ.
5. Quay lại tài khoản Võ Văn Mới: đăng bài mới (tối đa 10 ảnh + 2 video).

Các câu hỏi D-01 đến D-03 vẫn mở, demo không trả lời thay.
