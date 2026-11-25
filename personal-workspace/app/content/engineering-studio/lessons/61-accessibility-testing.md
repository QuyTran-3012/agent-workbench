# Phần 4: Accessibility và Testing

WCAG 2.2 AA, tương tác bàn phím, Roving Tabindex, Focus Trap, Unit/Interaction/Visual Regression Test.

> **Thời gian:** Tuần 8–10

## Mục tiêu

- Nắm vững chuẩn WCAG 2.2 AA và WAI-ARIA Authoring Practices.
- Điều hướng bàn phím: Roving Tabindex, phím Mũi tên trong Menu/Tabs, phím Tab, Space, Enter và Escape.
- Quản lý Focus: Focus Trap trong Modal Dialog, khóa cuộn trang (Scroll Lock) và trả Focus về nút kích hoạt ban đầu khi đóng.
- Kim tự tháp kiểm thử cho Design System: Unit tests (Vitest), Interaction tests (@storybook/test), Visual Regression (Playwright).
- Thực nghiệm với công cụ hỗ trợ người khuyết tật: Screen Reader (VoiceOver, NVDA).
- Viết bộ test bàn phím tự động cho Dialog và Dropdown Menu bằng Playwright.
- Tích hợp công cụ quét a11y tự động (axe-core) vào pipeline CI.

## Khả năng Tiếp cận Toàn diện & Chiến lược Kiểm thử Đa Tầng

> **Thời lượng:** 4 giờ

Accessibility (a11y) cần ngữ nghĩa, nhãn và tương tác bàn phím đúng; thêm các thuộc tính `aria-*` riêng lẻ chưa đủ. Quy tắc đầu tiên của ARIA: 'Đừng dùng ARIA nếu có thể dùng thẻ HTML có sẵn đúng ngữ nghĩa' (Semantic HTML). Một Dialog dùng được trên production bắt buộc phải giữ focus bên trong modal (Focus Trap), ngăn tương tác và truy cập nội dung nền (ví dụ bằng `inert`, kết hợp kỹ thuật ARIA phù hợp), rồi trả focus về nút đã mở modal khi người dùng bấm Escape. Nếu nút đó không còn tồn tại, chuyển focus tới vị trí hợp lý trong luồng công việc. Không đặt `aria-hidden='true'` lên phần tử đang chứa focus.

### Danh mục trọng tâm
- [ ] WCAG 2.2, semantic HTML, ARIA
- [ ] Tương tác bàn phím, roving tabindex
- [ ] Focus trap, trả focus, portal
- [ ] Unit test, interaction test, visual regression test
- [ ] Test trên nhiều trình duyệt và với screen reader

### Ví dụ thực tế: Tiêu chí Accessibility trong Personal Workspace

Personal Workspace (`design-system.md` mục 9): Quy định target tương tác tối thiểu 44×44px cho mobile, mọi nút bấm icon phải có `aria-label` hoặc `<span className='sr-only'>`. Dialog xác nhận xóa và quản lý module có cơ chế focus trap tự động của Base UI, đóng bằng Escape và trả focus nguyên vẹn.

### Điểm cốt lõi
- Snapshot markup (`toMatchSnapshot`) có thể dễ vỡ khi cấu trúc HTML thay đổi và không chứng minh được hành vi bàn phím. Kết hợp chúng với kiểm thử hành vi tương tác thật (Interaction Testing) của người dùng.
- Mất focus sau khi đóng Dialog là một trong những lỗi a11y phổ biến và gây ức chế nhất cho người dùng khiếm thị.

### Cạm bẫy & Đánh đổi
- Lạm dụng `tabindex='1'` hoặc số dương phá vỡ thứ tự tab tự nhiên của trình duyệt; ưu tiên thứ tự tự nhiên; dùng `tabindex='0'` để tham gia thứ tự Tab hoặc `tabindex='-1'` cho phần tử cần nhận focus bằng chương trình mà không nằm trong thứ tự Tab.

## Bộ Kiểm thử Playwright & Checklist WCAG

> **Thời lượng:** 4 giờ

Hoàn thành bộ test tự động kiểm tra tương tác bàn phím, kiểm tra tỷ lệ tương phản màu và xuất bản tài liệu Checklist Accessibility chuẩn WCAG 2.2 AA.

### Điểm cốt lõi
- Kiểm thử tự động chỉ phát hiện được một phần lỗi a11y; các ước lượng như 30–40% phụ thuộc công cụ, tiêu chí và sản phẩm, không phải tỷ lệ bảo đảm. Phần còn lại cần kiểm tra thủ công bằng bàn phím và screen reader, cùng đánh giá ngữ cảnh sử dụng.

## Từ vựng kỹ thuật

| Thuật ngữ | Tiếng Việt | Định nghĩa |
|---|---|---|
| **WCAG 2.2 & WAI-ARIA Authoring Practices** | Tiêu chuẩn khả năng tiếp cận và Quy chuẩn ARIA | Bộ quy tắc giúp người khuyết tật dùng screen reader hoặc bàn phím có thể sử dụng web thuận tiện. Bao gồm: nhãn accessible name rõ ràng, vai trò role đúng nghĩa, thuộc tính aria-expanded/aria-controls, phím Tab/Arrow di chuyển và phím Escape đóng modal. |

## Thực hành

### Sản phẩm bàn giao: Component library có bộ test và checklist accessibility
Mã nguồn kiểm thử tự động, cấu hình Playwright a11y audit và checklist nghiệm thu trước khi release.

## Kiểm tra tự đánh giá

1. Tự tắt màn hình hoặc che mắt, bật VoiceOver (macOS) hoặc NVDA (Windows) và thử hoàn thành một luồng đăng nhập trong ứng dụng bằng bàn phím.
2. Tại sao visual regression test bằng ảnh chụp màn hình thường bị chập chờn (flaky) và cách khử nhiễu bằng font loading và tắt animation?

## Tài liệu tham khảo
- Nguồn: design-system-senior-frontend-roadmap.md (## Phần 4: Accessibility và Testing (tuần 8–10))
- Nguồn: design-system-senior-frontend-roadmap.md (## Phần 4: Accessibility và Testing (tuần 8–10) - Việc cần xong)

## Liên quan

- [Bài 05: CSS Deep Internals](/engineering-studio/lessons/05): portal, stacking context và scroll locking.
- [Bài 10: Frontend Architecture & Design Patterns](/engineering-studio/lessons/10): ranh giới trách nhiệm và kiểm thử hành vi component.
