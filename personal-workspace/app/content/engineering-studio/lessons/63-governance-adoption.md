# Phần 6: Senior Design System Engineering

Governance, mô hình đóng góp, tương thích ngược, RFC/ADR, Codemod, đo lường Adoption và cân bằng nhất quán vs linh hoạt.

> **Thời gian:** Tuần 14–16

## Mục tiêu

- Mô hình quản trị (Governance Model): Centralized (Tập trung), Federated (Liên kết), Hybrid (Lai).
- Chính sách duy trì tương thích ngược và kế hoạch Deprecation có lộ trình rõ ràng.
- Viết Codemod (sử dụng jscodeshift / ast-grep) để tự động hóa việc nâng cấp mã nguồn cho hàng trăm lập trình viên.
- Đo lường mức độ được áp dụng (Adoption Metrics): Tỷ lệ component của Design System so với code custom, số lượng token được dùng.
- Cân bằng giữa sự Nhất quán (Consistency) và tính Linh hoạt (Flexibility) cho các team sản phẩm.
- Soạn thảo tài liệu System Design cho hệ thống thiết kế đa sản phẩm.
- Viết 1 RFC đề xuất thay đổi lớn (ví dụ: đổi kiến trúc Button API hoặc nâng cấp Token v2).
- Lập kế hoạch di chuyển (Migration Plan) cho ba ứng dụng lớn.

## Quản trị Hệ thống Thiết kế: Governance, Adoption, Codemod & RFC

> **Thời lượng:** 4 giờ

Design System cần cả chất lượng code, sự phối hợp giữa con người và mức độ áp dụng (Adoption) của các team sản phẩm. Một hệ thống thiết kế dù đẹp đến đâu nhưng các team sản phẩm từ chối dùng hoặc liên tục 'vượt rào' tự viết CSS riêng thì cần tìm hiểu nhu cầu chưa được đáp ứng, chi phí tích hợp và lý do các team không dùng hệ thống. Senior Design System Engineer phải đóng vai trò là người lắng nghe, thiết lập quy trình đóng góp minh bạch (RFC), hỗ trợ các team migrate bằng Codemod tự động và đo lường chỉ số đón nhận định kỳ.

### Danh mục trọng tâm
- [ ] Governance và mô hình đóng góp
- [ ] Tương thích ngược và chiến lược migration
- [ ] Kiến trúc nhiều sản phẩm, nhiều brand
- [ ] RFC, ADR và cách ra quyết định kỹ thuật
- [ ] Chỉ số adoption, ownership, bảo trì

### Ví dụ thực tế: Quy tắc Cấm Tạo Bản Sao MASTER trong Personal Workspace

Trong Personal Workspace (`AGENTS.md` & `design-system.md`): Quy định chặt chẽ: 'Hai thiết kế nguồn là design-system.md cho UI/UX và design-architecture.md cho kỹ thuật. Không tạo MASTER.md lặp lại nội dung'. Khi thêm component mới, phải cập nhật trực tiếp nguồn chuẩn, tránh tạo bản sao tài liệu làm phân mảnh nguồn thông tin kiến trúc.

### Điểm cốt lõi
- Design System là một Sản phẩm phục vụ Khách hàng nội bộ (các developer và designer khác). Hãy đối xử với họ như khách hàng thực thụ.
- Khi có breaking change, cung cấp hướng dẫn migration và Codemod cho những phép đổi có thể tự động hóa an toàn. Những trường hợp cần hiểu nghiệp vụ phải được ghi rõ để các team kiểm tra và sửa tay.

### Cạm bẫy & Đánh đổi
- Quản lý độc tài (Dictatorial Governance): Cấm đoán mọi sự tùy biến khiến các team bị tắc nghẽn tiến độ ra mắt tính năng và tìm cách lách luật.

## Bản Thiết Kế Hệ Thống, 1 RFC & Migration Plan

> **Thời lượng:** 4 giờ

Bộ tài liệu hoàn chỉnh thể hiện tư duy chiến lược và năng lực dẫn dắt của một Design System Lead: Phân tích tác động, kế hoạch rollout từng đợt, cơ chế cảnh báo deprecation và chỉ số đo lường thành công.

### Điểm cốt lõi
- Một migration plan khả thi giúp các team sản phẩm di chuyển dần từng trang mà không làm gián đoạn việc phát triển tính năng mới.

## Thực hành

### Sản phẩm bàn giao: Tài liệu system design, một RFC và một migration plan
Bộ tài liệu quản trị và di chuyển hệ thống thiết kế quy mô lớn kèm chính sách deprecation minh bạch.

## Kiểm tra tự đánh giá

1. Viết một Codemod đơn giản bằng jscodeshift đổi tên prop `isPrimary={true}` thành `variant='primary'` trên toàn bộ file `.tsx`.
2. Làm thế nào để đồng bộ giữa bản thiết kế trên Figma và các token/component trong code để phát hiện và xử lý sai lệch kịp thời?

## Tài liệu tham khảo
- Nguồn: design-system-senior-frontend-roadmap.md (## Phần 6: Senior Design System Engineering (tuần 14–16))
- Nguồn: design-system-senior-frontend-roadmap.md (## Phần 6: Senior Design System Engineering (tuần 14–16) - Việc cần xong)

## Liên quan

- [Bài 10: Frontend Architecture & Design Patterns](/engineering-studio/lessons/10): ADR, conventions và đánh đổi khi chuẩn hóa kiến trúc.
