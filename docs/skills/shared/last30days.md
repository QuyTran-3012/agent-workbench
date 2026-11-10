# last30days

**Làm gì:** nghiên cứu xem mọi người nói gì về một chủ đề trong 30 ngày gần đây. Gom bài và lượt tương tác từ Reddit, X, YouTube, TikTok, Hacker News, Polymarket, GitHub và web, rồi tóm tắt có trích dẫn.

**Khi nào dùng:** tìm xu hướng, phản ứng cộng đồng về một sản phẩm/sự kiện, so sánh hai công cụ, lên ý tưởng nội dung. Gọi bằng `/last30days <chủ đề>`, ví dụ `/last30days AI video tools`. Có `doctor` để kiểm tra nguồn nào đang hỏng.

**Cần có:**
- **Python 3.12+**: đã cài 3.12.16 qua `uv python install 3.12` (2026-11-10). Skill tự tìm nó bằng `uv python find '>=3.12'`, không cần thêm vào PATH.
- `yt-dlp` cho YouTube. Hacker News, Polymarket, Reddit công khai chạy không cần key.
- Key tùy chọn (đặt trong `~/.config/last30days/.env`, không commit): `SCRAPECREATORS_API_KEY` cho TikTok/Instagram (10.000 lượt miễn phí), `X_BEARER_TOKEN` hoặc `XAI_API_KEY` cho X, v.v.
- Lần chạy đầu có wizard cài đặt. Skill chỉ đọc cookie trình duyệt khi bạn đồng ý; từ chối thì vẫn chạy với các nguồn không cần cookie.

**Lưu ý:** báo cáo được lưu ở `~/Documents/Last30Days`. Chỉ đăng lên `ht-ml.app` khi bạn yêu cầu rõ (trang công khai mặc định).

**Nguồn:** [mvanhorn/last30days-skill](https://github.com/mvanhorn/last30days-skill) (MIT), commit `c567827`, v3.33.2, cài 2026-11-10. Bỏ `assets/` (ảnh, nhạc demo 14MB) và `agents/` theo `.skillignore` của repo gốc.
