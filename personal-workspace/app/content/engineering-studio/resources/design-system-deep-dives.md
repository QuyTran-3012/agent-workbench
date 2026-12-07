# Phụ lục A: Các chủ đề Senior phải đào sâu

---

Bốn chủ đề kỹ thuật cốt lõi định hình đẳng cấp Senior: Component API, Token Architecture, Bundle Optimization & A11y Engineering.

---

## Bốn Chủ đề Chuyên sâu: API, Tokens, Bundle & A11y

> **Thời lượng:** 4 giờ

> **Nguồn:** design-system-senior-frontend-roadmap.md (## Phụ lục A: các chủ đề Senior phải đào sâu)

### Mục tiêu
- 1. Thiết kế Component API: Props an toàn kiểu, `asChild`, composition và chống over-engineering.
- 2. Kiến trúc Design Token: Phân biệt rõ khi nào dùng semantic token chung, khi nào override ở component.
- 3. Performance và tối ưu bundle: Xử lý tree-shaking icon, re-render context, duplicate CSS, hydration mismatch, và virtualization cho DataTable.
- 4. Accessibility Engineering nâng cao: Xây dựng Dialog primitive xử lý hoàn hảo accessible name, focus trap, escape key, scroll lock, nested dialogs.

Tổng hợp các kỹ thuật cao cấp giải quyết các bài toán hóc búa nhất trong các ứng dụng web phức tạp. Đòi hỏi hiểu sâu cơ chế hoạt động của trình duyệt, React Reconciliation, và tiêu chuẩn ARIA.

### Điểm cốt lõi
- Đo lường bằng React Profiler và Bundle Analyzer trước khi quyết định tối ưu hóa bất kỳ thành phần nào.

### Cạm bẫy & Đánh đổi
- Bọc `useMemo` và `useCallback` tràn lan khắp nơi mà không hiểu rằng chi phí khởi tạo hook đôi khi còn lớn hơn chi phí tính toán lại hàm đơn giản.

### Câu hỏi tự đánh giá
1. Tại sao việc import Button lại có thể kéo theo toàn bộ thư viện Lucide Icon và cách cấu hình package exports để loại bỏ triệt để lỗi này?
