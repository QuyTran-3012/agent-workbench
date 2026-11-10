# Kế hoạch sử dụng WSL để phát triển và thử nghiệm sản phẩm

Ngày lập: 2026-11-09. Trạng thái: kế hoạch, chưa triển khai trên máy Windows.

## Mục tiêu

Dùng WSL 2 + Ubuntu làm môi trường Linux trên Windows để chạy thử web, backend, web bán hàng và render Remotion. Phần cài nhiều tài khoản `agy` và kết nối agent Windows nằm trong [kế hoạch multi-agy riêng](multi-agy-accounts-plan.md).

“Store” trong kế hoạch đang hiểu là web bán hàng/storefront. Nếu là Microsoft Store, Android hoặc iOS thì cần bổ sung kế hoạch theo nền tảng.

## Mô hình dự kiến

```text
Windows: editor, trình duyệt
  └─ wsl.exe
      └─ Ubuntu: Git, Node.js, ứng dụng và công cụ render
          ├─ Web/backend → mở bằng trình duyệt Windows
          ├─ PostgreSQL/Redis khi dự án cần
          └─ Remotion → xuất video
```

WSL phục vụ phát triển và thử nghiệm; ứng dụng dừng khi tắt máy hoặc dừng WSL. Chưa dùng làm máy chủ phục vụ người dùng liên tục.

## 1. Chốt tài nguyên và nơi lưu

- [ ] Xác nhận RAM tổng, CPU và dung lượng trống của máy Windows.
- [ ] Chọn nơi lưu Ubuntu: ưu tiên ổ D nếu ổ C hạn chế; chọn cách cài/di chuyển phù hợp phiên bản WSL thực tế.
- [ ] Dự trù ban đầu 20–30 GB trống cho Ubuntu, công cụ và cache. Đây là ước lượng lập kế hoạch, chưa gồm video, Docker hay nhiều bộ dependencies.
- [ ] Với máy 16 GB RAM, thử giới hạn WSL 4 GB RAM + 2 GB swap trước, rồi điều chỉnh sau khi đo lúc build/render.

WSL 2 mặc định giới hạn RAM ở 50% RAM Windows, dùng theo nhu cầu. Dữ liệu Linux nằm trong ổ đĩa ảo `.vhdx` tăng theo lượng dữ liệu; dung lượng tối đa Linux hiển thị không phải dung lượng đã chiếm thật trên Windows. Xóa dữ liệu trong Linux có thể chưa làm file `.vhdx` nhỏ lại ngay.

Ví dụ nội dung `%UserProfile%\.wslconfig` trên Windows:

```ini
[wsl2]
memory=4GB
swap=2GB
```

Giới hạn này áp dụng chung cho môi trường WSL 2, không cấp riêng 4 GB cho mỗi ứng dụng Linux. Swap nằm trên ổ đĩa và chậm hơn RAM. Sau khi lưu, dừng công việc trong WSL rồi chạy `wsl --shutdown` từ PowerShell và mở lại Ubuntu.

## 2. Cài WSL 2 và Ubuntu

- [ ] Mở PowerShell bằng **Run as administrator**, chạy:

```powershell
wsl --install -d Ubuntu
```

- [ ] Khởi động lại máy khi được yêu cầu.
- [ ] Mở Ubuntu từ Start menu, tạo username và password Linux. Khi nhập password, terminal không hiện ký tự.
- [ ] Kiểm tra bằng PowerShell:

```powershell
wsl -l -v
```

Ubuntu phải hiển thị VERSION là 2. Nếu báo lỗi virtualization, kiểm tra ảo hóa trong BIOS/UEFI và yêu cầu hệ thống trước khi tiếp tục.

## 3. Chuẩn bị môi trường Linux

- [ ] Trong Ubuntu, cập nhật và cài công cụ cơ bản:

```bash
sudo apt update
sudo apt upgrade -y
sudo apt install -y curl git ca-certificates
```

- [ ] Cài Node.js 22 trong Ubuntu cho `personal-workspace`; kiểm tra `node --version` và `npm --version`.
- [ ] Tạo thư mục source, ví dụ `~/projects/`; clone repo vào đó bằng tài khoản Git phù hợp.
- [ ] Thiết lập Git theo `AGENTS.md`: giữ remote dùng alias `github-2`, cấu hình SSH alias trên WSL và đúng commit author ở local repo. WSL cần thiết lập đăng nhập riêng.
- [ ] Clone repo gốc vào WSL; `personal-workspace/app/` nằm trong repo gốc nên đi theo luôn, chỉ cần tạo lại `app/.env` (không có trong git).
- [ ] Cài lại dependencies trong Linux theo lockfile; không dùng chung `node_modules` hoặc Python venv với Windows.
- [ ] Tạo lại biến môi trường và secret bên WSL; không commit thông tin đăng nhập.

Ưu tiên source trong filesystem Linux cho tác vụ nhiều file. WSL vẫn truy cập được file Windows, ví dụ `D:\projects\app` qua `/mnt/d/projects/app`. Chọn rõ bản source chính, tránh hai bản Windows/WSL lệch thay đổi.

## 4. Chạy thử sản phẩm

### Web, backend và storefront

- [ ] Đọc `AGENTS.md` và skill liên quan của dự án trước khi triển khai.
- [ ] Cài dependencies và cấu hình môi trường Linux.
- [ ] Khởi chạy ứng dụng; thử mở `http://localhost:3000` bằng trình duyệt Windows nếu app dùng cổng 3000. Nếu cổng đang bận, dùng cổng khác và kiểm tra địa chỉ thực tế.
- [ ] Với `personal-workspace/app/`, chạy các bước phù hợp: `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`.
- [ ] Nếu cần PostgreSQL/Redis, thiết lập theo quy tắc dự án; integration test chỉ dùng `personal_workspace_test`, không dùng database development.
- [ ] Docker là tùy chọn, chỉ cài nếu stack cần; đo lại RAM và dung lượng sau khi bật.

### Remotion

- [ ] Đọc quy tắc và skill Remotion của `youtube-channel`.
- [ ] Cài dependencies Linux cùng browser/thư viện hệ thống mà phiên bản Remotion của dự án yêu cầu.
- [ ] Render một đoạn ngắn để kiểm tra font, tiếng Việt, hình ảnh, âm thanh và codec.
- [ ] Đo RAM, thời gian render và dung lượng video trước khi chạy bài dài hoặc nhiều phiên đồng thời.
- [ ] Lưu output nặng/cache ở nơi phù hợp và git-ignored; xác định đường dẫn để Windows mở được video.

## Điều kiện hoàn thành

- [ ] Một web chạy trong WSL, mở và thao tác được từ trình duyệt Windows.
- [ ] Render được một video Remotion mẫu.
- [ ] Tài nguyên nằm trong mức đã chọn khi chạy tác vụ thực tế.

## Tài liệu tham khảo

- [Cài WSL](https://learn.microsoft.com/en-us/windows/wsl/install)
- [Cấu hình RAM và swap](https://learn.microsoft.com/en-us/windows/wsl/wsl-config)
- [Quản lý dung lượng WSL](https://learn.microsoft.com/en-us/windows/wsl/disk-space)
- [Windows gọi lệnh Linux và tích hợp filesystem](https://learn.microsoft.com/en-us/windows/dev-environment/wsl-interop)
- [Kế hoạch cài nhiều tài khoản agy](multi-agy-accounts-plan.md)
