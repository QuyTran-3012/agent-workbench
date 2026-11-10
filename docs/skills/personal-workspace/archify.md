# Archify — đã cài riêng dự án

Nguồn kiểm tra ngày 2026-11-08: [tt-a1i/archify](https://github.com/tt-a1i/archify), [skill trên skills.sh](https://skills.sh/tt-a1i/archify/archify). Khoảng 190 nghìn lượt cài và 95 nghìn sao, số liệu thay đổi theo thời điểm.

## Phù hợp với dự án thế nào?

Archify tạo sơ đồ và trang giải thích HTML tương tác; skill hỗ trợ các loại architecture, sequence, dataflow, lifecycle và ERD, có bước render/validate. Nó có thể nhận mô tả hoặc sơ đồ Mermaid, hoặc dùng bằng chứng từ code để vẽ sơ đồ. [Hướng dẫn gốc](https://github.com/tt-a1i/archify/blob/main/archify/SKILL.md)

Đề xuất cho Personal Workspace: dùng `design-architecture.md` làm nguồn quyết định; khi cần chia sẻ trực quan, dùng Archify sinh bản HTML dẫn xuất. `design-system.md` vẫn quản lý UI. Không dùng Archify để thiết kế màn hình dashboard hoặc thay người phát triển quyết định kiến trúc.

Đã cài **Archify 3.2.0** tại `personal-workspace/.claude/skills/archify/`, giữ đầy đủ runtime/schema/template và license. `doctor` chính thức đã chạy thành công trên Node v20.3.1. Chưa tạo sơ đồ, quét repo hoặc xác minh chất lượng một artifact cụ thể.

Chạy từ gốc repo:

```powershell
./personal-workspace/tools/archify.ps1 doctor
```

Trước khi chạy cần đọc phiên bản SKILL.md thực tế. Chỉ báo sơ đồ đã được xác minh khi các bước kiểm tra tương ứng chạy thành công; kiểm tra tự động không đồng nghĩa đã xem xét chất lượng hình ảnh.

Nguồn và commit đã cài nằm ở [web-skills-sources.json](../web-skills-sources.json). Bản copy trong dự án là nguồn chạy cho các agent; agent không tự phát hiện skill lồng cần đọc SKILL.md theo đường dẫn này. Không cài global hoặc sửa cấu hình các agent. Khi tạo sơ đồ, dùng thư mục output bên trong dự án và phân biệt bản mô tả mục tiêu với sơ đồ có bằng chứng từ code.
