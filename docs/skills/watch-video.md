# watch-video

Nguồn: `coreyhaines31/makerskills@watch-video` (skills.sh, khoảng 900 lượt cài, repo khoảng 890 sao, MIT), bản 0.2.3. Đã thêm mục "Local overrides" ở đầu `SKILL.md` cho máy Windows này. Là skill riêng của `youtube-channel/` (`youtube-channel/.claude/skills/watch-video/`), chỉ có tác dụng khi làm việc trong thư mục đó.

**Làm gì:** "xem" video giúp AI: lấy phụ đề hoặc chép lời, cắt khung hình để Claude nhìn, rồi viết tóm tắt có mốc thời gian. Chạy được với YouTube, TikTok, Vimeo, Loom, file `.mp4` trên máy, và mọi trang yt-dlp hỗ trợ.

**3 mức (chọn khi gọi):**
- `transcript` (mặc định): chỉ lấy lời nói. Nhanh, miễn phí.
- `visual`: lời nói, khung hình mỗi 5 đến 30 giây, và mô tả các khoảnh khắc quan trọng.
- `multimodal`: gửi cả video cho Gemini nếu có `GEMINI_API_KEY` (tốn tiền). Không có key thì Claude xem khung hình dày hơn.

**Khi nào dùng:** "/watch-video <link> visual", "xem video này", "tóm tắt video", phân tích video đối thủ cho kênh YouTube.

**Công cụ (đã cài trên máy này):** `yt-dlp` và `faster-whisper` cài bằng `python -m pip install "yt-dlp[default]" faster-whisper`. Với YouTube, yt-dlp cần Node 22 làm JS runtime (Node 20 mặc định quá cũ); cờ này đã ghi sẵn trong skill. ffmpeg cài bằng `winget install Gyan.FFmpeg`. Máy mới thì cài lại các gói này.

**Lưu ý:**
- Kết quả lưu ở `D:\claude-storage-local\videos\`, ngoài git.
- Video trên 10 phút: skill hỏi trước khi chạy `visual` hoặc `multimodal` vì tốn token.
- Lần đầu chép lời bằng Whisper sẽ tải model (khoảng 1.5 GB) và chạy chậm trên CPU. Nếu video có sẵn phụ đề thì skill không cần đến Whisper.
- Bỏ qua phần "second-brain" và các skill trong mục "Composes with": repo này không có.

**Ví dụ:** "/watch-video https://youtu.be/xxxx visual, phân tích cách mở đầu video".
