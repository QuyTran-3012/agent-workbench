# baoyu-url-to-markdown

Nguồn: `jimliu/baoyu-skills`, thư mục `skills/baoyu-url-to-markdown` (MIT, bản 1.61.0), chép tay ngày 2026-11-08 vì `npx skills` lỗi trên Node 20. Là skill riêng của `youtube-channel/` (`youtube-channel/.claude/skills/baoyu-url-to-markdown/`). Đã thêm mục "Local overrides" ở đầu `SKILL.md` và một bản vá nhỏ (xem dưới).

**Làm gì:** mở một trang web bằng Chrome (chạy ẩn), tách phần bài viết, lưu thành `.md` và tải ảnh về thư mục `imgs/` cạnh file, link ảnh trong `.md` trỏ sang file trên máy. Có kiểu riêng cho X/Twitter, phụ đề YouTube, Hacker News.

**Khi nào dùng:** bước 1 của pipeline `youtube-channel/remotion/pipeline/news-review/`: lấy bài báo kèm ảnh về làm nguyên liệu video.

**Cài trên máy mới:**
1. `winget install --id Oven-sh.Bun --exact`
2. `bun install --cwd youtube-channel/.claude/skills/baoyu-url-to-markdown/scripts`

**Lệnh (chạy từ gốc repo trong Git Bash):**

```bash
BAOYU_EXTRACTOR=readability sh youtube-channel/.claude/skills/baoyu-url-to-markdown/scripts/baoyu-fetch "<link>" \
  --output youtube-channel/remotion/input/news-review/<tên-miền>/<tên>/<tên>.md --download-media
```

**Lưu ý:**
- Cấu hình ở `youtube-channel/.baoyu-skills/baoyu-url-to-markdown/EXTEND.md`: luôn tải ảnh, lưu dưới `youtube-channel/remotion/input/news-review/` (git-ignore). Xóa file này thì skill sẽ hỏi lại từ đầu.
- Với VnExpress, cách tách mặc định ra danh sách bài liên quan hoặc phần bình luận. Thêm `BAOYU_EXTRACTOR=readability` (bản vá trong `scripts/lib/extract/html-to-markdown.ts`) thì ra đúng thân bài. Luôn đọc lại file `.md` sau khi chạy.
- Ảnh có thể lẫn ảnh quảng cáo; lọc tay trước khi dùng.
- Khi tách trên máy cho kết quả kém, mã gốc có thể gửi link sang dịch vụ `defuddle.md`. Chỉ dùng với trang công khai.
- Cập nhật từ bản gốc thì nhớ vá lại hai chỗ trên.
- Ảnh báo chí có bản quyền của tòa soạn: dùng để tham khảo, đưa lên video cần xin phép hoặc thay bằng ảnh tự làm.
