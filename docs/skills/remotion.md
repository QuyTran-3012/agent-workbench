# remotion (bộ 4 skill)

Nguồn: [remotion-dev/skills](https://github.com/remotion-dev/skills), commit `a2824c6`, chép tay ngày 2026-11-07 vì `npx skills add` lỗi trên Node 20.3.1. Chỉ cài trong `youtube-channel/.claude/skills/`, nên chỉ có tác dụng khi làm việc trong thư mục đó.

**Làm gì:** dựng video bằng code React (chữ chạy, hình, biểu đồ, phụ đề) rồi xuất ra MP4.

| Skill | Dùng khi |
|---|---|
| `remotion-best-practices` | Mục lục chung, đọc trước mọi việc với Remotion |
| `remotion-create` | Tạo project và video mới |
| `remotion-render` | Xuất video |
| `remotion-captions` | Tạo, hiển thị và làm hiệu ứng cho phụ đề |

**Chi phí:** miễn phí cho cá nhân và nhóm tới 3 người, kể cả kiếm tiền. Từ 4 người trở lên phải mua license ($25/tháng mỗi người viết code). Render trên máy không mất phí.

**Lưu ý:**
- Remotion là mã nguồn công khai nhưng không phải mã nguồn mở.
- Khi render, Remotion tự tải trình duyệt riêng của nó.
- Render trong trình duyệt có gửi dữ liệu sử dụng, không tắt được. Render bằng lệnh trên máy thì không.
- `remotion-best-practices` có kèm bản sao các skill khác (bản đồ, SaaS...) ở dạng tài liệu tham khảo; chúng không được nạp thành skill riêng.

**Ví dụ:** "dựng video dọc 30 giây tóm tắt bài báo này bằng Remotion, có phụ đề".

**Cập nhật:** chép lại thư mục từ repo gốc, vì đây là bản copy và không tự cập nhật.
