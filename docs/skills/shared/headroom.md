# headroom

Nguồn: `headroomlabs-ai/headroom@headroom` (repo chính chủ, khoảng 80K sao, skills.sh ghi khoảng 250 lượt cài), chép nguyên `skills/headroom/SKILL.md`. Trên skills.sh còn nhiều bản cùng tên của người khác (vd. `roman-ryzenadvanced/headroom-skill`); không dùng các bản đó.

**Làm gì:** hướng dẫn thêm lệnh `compress()` của thư viện `headroom-ai` vào app Python hoặc TypeScript, để nén tool output, log, JSON, kết quả tìm kiếm và lịch sử chat trước khi gửi cho LLM. Giữ lại dòng lỗi, stack trace, phần tử đầu/cuối và giá trị bất thường. Bản gốc được cache local nên khôi phục được.

**Khi nào dùng:** app gọi LLM bị tốn token vì log/JSON dài, cần nhét prompt vừa context window, hoặc định tự viết hàm cắt đầu/cuối.

**Cài công cụ (chưa cài trên máy):** chỉ cài khi app cần, vào chính app đó: `pip install headroom-ai` (Python, chạy in-process, không cần API key hay tải model). Với TypeScript, `npm install headroom-ai` vẫn cần proxy Python (`pip install "headroom-ai[proxy]"` rồi `headroom proxy --port 8787`).

**Lưu ý:**
- Mặc định chỉ nén tin nhắn `tool` (và assistant). Dữ liệu nằm trong tin nhắn user thì phải bật `compress_user_messages=True`.
- Đặt `HEADROOM_OFFLINE=1` trong CI/sandbox để chặn kiểm tra cập nhật, tải bảng giá và beacon gửi về.
- Không báo phần trăm tiết kiệm đoán mò; in `tokens_before` và `tokens_after`.
- Nén token cho chính Claude Code/Codex (không phải app) là tính năng khác: `headroom wrap claude`, cài riêng bằng `uv tool install`.

**Ví dụ:** "log tool trong app gửi cho Claude dài quá, nén lại bằng headroom".
