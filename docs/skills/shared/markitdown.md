# markitdown

Nguồn: `davila7/claude-code-templates@markitdown` (skills.sh, khoảng 2.5K lượt cài), bọc công cụ `microsoft/markitdown` (MIT). Đã bỏ mục quảng cáo "scientific schematics" ở đầu `SKILL.md` vì nó gọi một script không có trong skill.

**Làm gì:** đổi PDF, Word, PowerPoint, Excel, HTML, CSV, JSON, EPUB, zip... sang Markdown để AI đọc đỡ tốn token.

**Khi nào dùng:** "chuyển file PDF/Word này sang markdown", trước khi đưa tài liệu dài cho AI xử lý.

**Cài công cụ (chưa cài trên máy):** `pip install "markitdown[pdf,docx]"` (cần Python 3.10 trở lên), rồi `markitdown file.pdf -o file.md`. Chạy local, không cần API key.

**Lưu ý:**
- PDF scan (chỉ là ảnh) cần OCR; chức năng mô tả ảnh bằng AI cần API key (OpenRouter), không bật mặc định.
- Bảng phức tạp có thể bị lệch.
- Không đưa file không tin cậy cho nó.

**Ví dụ:** "đổi docs/bao-cao.pdf sang markdown".
