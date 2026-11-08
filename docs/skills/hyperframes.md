# hyperframes (bộ 2 skill)

Nguồn: [heygen-com/hyperframes](https://github.com/heygen-com/hyperframes), commit `cf75dfd`, chép tay ngày 2026-11-07. Chỉ cài trong `youtube-channel/.claude/skills/`, nên chỉ có tác dụng khi làm việc trong thư mục đó.

**Làm gì:** viết HTML, CSS và hiệu ứng rồi render thành MP4. Dùng được cho video giải thích, clip dọc, tiêu đề, biểu đồ, phụ đề.

| Skill | Dùng khi |
|---|---|
| `hyperframes` | Đọc trước khi làm, sửa, render bất kỳ video nào |
| `hyperframes-cli` | Các lệnh `npx hyperframes`: tạo project, xem trước, kiểm tra, render, sửa lỗi |

**Cần:** Node.js 22 trở lên và FFmpeg. Trên máy này (2026-11-07):
- Node 22.23.4 cài qua `nvm`, chạy song song với Node 20.3.1 vẫn là bản mặc định. Muốn dùng hẳn Node 22 thì gõ `nvm use 22.23.4` trong PowerShell (đổi cho cả máy). Không đổi thì Claude gọi thẳng `C:\Users\yukit\AppData\Roaming\nvm\v22.23.4\node.exe` / `npx.cmd` khi làm video.
- FFmpeg 9.0.2 cài bằng `winget install --id Gyan.FFmpeg`, đã có trong PATH của user. Cửa sổ terminal hoặc Claude Code mở từ trước khi cài phải mở lại mới thấy `ffmpeg`.
- HyperFrames CLI 0.9.19 chạy được bằng `npx hyperframes`.

**Chi phí:** mã nguồn mở Apache 2.0, CLI và render trên máy miễn phí, không giới hạn mục đích thương mại. Chỉ gói Pro của HyperFrames Studio (model video, giọng đọc, nhạc của HeyGen) là trả phí.

**Lưu ý:**
- Cả hai skill dặn chạy `npx hyperframes events` mỗi lần bắt đầu để gửi tên skill kèm dữ liệu sử dụng về HeyGen. Nếu không muốn, bảo Claude bỏ qua bước này.
- Skill có thể chạy `npx hyperframes usage --json` để xem hạn mức của tài khoản HeyGen; không đăng nhập thì kết quả là "unknown".
- Script `scripts/locate.mjs` gửi ảnh lên Gemini API, nhưng chỉ khi bạn đưa API key.

**Ví dụ:** "dựng video dọc 1 phút giải thích bài báo này bằng HyperFrames".

**Cập nhật:** chép lại thư mục từ repo gốc, vì đây là bản copy và không tự cập nhật.
