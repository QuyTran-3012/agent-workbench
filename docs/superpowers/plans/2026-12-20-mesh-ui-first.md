# MESH ADLC · Kế hoạch triển khai UI trước

- Trạng thái — Đề xuất để duyệt
- Nguồn kỹ thuật — [Thiết kế MESH ADLC](../specs/2026-12-20-mesh-adlc-design.md)
- Mục tiêu đợt đầu — Mở được MESH trên localhost và chạy thử một yêu cầu từ tạo request đến quyết định PR bằng dữ liệu giả. Đăng nhập CLI khi chuẩn bị chạy thật.
- Nguồn giao diện — [Desktop Overview + Manager](../../../mesh-mockups/desktop-overview-manager.html) là mẫu chính. [Mobile Approvals](../../../mesh-mockups/mobile-approvals.html), [Mobile Run trace](../../../mesh-mockups/mobile-run-trace.html) và [Mobile Manager brief](../../../mesh-mockups/mobile-manager-brief.html) cung cấp tình huống tham chiếu cho desktop.

Bản kế hoạch đề xuất đưa phần UI và adapter giả lên trước phần spike của M0. Giữ các điều kiện nghiệm thu trong spec cho từng tính năng thực, kể cả khi chúng được triển khai muộn hơn.

## Phần 1 · Dựng desktop trên localhost

**Kết quả** — Next.js chạy độc lập với một bộ dữ liệu mẫu và trạng thái dùng chung giữa các màn. Các quyết định thử có nhãn mô phỏng.

- [ ] Tạo repo MESH và khung Next.js. Dùng Inter, màu và bố cục của mockup. Đặt cấu trúc tài liệu theo spec và ghi lệnh chạy local.
- [ ] Dựng Overview, Requests & plans, Approvals và Runs & traces. Dữ liệu mẫu có một request đang Verify, một sự cố thuộc request khác và ba quyết định Plan, Design, PR.
- [ ] Dựng ba màn xem bằng chứng. Plan có version, phạm vi file và test. Design có ảnh 1440/1024, trạng thái UI và preview mẫu. PR có base/head, số ca và kết quả kiểm. Mỗi màn hỗ trợ yêu cầu sửa và báo phiên bản đã đổi.
- [ ] Nối Overview với hàng duyệt và run trace. Thể hiện loading, empty, error, mất kết nối và dữ liệu cũ. Thêm tóm tắt Manager và token từ cùng bộ dữ liệu mẫu.
- [ ] Kiểm Chrome tại 1440 và 1024 px, cả tiếng Anh lẫn tiếng Việt. Đi hết luồng bằng bàn phím, kiểm focus, console, nhãn trạng thái và nhất quán giữa các màn.

**Xong khi** — Bạn mở app trên localhost là thấy dữ liệu ngay, xem được bằng chứng cho ba loại duyệt và thử được trường hợp revision đổi. Luồng này chỉ cần tiến trình web.

## Phần 2 · Nối API và engine giả

**Phụ thuộc** — Các màn chính và cấu trúc dữ liệu hiển thị đã ổn định ở Phần 1.

- [ ] Dựng FastAPI, Postgres và migration cho project, request, plan, task, stage run, artifact, approval và event ở phạm vi cần cho luồng đầu. Sinh client TypeScript từ OpenAPI và thay bộ dữ liệu cục bộ bằng API.
- [ ] Dùng registry và worker để chạy một `small-change` với fake adapter. Luồng đi qua tạo request, lập và duyệt plan, implement, verify, security, review, rồi nhận PR giả. Trạng thái và artifact lưu trong DB. Dùng fixture riêng cho nhánh design để kiểm giao diện duyệt đó trước khi có Browser QA thật.
- [ ] Thêm phiên người dùng, duyệt theo revision/digest, idempotency và SSE. Thử hai tab duyệt cùng lúc, mất kết nối rồi nối lại, trả về sửa và chạy lại từ checkpoint.
- [ ] Kiểm worker nhận job trùng và artifact sai revision. Dùng DB test riêng cho integration, chạy Playwright cho luồng chính.

**Xong khi** — Tạo một request mẫu từ UI, duyệt plan và xem worker đi đến PR mô phỏng. Tải lại trang vẫn thấy đúng trace, bằng chứng và lịch sử quyết định. Nhà cung cấp CLI và thao tác GitHub của luồng này đều được giả lập.

## Phần 3 · Kiểm điều kiện chạy thật và đăng nhập CLI

**Phụ thuộc** — Luồng giả đã có thể quan sát và chẩn đoán lỗi từ UI.

- [ ] Chạy các phép thử liên quan đến adapter đầu tiên của M0 bằng repo và thông tin đăng nhập giả. Xác minh lệnh agent không chạm được thông tin xác thực, phiên hoặc DB của request khác. So sánh resume với phiên mới dùng handoff.
- [ ] Khi cách ly đạt, bạn đăng nhập thêm một lần vào môi trường CLI của MESH. Ưu tiên Codex cho lượt đầu. Đo usage của lượt thành công và lượt bị ngắt. Ghi phần thiếu riêng và kiểm giới hạn thời gian, thử lại, ngân sách.
- [ ] Kiểm worker thực thi giới hạn file, tạo ứng viên sạch và gắn bằng chứng vào đúng SHA. Chạy một `small-change` trên repo thử và tạo PR nháp sau khi qua các kiểm tra bắt buộc.
- [ ] Ghi kết quả đạt, chưa đạt hoặc hoãn cho từng CLI và phép thử. Kiểm preview thật trước khi nhận yêu cầu cần Browser QA. Kiểm bảo vệ base trên GitHub trước khi bật merge tự động.

**Xong khi** — Có một PR nháp trên repo thử, UI hiển thị đầu vào, đầu ra, tình trạng usage và bằng chứng của đúng ứng viên. Nếu CLI đầu tiên chưa vượt điều kiện cách ly, chế độ giả tiếp tục phục vụ thử luồng.

## Các mốc còn lại

- [ ] Hoàn thiện duyệt PR thật, quyền merge, ngân sách, bugfix và refactor theo M2.
- [ ] Hoàn thiện prototype và Browser QA trên route thật theo M3.
- [ ] Hoàn thiện Manager, các phần desktop còn lại và eval theo M4–M5. Mobile theo phạm vi sau v1.

**Mốc bàn giao đầu tiên** — Phần 1. Khi duyệt plan, bắt đầu bằng khung Next.js, Overview và một bộ dữ liệu mẫu dùng chung. Phần 2 và 3 dùng cùng app.
