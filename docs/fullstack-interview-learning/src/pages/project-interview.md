# Phỏng vấn dự án

Mọi dữ kiện dưới đây lấy từ CV. Chỗ ghi `[điền chi tiết thực tế]` là CV không có. Sơ đồ có nhãn **minh họa** chỉ để tập trình bày, hãy vẽ lại theo hệ thống thật.

## Cách trả lời theo STAR

| Phần | Nói gì | Độ dài |
|---|---|---|
| Situation | Sản phẩm, khách hàng, team, vấn đề | 2 câu |
| Task | Phần việc của riêng bạn | 1 câu |
| Action | Bạn làm gì, chọn gì, bỏ gì | dài nhất |
| Result | Kết quả kiểm chứng được | 1–2 câu |

Dùng "I" cho việc bạn làm, "we" cho việc cả team. Không có số liệu thì nói kết quả quan sát được, ví dụ tính năng đã được dùng hoặc test đã chạy qua.

## Smart Hub (Jul 2025 – Apr 2026)

- **Tổng quan và domain:** nền tảng AI cho thiết kế nội thất, khách Nhật.
- **Stack theo CV:** Next.js monorepo, NestJS, MUI, Tailwind CSS, Elasticsearch (chuyển từ OpenSearch).
- **Vai trò:** frontend và backend developer, frontend reviewer. Team 2 frontend, 2 backend, 2 QC.
- **Trách nhiệm:** dựng monorepo với component, API layer và style dùng chung; làm tìm sản phẩm bằng ảnh từ UI đến API; chuyển search backend; làm giao diện trích xuất báo giá PDF; làm luồng sinh ảnh; review code.

### Kiến trúc (minh họa)

`Next.js UI (ảnh + polygon) → NestJS API → dịch vụ nhận diện → Elasticsearch`

### Thử thách, quyết định, trade-off để chuẩn bị

| Chủ đề | Điều nên nói được |
|---|---|
| Chuyển OpenSearch sang Elasticsearch | Cách kiểm tra kết quả tìm kiếm trước và sau; kế hoạch quay lại: `[điền chi tiết thực tế]` |
| Monorepo | Chia sẻ được code, đổi lại build và ranh giới giữa các package phải quản lý |
| Vẽ polygon trên ảnh | Đổi tọa độ khi ảnh được co giãn: `[điền chi tiết thực tế]` |
| Dùng AI agent để migrate | Bạn định nghĩa bước kiểm chứng nào và đã bắt được lỗi gì: `[điền chi tiết thực tế]` |

### Hỏi đáp mẫu

**Q: What did you build yourself in Smart Hub?**
A: I set up the Next.js monorepo and built image-based product search end to end, both the UI that shows the detected polygons and the NestJS API behind it. I also reviewed the frontend code.

**Follow-up:** How did you verify the search migration? How did you handle slow or failed detection?

**STAR:** S: nền tảng nội thất cần tìm sản phẩm từ ảnh. T: bạn làm tính năng từ UI đến API. A: hiển thị polygon, thiết kế API, `[điền quyết định chính]`. R: `[điền kết quả thật]`.

## PIM (Oct 2024 – Mar 2025)

- **Tổng quan và domain:** nền tảng quản lý thông tin sản phẩm, khách Nhật.
- **Stack theo CV:** React, NestJS, ETL service, PDF viewer.
- **Vai trò:** frontend và backend developer, reviewer. Team 4 frontend, 5 backend, 2 QC.
- **Trách nhiệm:** làm màn cấu hình schema trích xuất web và chạy thử với nguồn PDF, web; nhúng PDF viewer và tìm sản phẩm; mở rộng ETL service trên NestJS.

### Kiến trúc (minh họa)

`Nguồn PDF / web → trích xuất theo schema → NestJS ETL → dữ liệu sản phẩm → React UI`

### Thử thách, quyết định, trade-off để chuẩn bị

| Chủ đề | Điều nên nói được |
|---|---|
| Schema trích xuất do người dùng cấu hình | Linh hoạt, đổi lại phải kiểm tra đầu vào và báo lỗi rõ |
| PDF viewer trong trang | Tài liệu lớn làm chậm giao diện; cách xử lý đã dùng: `[điền chi tiết thực tế]` |
| ETL chạy lại | Chạy hai lần không được tạo bản ghi trùng; cách đảm bảo: `[điền chi tiết thực tế]` |

### Hỏi đáp mẫu

**Q: How did you help users trust the extracted data?**
A: I built screens where they can configure the schema and test the extraction on PDF or web sources before relying on it, with the PDF viewer next to the results.

**Follow-up:** What happens when one record fails in the middle of a batch?

**STAR:** S: dữ liệu sản phẩm đến từ PDF và web. T: làm màn cấu hình, chạy thử và mở rộng ETL. A: `[điền chi tiết thực tế]`. R: `[điền kết quả thật]`.

## Smart Exchange (Jan 2023 – hiện tại)

- **Tổng quan và domain:** SaaS quản lý rủi ro ngoại hối cho doanh nghiệp và ngân hàng Nhật.
- **Stack theo CV:** Vue 3, TypeScript, amCharts, SSO, TOTP, Playwright.
- **Vai trò:** frontend developer và reviewer. Team 4 frontend, 5 backend, 2 QC.
- **Trách nhiệm:** dựng cấu trúc frontend ban đầu; làm dashboard amCharts có dải dự báo và cài đặt lưu theo cặp tiền; tích hợp SSO (quản lý mật khẩu, logout đồng bộ, reset TOTP); viết Playwright E2E cho quản lý thành viên tổ chức.

### Kiến trúc (minh họa)

`Vue 3 SPA → SSO portal (đăng nhập) → API backend → dashboard amCharts`

### Thử thách, quyết định, trade-off để chuẩn bị

| Chủ đề | Điều nên nói được |
|---|---|
| Logout đồng bộ | Phiên ở ứng dụng và ở SSO phải cùng kết thúc; trường hợp một bên lỗi |
| Dashboard nhiều dữ liệu | Hủy chart khi rời trang, tránh rò bộ nhớ; chỉ cập nhật series thay đổi |
| Cài đặt theo cặp tiền | Lưu ở client hay server, mỗi cách mất gì: `[điền cách đã dùng]` |
| E2E | Dựa vào auto-waiting, không sleep cố định; tách dữ liệu test |

### Hỏi đáp mẫu

**Q: What was your approach to the frontend architecture?**
A: I set up the initial project structure and proposed library choices, then reviewed merge requests so the team kept to it. `[điền một quyết định cụ thể và lý do]`

**Follow-up:** How does a user get logged out everywhere? How do you keep E2E tests stable?

**STAR:** S: sản phẩm tài chính cần đăng nhập tập trung. T: tích hợp SSO ở frontend. A: xử lý mật khẩu, logout đồng bộ, reset TOTP. R: `[điền kết quả thật]`.

## DNA Explorer (Aug 2026 – Oct 2026)

- **Tổng quan và domain:** công cụ web nội bộ biến tài liệu (PDF, DOCX) và source code thành outline luồng nghiệp vụ để BA làm việc với khách hàng.
- **Stack theo CV:** Node.js, PostgreSQL, Docker Compose.
- **Vai trò và team:** CV không ghi: `[điền chi tiết thực tế]`
- **Trách nhiệm:** thêm mức ưu tiên cho comment, quyền theo vai trò, người được giao và bộ lọc cho luồng phản hồi; đóng gói app bằng Docker Compose.

### Kiến trúc (minh họa)

`Web UI → Node.js app → PostgreSQL` (chạy bằng Docker Compose)

### Trade-off và hỏi đáp

- Kiểm tra quyền phải nằm ở server; ẩn nút trên UI chỉ là tiện dụng.
- Docker Compose đủ cho công cụ nội bộ một máy; nhiều máy hoặc cần tự phục hồi thì phải tính thêm.

**Q: How did you implement role-based permissions?** A: `[điền cách làm thật: bảng vai trò, nơi kiểm tra quyền]`

**Follow-up:** How do you stop a user from calling the API directly?

**STAR:** S: phản hồi của BA khó theo dõi. T: thêm ưu tiên, quyền, người phụ trách, bộ lọc. A: `[điền chi tiết thực tế]`. R: `[điền kết quả thật]`.

## Attainia (Apr 2021 – Jan 2023)

- **Tổng quan và domain:** nền tảng lập kế hoạch thiết bị y tế.
- **Stack theo CV:** Vue, Vuex, REST API.
- **Vai trò:** CV chỉ ghi chức danh chung Frontend Developer. Team 6 frontend, 8 backend, 4 QC, 1 BA.
- **Trách nhiệm:** quản lý người dùng (vai trò, hạn chế theo phòng ban, quyền theo dự án); danh mục sản phẩm (lọc SKU, mẫu item, liên kết sản phẩm); màn requisition và invoice; mở rộng REST API cho luồng duyệt.
- **Kiến trúc (minh họa):** `Vue + Vuex → REST API (luồng duyệt)`

**Trade-off:** quyền nhiều tầng linh hoạt nhưng khó kiểm thử; cần bảng ma trận quyền.

**Q: What made the approval workflow tricky?** A: `[điền chi tiết thực tế]`. Gợi ý: sửa hoặc xóa khi đang chờ duyệt, người duyệt thay thế, hủy và lưu trữ.

**STAR:** S: yêu cầu mua thiết bị phải qua duyệt. T: làm màn hình và mở rộng API. A: kiểm tra sửa/xóa, thay thế người duyệt, hủy hoặc lưu trữ. R: `[điền kết quả thật]`.

## Kardsys (Oct 2020 – Apr 2021)

- **Tổng quan và domain:** nền tảng mobile money cho người dùng Mỹ.
- **Stack theo CV:** Angular.
- **Vai trò và team:** CV không ghi: `[điền chi tiết thực tế]`
- **Trách nhiệm:** luồng thanh toán trong nước, quốc tế và nạp tiền qua chuyển khoản, thẻ ghi nợ, payroll.
- **Kiến trúc (minh họa):** `Angular UI → API thanh toán`

**Trade-off:** kiểm tra ở client giúp người dùng sửa sớm, nhưng server mới là nơi quyết định.

**Q: How do you prevent a double payment from the UI?** A: Khóa nút khi đang gửi và nói rõ server cần idempotency key. Đã làm thật hay chưa: `[điền chi tiết thực tế]`.

**STAR:** S: nhiều cách nạp và chuyển tiền. T: làm luồng Angular. A: `[điền chi tiết thực tế]`. R: `[điền kết quả thật]`.
