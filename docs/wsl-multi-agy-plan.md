# Kế hoạch cài nhiều tài khoản agy trong WSL

Ngày lập: 2026-11-09. Trạng thái: kế hoạch, chưa triển khai hoặc kiểm chứng nhiều tài khoản trên máy Windows.

## Mục tiêu

Agent Windows gọi nhiều tài khoản `agy` trong WSL qua `wsl.exe`, nhận kết quả và review. Mỗi tài khoản cần tách cả cấu hình lẫn thông tin đăng nhập.

Hoàn thành phần cài Ubuntu trong [kế hoạch sử dụng WSL](wsl-development-plan.md) trước khi bắt đầu. Tài liệu này chưa có bộ lệnh tách keyring đã kiểm chứng; cần xác minh cơ chế của phiên bản agy đang cài trước khi chọn phương án.

## 1. Chuẩn bị phương án tách tài khoản

- [ ] Kiểm tra phiên bản agy và cơ chế lưu đăng nhập thực tế trong WSL.
- [ ] Chọn phương án cách ly cấu hình và kho đăng nhập, thử trên hai tài khoản trước.
- [ ] Không coi việc đổi `HOME`, tạo nhiều thư mục hoặc alias là đủ để tách đăng nhập.

## 2. Cài và kiểm tra một tài khoản agy

- [ ] Trong Ubuntu, cài từ nguồn chính thức:

```bash
curl -fsSL https://antigravity.google/cli/install.sh | bash
```

- [ ] Mở lại terminal, kiểm tra và khởi chạy:

```bash
command -v agy
agy --version
agy
```

- [ ] Đăng nhập theo hướng dẫn CLI. Nếu trình duyệt không tự mở, thử mở link được cung cấp bằng trình duyệt Windows và giữ terminal Ubuntu mở.
- [ ] Xác nhận CLI nhận kết quả đăng nhập; nếu callback thất bại, xử lý theo thông báo của phiên bản đang cài. Chưa coi luồng trình duyệt/callback là đã kiểm chứng trên máy này.
- [ ] Kiểm tra kho thông tin xác thực hoạt động trong WSL. Linux dùng keyring/Secret Service; không giả định chỉ đổi `HOME` là tách được đăng nhập.
- [ ] Từ PowerShell, thử gọi:

```powershell
wsl.exe -d Ubuntu -- bash -lc 'agy --version'
```

Nếu không tìm thấy lệnh, dùng đường dẫn tuyệt đối mà `command -v agy` trả về. Đăng nhập bản Linux độc lập với bản Windows.

## 3. Kết nối agent Windows và nhiều tài khoản agy

- [ ] Cho agent Windows gọi một script Linux qua `wsl.exe`; script nhận brief, chọn workspace rồi gọi agy.
- [ ] Xác nhận truyền được đầu vào, nhận stdout/stderr, mã thoát và xử lý đúng khi tác vụ thất bại.
- [ ] Kiểm tra quyền thực thi và cơ chế chấp thuận khi chạy headless trước khi giao việc sửa code.
- [ ] Thử tách hai tài khoản; xác nhận mỗi phiên giữ đúng tài khoản sau khi đăng nhập tài khoản còn lại.
- [ ] Chỉ sau khi kiểm chứng, tạo các lệnh như `agy-account-1`, `agy-account-2`.
- [ ] Mỗi tác vụ sửa code đồng thời dùng Git worktree riêng, rồi agent điều phối review diff và chạy kiểm tra.

Ví dụ giao diện gọi dự kiến, **script này chưa được tạo**:

```powershell
wsl.exe -d Ubuntu -- /home/dev/bin/agy-account-1 --help
```

Không cần mặc định cài một Ubuntu cho mỗi tài khoản. Tuy nhiên, nếu không tách được keyring trong một môi trường thì phải đánh giá phương án cách ly khác. Nhiều thư mục config hoặc nhiều tên lệnh chưa chứng minh được nhiều tài khoản độc lập.

Nếu triển khai delegation qua các skill của repo, đọc lại skill tại thời điểm đó; Codex phải đáp ứng yêu cầu `codex-background` trong skill trước khi dispatch.

## Điều kiện hoàn thành

- [ ] Hai tài khoản giữ nguyên đăng nhập sau khi mở lại terminal và sau khi đăng nhập tài khoản còn lại.
- [ ] Chạy được hai phiên đồng thời, xác nhận đúng tài khoản ở mỗi phiên.
- [ ] Agent Windows gọi được từng phiên và nhận kết quả, lỗi cùng mã thoát.
- [ ] Các phiên sửa code dùng worktree riêng và được review trước khi tích hợp.
- [ ] Bổ sung bộ lệnh cài, cấu hình và wrapper thực tế sau khi kiểm chứng; không lưu token trong repo.

## Tài liệu tham khảo

- [Cài và xác thực Antigravity CLI](https://antigravity.google/docs/cli/install)
- [Windows gọi lệnh Linux](https://learn.microsoft.com/en-us/windows/dev-environment/wsl-interop)
- [Kế hoạch sử dụng WSL](wsl-development-plan.md)
