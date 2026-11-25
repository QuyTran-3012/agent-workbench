# Phần 3: Component Engineering

Atomic design, thiết kế API Props an toàn kiểu, Composition, Compound components, Headless UI và Polymorphism.

> **Thời gian:** Tuần 5–7

## Mục tiêu

- Áp dụng Atomic Design vào phân chia ranh giới component trong ứng dụng thực tế.
- Thiết kế Props API chuẩn Senior: chống bùng nổ boolean props (`isPrimary`, `isDanger`, `isOutline`) bằng Discriminated Unions.
- Kỹ thuật Composition, Slot pattern và Compound Components (sử dụng React Context có kiểm soát).
- Xây dựng Controlled vs Uncontrolled Components, máy trạng thái (State Machine).
- Mô hình Headless UI và tính đa hình (Polymorphism) qua thuộc tính `asChild` / render props.
- Xây dựng hoàn chỉnh bộ core components: Button, Input, Checkbox, Select, Dialog, Tabs, Tooltip, Dropdown, DataTable Generic.
- Tất cả components đều có API nhất quán, hỗ trợ bàn phím và TypeScript an toàn.

## Kỹ nghệ Thành phần UI: Props API, Composition & Headless Polymorphism

> **Thời lượng:** 5 giờ

Một component tồi có hàng chục boolean flags xung đột nhau: `<Button primary secondary outline danger />`. Một Senior Engineer thiết kế API thanh lịch: `<Button variant='solid' tone='danger' />`. Headless UI (như Base UI, Radix UI) tách biệt hoàn toàn hành vi tương tác và a11y khỏi phần giao diện, cho phép lập trình viên tái sử dụng 100% logic phức tạp mà vẫn toàn quyền tự do tạo hình phong cách.

### Danh mục trọng tâm
- [ ] Atomic Design và ranh giới component
- [ ] Thiết kế props API, discriminated unions, generics
- [ ] Composition, slots, compound components
- [ ] Controlled/uncontrolled component, state machine
- [ ] Headless UI, polymorphism, ref forwarding

### Ví dụ thực tế: Thư viện Thành phần shadcn trong Personal Workspace

Trong Personal Workspace: Các component nền tảng (`Button`, `Card`, `Dialog`, `Sheet`, `DropdownMenu`) được xây dựng trên `@base-ui/react`. Nút bấm dùng `variant` và `size`, hỗ trợ thuộc tính đa hình `render={<Link href='...' />}` giúp kết hợp liền mạch với Next.js Link mà không sinh thẻ DOM thừa.

### Điểm cốt lõi
- Ưu tiên Composition hơn Configuration: Ghép nối các component nhỏ linh hoạt hơn nhiều so với việc tạo một siêu component có 50 props.
- Luôn dùng `forwardRef` để thành phần có thể tương thích với các thư viện hoạt ảnh và quản lý focus.

### Cạm bẫy & Đánh đổi
- Compound components sử dụng Context mà không kiểm tra giá trị null: khi người dùng quên bọc trong thẻ cha, ứng dụng crash không có thông báo lỗi rõ ràng.

## Thư viện 10–15 Core Components Tái sử dụng

> **Thời lượng:** 5 giờ

Hoàn thành gói component có tính tái sử dụng cao, không rò rỉ chi tiết cài đặt nội bộ, xử lý hoàn hảo các trường hợp biên (edge cases) như loading state, disabled state và focus restoration.

### Điểm cốt lõi
- Tập trung hoàn thiện sâu 10 component cốt lõi có chất lượng đỉnh cao hơn là làm 50 component sơ sài.

## Từ vựng kỹ thuật

| Thuật ngữ | Tiếng Việt | Định nghĩa |
|---|---|---|
| **Atomic Design Methodology** | Phương pháp phân cấp nguyên tử trong thiết kế giao diện | Mô hình phân tầng UI theo 5 cấp độ: Atoms (Nút, Input, Icon) -> Molecules (Thanh tìm kiếm gồm Input + Nút) -> Organisms (Header, Sidebar) -> Templates (Khung trang) -> Pages (Trang hoàn chỉnh với dữ liệu thật). |
| **Headless UI & Polymorphism (asChild)** | Thành phần không giao diện và Tính đa hình | Headless UI (như Radix UI, Base UI) cung cấp 100% logic tương tác, trạng thái ARIA và bàn phím mà không ép buộc bất kỳ style CSS nào. Thuộc tính 'asChild' cho phép gán toàn bộ hành vi lên một thẻ HTML con tùy ý mà không tạo thêm thẻ div bao bọc thừa. |

## Thực hành

### Sản phẩm bàn giao: 10–15 component dùng lại được, API nhất quán
Thư viện component hoàn chỉnh có tài liệu props, ví dụ sử dụng và bài test hành vi tương tác.

## Kiểm tra tự đánh giá

1. Viết kiểu dữ liệu TypeScript cho component `Select<T>` dạng Generic có Type-safety đầy đủ cho giá trị được chọn.
2. Làm thế nào để xử lý Race Condition trong một component Async Autocomplete khi người dùng gõ phím liên tục?

## Tài liệu tham khảo
- Nguồn: design-system-senior-frontend-roadmap.md (## Phần 3: Component Engineering (tuần 5–7))
- Nguồn: design-system-senior-frontend-roadmap.md (## Phần 3: Component Engineering (tuần 5–7) - Việc cần xong)
