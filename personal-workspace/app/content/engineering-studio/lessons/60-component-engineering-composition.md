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

API component với nhiều boolean flags có thể cho phép các tổ hợp xung đột: `<Button primary secondary outline danger />`. Có thể biểu diễn biến thể rõ ràng hơn bằng: `<Button variant='solid' tone='danger' />`. Headless UI (như Base UI, Radix UI) tách biệt hoàn toàn hành vi tương tác và a11y khỏi phần giao diện, cho phép lập trình viên tái sử dụng logic tương tác đã có và tùy chỉnh phần trình bày. Người tích hợp vẫn phải kiểm tra ngữ nghĩa HTML, accessible name và hành vi của component sau khi tùy biến.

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
- Truyền ref tới đúng phần tử DOM để tương thích với thư viện hoạt ảnh và quản lý focus. Với API React yêu cầu wrapper, dùng `forwardRef`; trong React 19 có thể nhận `ref` như một prop. Chọn cách phù hợp với phiên bản React mà thư viện hỗ trợ.

### Cạm bẫy & Đánh đổi
- Compound components sử dụng Context mà không kiểm tra giá trị null: khi người dùng quên bọc trong thẻ cha, ứng dụng crash không có thông báo lỗi rõ ràng.

## Thư viện 10–15 Core Components Tái sử dụng

> **Thời lượng:** 5 giờ

Hoàn thành gói component có tính tái sử dụng cao, không rò rỉ chi tiết cài đặt nội bộ, kiểm tra đầy đủ các trường hợp biên (edge cases) như loading state, disabled state và focus restoration.

### Điểm cốt lõi
- Tập trung hoàn thiện sâu 10 component cốt lõi có API và hành vi được kiểm thử kỹ hơn là làm 50 component sơ sài.

## Từ vựng kỹ thuật

| Thuật ngữ | Tiếng Việt | Định nghĩa |
|---|---|---|
| **Atomic Design Methodology** | Phương pháp phân cấp nguyên tử trong thiết kế giao diện | Mô hình phân tầng UI theo 5 cấp độ: Atoms (Nút, Input, Icon) -> Molecules (Thanh tìm kiếm gồm Input + Nút) -> Organisms (Header, Sidebar) -> Templates (Khung trang) -> Pages (Trang hoàn chỉnh với dữ liệu thật). |
| **Headless UI & Polymorphism (asChild)** | Thành phần không giao diện và Tính đa hình | Headless UI (như Radix UI, Base UI) cung cấp logic tương tác, trạng thái ARIA và điều hướng bàn phím để người dùng thư viện tùy chỉnh giao diện. Việc tích hợp vẫn phải giữ đúng ngữ nghĩa và kiểm thử accessibility. Radix dùng 'asChild' để ghép hành vi vào phần tử con; Base UI dùng API 'render'. Phần tử đích cần hỗ trợ props và ref cần thiết, đồng thời giữ đúng ngữ nghĩa tương tác; không phải thẻ HTML bất kỳ nào cũng thay thế được nhau. |

## Thực hành

### Sản phẩm bàn giao: 10–15 component dùng lại được, API nhất quán
Thư viện component hoàn chỉnh có tài liệu props, ví dụ sử dụng và bài test hành vi tương tác.

## Kiểm tra tự đánh giá

1. Viết kiểu dữ liệu TypeScript cho component `Select<T>` dạng Generic có Type-safety đầy đủ cho giá trị được chọn.
2. Làm thế nào để xử lý Race Condition trong một component Async Autocomplete khi người dùng gõ phím liên tục?

## Tài liệu tham khảo
- Nguồn: design-system-senior-frontend-roadmap.md (## Phần 3: Component Engineering (tuần 5–7))
- Nguồn: design-system-senior-frontend-roadmap.md (## Phần 3: Component Engineering (tuần 5–7) - Việc cần xong)

## Liên quan

- [Bài 10: Frontend Architecture & Design Patterns](/engineering-studio/lessons/10): composition, interface và state machine.
- [Bài 12: Advanced Frontend Systems](/engineering-studio/lessons/12): hủy request và chặn kết quả autocomplete lỗi thời.
