# Phần 2: Design Tokens và Themes

Kiến trúc token 3 tầng, CSS Custom Properties, cascade, Light/Dark SSR hydration và đa thương hiệu (Multi-brand).

> **Thời gian:** Tuần 3–4

## Mục tiêu

- Kiến trúc phân tầng Token: Primitive (blue.500) -> Semantic (color.action.primary) -> Component (button.bg).
- Cơ chế phân giải Token Alias và quản lý biến CSS Custom Properties với `@layer`.
- Nguyên nhân và cách xử lý cho lỗi Theme Hydration Mismatch và hiện tượng nháy sai theme (flash of incorrect theme; tránh nhầm với FOIT thường dùng cho flash of invisible text) trong Next.js/SSR.
- Thiết kế hệ thống theme hỗ trợ đa thương hiệu (Multi-brand) trên cùng một bộ component.
- Xây dựng file token JSON và bộ xuất CSS Custom Properties tự động.
- Tạo 1 theme Sáng, 1 theme Tối và 2 brand theme riêng biệt.

## Kiến trúc Token 3 Tầng & Đa Thương Hiệu (Multi-brand Theming)

> **Thời lượng:** 4 giờ

Design Token là giá trị có tên được chia sẻ giữa thiết kế trên Figma và phần triển khai trong code. Quy tắc sử dụng: 'Không bao giờ hardcode màu vật lý trong component'. Khi một thương hiệu đổi nhận diện từ xanh lam sang tím, ta có thể thay đổi ánh xạ của Semantic Token thay vì sửa màu trong từng component. Cần kiểm tra lại tương phản và các trạng thái tương tác của theme mới.

### Danh mục trọng tâm
- [ ] Primitive, semantic và component tokens
- [ ] Token alias và cách phân giải token
- [ ] CSS Custom Properties, cascade, @layer
- [ ] Dark mode, chuyển theme, nháy sai theme khi SSR
- [ ] Multi-brand theming, quy ước đặt tên token

### Ví dụ thực tế: Semantic Tokens trong Personal Workspace

Personal Workspace sử dụng Tailwind v4 kết hợp shadcn base-nova: Biến theme ngữ nghĩa `--background`, `--surface`, `--foreground`, `--primary`, `--border` được định nghĩa trong `globals.css`. Thư viện `next-themes` điều khiển class `dark` trên thẻ `<html>` với script inline ngăn chặn chớp nháy theme lúc tải trang.

### Điểm cốt lõi
- Không phải thành phần nào cũng cần Component Token riêng. Dùng Semantic Token khi ý nghĩa sử dụng đã đủ rõ; thêm Component Token khi thành phần cần một hợp đồng tùy biến riêng.

### Cạm bẫy & Đánh đổi
- Đặt tên semantic token theo vị trí hiển thị (`button-top-left-color`) hoặc theo màu sắc vật lý (`dark-blue-card`).

## Hệ thống Token Đa Theme & Quy ước Đặt tên

> **Thời lượng:** 3 giờ

Bàn giao hệ thống token chuẩn hoá có tài liệu quy ước đặt tên (Naming Convention RFC), chứng minh chuyển đổi thương hiệu tức thì mà vẫn bảo toàn tỷ lệ tương phản WCAG.

### Điểm cốt lõi
- Quy ước đặt tên token nhất quán giúp Design System mở rộng qua nhiều năm mà vẫn truy được ý nghĩa và nơi sử dụng của từng token.

## Từ vựng kỹ thuật

| Thuật ngữ | Tiếng Việt | Định nghĩa |
|---|---|---|
| **Primitive vs Semantic vs Component Tokens** | Kiến trúc 3 tầng Design Token | 1. Primitive Tokens: Màu vật lý cơ sở (blue.500, gray.100). 2. Semantic Tokens: Ý nghĩa ngữ nghĩa trong giao diện (color.action.primary, surface.muted). 3. Component Tokens: Áp dụng riêng cho thành phần cụ thể (button.primary.bg). Quy tắc: Không hardcode màu vật lý trực tiếp trong component! |
| **SSR Theme Hydration Mismatch & Flash** | Lỗi xung đột theme khi đồng bộ giữa Server và Client | Có thể xảy ra khi server render theme Light nhưng client đọc theme Dark từ localStorage và tạo initial render khác HTML từ server. Nháy sai theme và hydration mismatch là hai hiện tượng liên quan nhưng không đồng nhất. Dùng inline script hoặc next-themes để thiết lập class theme trước khi trình duyệt vẽ trang; các UI phụ thuộc theme vẫn cần initial render nhất quán hoặc chờ client mount. |

## Thực hành

### Sản phẩm bàn giao: Một token system có theme, kèm tài liệu quy ước đặt tên
File JSON tokens, CSS output và tài liệu quy tắc đặt tên token đa tầng.

## Kiểm tra tự đánh giá

1. Thiết kế cấu trúc JSON cho một Token System theo chuẩn W3C Design Tokens Community Group (DTCG).
2. Khi chuyển đổi sang Brand mới có màu chủ đạo là Vàng chanh (#EAB308), làm sao để chữ trên nút primary vẫn đủ tương phản 4.5:1?

## Tài liệu tham khảo
- Nguồn: design-system-senior-frontend-roadmap.md (## Phần 2: Design Tokens và Themes (tuần 3–4))
- Nguồn: design-system-senior-frontend-roadmap.md (## Phần 2: Design Tokens và Themes (tuần 3–4) - Việc cần xong)

## Liên quan

- [Bài 05: CSS Deep Internals](/engineering-studio/lessons/05): cascade, CSS variables và dark mode contrast.
- [Bài 12: Advanced Frontend Systems](/engineering-studio/lessons/12): initial render nhất quán khi hydration.
