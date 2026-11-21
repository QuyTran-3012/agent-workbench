# Hồ sơ thiết kế Nhà Thầu Miền Tây để duyệt

> Bản lưu v0.1, đã được thay bằng [hồ sơ hiện hành](../../README.md). Không dùng bản này làm phân quyền hoặc scope triển khai mới.

Phiên bản 0.1 · 2026-11-20 · **Đã soạn bản đề xuất, chưa được người dùng duyệt**.

Bộ tài liệu dành cho web responsive của khách hàng, nhà thầu và Admin. Đã thực hiện tuần tự bốn bước theo yêu cầu; chưa lập trình ứng dụng, chạy migration, mua dịch vụ hoặc triển khai hạ tầng.

## Thứ tự đọc

| Bước | Tài liệu | Skill chính | Nội dung để duyệt |
|---|---|---|---|
| 1 | [Software Architecture](software-architecture.md) | architecture-patterns | Module, phân lớp, phụ thuộc, lựa chọn công nghệ và đánh đổi |
| 2 | [System Design](system-design.md) | senior-architect | Tải, ERD logic, API, transaction, file, job, bảo mật, triển khai và khôi phục |
| 3 | [UI/UX](ui-ux.md) | ui-ux-pro-max | Điều hướng, inventory màn hình, user flow, wireframe, trạng thái và accessibility |
| 4 | [Design System](design-system.md) | design-system-patterns | Token ba tầng, palette, chữ, component và quy tắc nhất quán |

[Nguồn và dấu vân tay của 4 skill](skill-sources.json). Ba skill được tải theo commit cố định; ui-ux-pro-max được sao chép đầy đủ từ bản local personal-workspace, có hash để phân biệt với upstream. Các skill được đọc trực tiếp trong phiên này; việc tự xuất hiện trong selector phụ thuộc cơ chế discovery ở phiên tiếp theo.

## Bản vẽ

| Bản vẽ | PNG xem nhanh | SVG phóng to |
|---|---|---|
| Kiến trúc phần mềm | [Ảnh](diagrams/architecture-overview.png) | [Vector](diagrams/architecture-overview.svg) |
| Sequence chọn nhà thầu | [Ảnh](diagrams/system-award-sequence.png) | [Vector](diagrams/system-award-sequence.svg) |
| Wireframe ba màn hình mẫu | [Ảnh](diagrams/ui-wireframes.png) | [Vector](diagrams/ui-wireframes.svg) |
| Bảng Design System | [Ảnh](diagrams/design-system-board.png) | [Vector](diagrams/design-system-board.svg) |

Các tài liệu còn có Mermaid cho context, module, ERD, upload và UI flow. SVG/PNG là tài liệu tĩnh; không phải prototype tương tác hay code ứng dụng. Ví dụ tên nhà thầu, số tiền và trạng thái trong ảnh đều là dữ liệu minh họa.

## Quyết định cần duyệt

Phần dưới đây là đề xuất thiết kế để hoàn thành hồ sơ, **chưa tự chuyển thành yêu cầu đã được anh chốt**. Nội dung không làm phát sinh chat, thanh toán hoặc dịch vụ ngoài phạm vi.

| Mã | Đề xuất | Ảnh hưởng nếu đổi |
|---|---|---|
| A-01 | Modular monolith: web/API Next.js chia module, worker riêng, PostgreSQL riêng | Cấu trúc code và chi phí vận hành |
| A-05 | React/TypeScript, Better Auth, Prisma major tương thích, object storage, pg-boss; patch pin sau kiểm chứng | Dependency và hạ tầng, chưa cài package ứng dụng |
| P-01 | Admin duyệt nhu cầu và điều phối lời mời nhà thầu theo địa bàn/dịch vụ; chưa cho mọi nhà thầu xem mọi nhu cầu | Quy trình Admin và cách phân phối cơ hội |
| P-02 | Nhà thầu đã duyệt và được mời chỉ xem thông tin khái quát; xem địa chỉ/liên hệ và file riêng sau khi nhận lời mời và chủ nhà đồng ý cấp quyền. Giấy tờ xác minh không thuộc quyền này | Policy dữ liệu, consent và UI liên hệ |
| P-03 | Báo giá theo dòng, có phiên bản, phạm vi/loại trừ và hiệu lực; chốt cách ghi thuế/làm tròn trước code | Database, API và màn hình so sánh |
| P-04 | Chỉ ảnh JPEG/PNG/WebP và PDF; ảnh ≤10 MB, PDF ≤20 MB, tối đa 10 file/nhu cầu; quét file trước dùng | Upload UX, dung lượng và chi phí worker |
| P-05 | Nhà thầu đề nghị, chủ nhà xác nhận hoàn thành; một đánh giá chủ nhà/công trình hoàn thành | Quyền trạng thái và đánh giá |
| P-06 | Một user có thể là chủ nhà và owner hồ sơ nhà thầu; chưa mở UI nhiều nhân viên/nhà thầu | Onboarding, chuyển không gian, membership |
| N-01 | Mức tải pilot và các SLO ở System Design chỉ là giả định; duyệt mức mất dữ liệu và hỗ trợ trước cam kết | Hạ tầng, backup/PITR và chi phí |
| D-01 | Giao diện sáng, palette teal/neutral, system font; component cho cả ba không gian | Hình ảnh thương hiệu và phạm vi UI |

Các điểm chưa quyết định đủ: tiêu chí/giấy tờ xác minh, thời hạn giữ dữ liệu, cách thay nhà thầu sau lựa chọn, thời hạn phản hồi/khiếu nại, chính sách xử lý review vi phạm. Bản thiết kế có đường đi an toàn ban đầu nhưng chưa coi các chính sách này đã được vận hành chấp nhận.

## Phạm vi đã chốt và cách dùng tài liệu

[business-features.md](../../../business-features.md) là nguồn yêu cầu đã trao đổi. Liên hệ bằng số điện thoại hoặc link Zalo; ký kết/thanh toán bên ngoài. Bỏ native app, chat, ký điện tử, thanh toán trên website, giữ tiền và giao dịch vật liệu.

Bốn tài liệu trong thư mục này là bản đề xuất chi tiết mới cho lượt duyệt hiện tại. [project-definition.md](../../../project-definition.md) giữ vai trò tài liệu tổng hợp tham khảo cũ; khi có khác biệt về đề xuất, dùng bộ hồ sơ mới để thảo luận, không ngầm sửa phạm vi đã chốt. Sau khi duyệt mới cập nhật trạng thái và lập kế hoạch code. Chưa có báo giá mới hoặc lịch triển khai đã chốt cho web.

## Kiểm tra đã thực hiện

- Đã kiểm 4 thư mục skill có SKILL.md và giữ license/tài nguyên đi kèm; nguồn, commit/hash được ghi trong manifest.
- Đã soạn tuần tự bốn tài liệu và đối chiếu mã quyết định, tên trạng thái, scope web và liên kết nội bộ.
- Đã render bốn SVG thành PNG bằng Chrome headless, xem ảnh để kiểm chữ/bố cục/đường nối chính và kiểm text không vượt canvas.
- Đã tính tỷ lệ tương phản các cặp màu được ghi trong Design System.
- Các sơ đồ Mermaid được lưu như nguồn chỉnh sửa; chưa xác nhận render từng Mermaid trên mọi trình xem Markdown. Các PNG/SVG độc lập có thể mở trực tiếp.
- Chưa có sản phẩm để chạy test, load test, restore drill, accessibility audit hoặc pentest. Chưa có prototype tương tác hay nghiên cứu người dùng thật.

## Nguồn kỹ thuật đối chiếu

Tra cứu ngày 2026-11-20. Nguồn hỗ trợ nguyên tắc kỹ thuật; không chứng minh sản phẩm đã đáp ứng chúng.

- [Next.js — data security](https://nextjs.org/docs/app/guides/data-security).
- [Better Auth — Prisma adapter](https://better-auth.com/docs/adapters/prisma).
- [PostgreSQL — explicit locking](https://www.postgresql.org/docs/current/explicit-locking.html).
- [OWASP ASVS](https://asvs.owasp.org/).
- [W3C WCAG 2.2 quick reference](https://www.w3.org/WAI/WCAG22/quickref/).
