# Paperclip — ứng dụng và skill riêng dự án

## Đã cài gì?

- Ứng dụng chính thức [paperclipai/paperclip](https://github.com/paperclipai/paperclip), gói npm `paperclipai@2026.1106.0`.
- Node.js portable `v24.22.2`, tải từ nodejs.org và kiểm tra SHA256 theo SHASUMS256.txt. Không thay Node/PATH mặc định của máy.
- Skill và references tại `personal-workspace/.claude/skills/paperclip/`, nguồn và commit trong [web-skills-sources.json](../web-skills-sources.json). Bản skill và bản phát hành ứng dụng được khóa độc lập, cần đối chiếu API khi dùng.
- Chế độ local_trusted, chỉ bind loopback; giao diện tại [Paperclip cục bộ](http://127.0.0.1:3100).
- PostgreSQL embedded và file storage riêng, không dùng database của website Personal Workspace.

## Vị trí dữ liệu trên máy

Mọi phần dưới đây nằm ngoài Git, tại thư mục cạnh repo:

```text
D:/claude-storage-local/paperclip/
  app/                  gói npm cùng package-lock.json
  runtime/              Node portable và archive gốc
  state/                cấu hình, secret, database, file và backup
  logs/                 log khởi động
  process.json          PID và vị trí log của lần chạy nền khi cài
```

Không chép config, `.env`, secret, dữ liệu hoặc log vào repo. Giữ nguyên `state/` khi cập nhật ứng dụng; sao lưu trước khi nâng phiên bản. File package-lock tại app lưu dependency thực tế đã cài.

## Mở và chạy lại

Mở [http://127.0.0.1:3100](http://127.0.0.1:3100). Lần cài đã khởi động nền, không cài service tự khởi động khi đăng nhập.

Sau khi khởi động lại máy hoặc khi instance đã dừng, chạy từ gốc repo:

```powershell
./personal-workspace/tools/paperclip.ps1 run
```

Lệnh này chạy foreground: giữ terminal mở, dừng bằng Ctrl+C. Không chạy instance thứ hai khi bản nền còn hoạt động. PID lúc cài lưu ở `process.json`; kiểm tra tiến trình còn đúng lệnh và đúng đường dẫn trước khi quản lý nó, vì PID có thể được hệ điều hành dùng lại.

Kiểm tra phiên bản và cấu hình:

```powershell
./personal-workspace/tools/paperclip.ps1 --version
./personal-workspace/tools/paperclip.ps1 doctor
```

Wrapper dùng Node riêng và tự thêm `--data-dir` cho các lệnh setup. Các lệnh thao tác công ty/agent cần API URL và danh tính phù hợp; không tự suy ra quyền từ việc ứng dụng đang chạy trên localhost.

## Cài lại trên máy mới

Theo [hướng dẫn cài chính thức](https://docs.paperclip.ing/reference/cli/installation/). Với cấu trúc này: chuẩn bị Node 24.11+ portable, cài gói npm đã chốt vào `claude-storage-local/paperclip/app`, rồi chạy onboarding bằng `--data-dir` trỏ vào `state`, `--bind loopback`, `--no-install-service`. Nếu đổi phiên bản Node phải cập nhật đường dẫn trong wrapper. Không chép secret của máy này vào Git.

## Phạm vi và kiểm tra

- Đã chạy CLI, khởi tạo instance và kiểm tra HTTP health cùng giao diện HTML; không khẳng định đã kiểm thử mọi luồng UI.
- Onboarding tự tạo một công ty và hai agent mẫu (Claude/Codex), cả hai đang **paused**; không có task. Chưa kết nối tài khoản AI hoặc giao việc. Người dùng cấu hình đội trên dashboard rồi mới chủ động bật agent.
- Cài Paperclip không tự thay thế bộ delegate hiện có và không tích hợp Paperclip vào mã ứng dụng Personal Workspace.
- Skill Paperclip dành cho task/heartbeat được Paperclip quản lý. Nội dung trong skill không biến chat hiện tại thành một heartbeat, không tự cấp quyền gửi comment, tạo agent hoặc giao việc.
- Tác vụ gửi tin hoặc thay đổi công việc trên Paperclip phải có chỉ dẫn phù hợp; không tự khởi động agent có thể tiêu quota chỉ vì đã cài ứng dụng.

Archify và Graphify vẫn là công cụ riêng; việc đưa chúng vào thư viện skill của một đội Paperclip sẽ làm sau khi đội và quyền truy cập được cấu hình.
