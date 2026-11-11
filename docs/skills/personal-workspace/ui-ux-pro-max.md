# ui-ux-pro-max

- Phạm vi: riêng `personal-workspace`, tại `personal-workspace/.claude/skills/ui-ux-pro-max/`.
- Nguồn: [NextLevelBuilder](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill).
- Vai trò chính: chọn bộ quy chuẩn màu/font/bố cục, thiết kế tương tác và giữ UI nhất quán giữa YouTube, AI Engineer và AI Studio.
- Có `scripts/`, `data/` và `references/` đi kèm; không chỉ chép riêng SKILL.md.
- Công cụ tra cứu dùng Python 3, không cần cài thư viện ngoài. Gọi `scripts/search.py` bằng đường dẫn tuyệt đối tới skill đang cài.
- Lệnh trong `SKILL.md` gọi `scripts/search.py` tính từ thư mục skill (`personal-workspace/.claude/skills/ui-ux-pro-max/`): `cd` vào đó trước khi chạy. Bản gốc dùng `${CLAUDE_PLUGIN_ROOT}` cho kiểu cài plugin; repo này cài bản copy nên biến đó rỗng (đã sửa ngày 2026-11-11).

## Ví dụ chạy từ gốc repo

```powershell
python personal-workspace/.claude/skills/ui-ux-pro-max/scripts/search.py "productivity dashboard" --domain product
python personal-workspace/.claude/skills/ui-ux-pro-max/scripts/search.py "forms navigation" --stack nextjs
python personal-workspace/.claude/skills/ui-ux-pro-max/scripts/search.py "productivity workspace dashboard" --design-system -p "Personal Workspace"
```

Nếu `python` chưa có trong PATH, dùng đường dẫn interpreter Python 3 đã cài trên máy. Có thể cần quyền truy cập ngoài vùng làm việc để chạy interpreter.

Chỉ khi đã đối chiếu kết quả đúng loại sản phẩm mới lưu với `--persist --output-dir <đường-dẫn-tuyệt-đối-tới-personal-workspace>`. Không tự dùng `--force` để ghi đè thiết kế đã có. Kết quả sinh tự động có thể gợi ý landing page dù đang làm dashboard: kiểm tra độ phù hợp, thu hẹp truy vấn rồi mới áp dụng.

Skill này phụ trách UI/UX, không thay thế skill backend hoặc vận hành. `frontend-design` hỗ trợ trau chuốt thẩm mỹ; nếu có nhiều gợi ý khác nhau thì bộ thiết kế đã chốt của dự án là nguồn thống nhất.

Phiên bản đã cài: [web-skills-sources.json](../web-skills-sources.json).
