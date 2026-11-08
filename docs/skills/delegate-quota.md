# delegate-quota

Nguồn: viết riêng cho repo này.

**Làm gì:** xem còn bao nhiêu quota của các CLI mà mình giao việc (Codex, Antigravity `agy`), để một hàng đợi nhiều task không chết giữa chừng vì chạm giới hạn.

**Khi nào dùng:** "kiểm tra quota codex", "còn bao nhiêu token", trước khi giao nhiều task bằng `delegate-plan`, hoặc khi một lần giao việc báo lỗi 429 / rate limit.

**Codex: đọc tự động.** Chạy `node .claude/skills/delegate-quota/scripts/codex-quota.mjs` (thêm `--json` để lấy dữ liệu thô). Script hỏi `codex app-server` lệnh `account/rateLimits/read`, chỉ đọc, không tốn token mô hình. Kết quả gồm gói đang dùng, % đã dùng và giờ reset của cửa sổ ngắn (khoảng 5 giờ) và cửa sổ dài (7 ngày), credit, và có chạm giới hạn chưa. ID tài khoản bị loại khỏi kết quả.

**Bảng quota bên cạnh chat (Claude Code Desktop):** mod `delegate-quota-panel` mở panel "Quota" khi skill chạy hoặc khi gõ `/quota-panel`: thanh phần trăm cho các cửa sổ của Codex và agy, giờ reset, nút Làm mới. Mod nằm ở `~/.claude/dev-mods/<session>/delegate-quota-panel/`, ngoài repo, và chỉ bật sau khi bạn bấm "Turn them on" ở câu hỏi của Claude Code. Panel gọi script bằng đường dẫn tương đối, nên Claude Code phải mở ở thư mục gốc repo.

**agy: đọc tự động.** `node .claude/skills/delegate-quota/scripts/agy-quota.mjs` (thêm `--json` để lấy dữ liệu thô) chạy `agy -p /usage --output-format json`. agy tự trả lời lệnh này, không gọi model, tốn 0 token và tự lo đăng nhập. Kết quả gồm % đã dùng và giờ reset của cửa sổ 5 giờ và 7 ngày cho từng nhóm model (Gemini; Claude và GPT). Nếu `agy` không có trong PATH, đặt `AGY_BIN` trỏ tới `agy.exe`.

Định dạng JSON này không có tài liệu, bản agy mới có thể đổi; khi đó script báo lỗi chứ không đoán số. Tín hiệu còn lại: lần giao việc thất bại với 429 / rate limit thì `result.json` có `status: "failed"`.

**Lưu ý:** phần trăm đã dùng không đổi ra số token được, vì OpenAI không công bố một phần trăm bằng bao nhiêu token.

**Ví dụ:** "kiểm tra quota codex và agy trước khi giao 5 task này".
