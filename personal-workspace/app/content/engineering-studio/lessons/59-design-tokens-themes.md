# Phần 2: Design Tokens và Themes

Kiến trúc token 3 tầng, CSS Custom Properties, cascade, Light/Dark SSR hydration và đa thương hiệu (Multi-brand).

> **Thời gian:** Tuần 3–4

## Mục tiêu

- Kiến trúc phân tầng Token: Primitive (blue.500) -> Semantic (color.action.primary) -> Component (button.bg).
- Cơ chế phân giải Token Alias và quản lý biến CSS Custom Properties với `@layer`.
- Nguyên nhân và giải pháp triệt để cho lỗi Theme Hydration Mismatch và Flash of Incorrect Theme (FOIT) trong Next.js/SSR.
- Thiết kế hệ thống theme hỗ trợ đa thương hiệu (Multi-brand) trên cùng một bộ component.
- Xây dựng file token JSON và bộ xuất CSS Custom Properties tự động.
- Tạo 1 theme Sáng, 1 theme Tối và 2 brand theme riêng biệt.

## Kiến trúc Token 3 Tầng & Đa Thương Hiệu (Multi-brand Theming)

> **Thời lượng:** 4 giờ

Design Token là ngôn ngữ chung kết nối giữa Designer trong Figma và Kỹ sư trong Code. Quy tắc vàng: 'Không bao giờ hardcode màu vật lý trong component'. Khi một thương hiệu đổi nhận diện từ xanh lam sang tím lục, ta chỉ cần thay đổi ánh xạ của Semantic Token mà không cần sửa một dòng code nào trong hàng trăm component.

### Danh mục trọng tâm
- [ ] Primitive, semantic và component tokens
- [ ] Token alias và cách phân giải token
- [ ] CSS Custom Properties, cascade, @layer
- [ ] Dark mode, chuyển theme, nháy sai theme khi SSR
- [ ] Multi-brand theming, quy ước đặt tên token

### Ví dụ thực tế: Semantic Tokens trong Personal Workspace

Personal Workspace sử dụng Tailwind v4 kết hợp shadcn base-nova: Biến theme ngữ nghĩa `--background`, `--surface`, `--foreground`, `--primary`, `--border` được định nghĩa trong `globals.css`. Thư viện `next-themes` điều khiển class `dark` trên thẻ `<html>` với script inline ngăn chặn chớp nháy theme lúc tải trang.

### Điểm cốt lõi
- Không phải thành phần nào cũng cần Component Token riêng; 80% trường hợp chỉ cần dùng Semantic Token là đủ chuẩn xác.

### Cạm bẫy & Đánh đổi
- Đặt tên semantic token theo vị trí hiển thị (`button-top-left-color`) hoặc theo màu sắc vật lý (`dark-blue-card`).

## Hệ thống Token Đa Theme & Quy ước Đặt tên

> **Thời lượng:** 3 giờ

Bàn giao hệ thống token chuẩn hoá có tài liệu quy ước đặt tên (Naming Convention RFC), chứng minh chuyển đổi thương hiệu tức thì mà vẫn bảo toàn tỷ lệ tương phản WCAG.

### Điểm cốt lõi
- Sự kỷ luật trong đặt tên token quyết định khả năng mở rộng của Design System trong 5 năm tiếp theo.

## Từ vựng kỹ thuật

| Thuật ngữ | Tiếng Việt | Định nghĩa |
|---|---|---|
| **Primitive vs Semantic vs Component Tokens** | Kiến trúc 3 tầng Design Token | 1. Primitive Tokens: Màu vật lý cơ sở (blue.500, gray.100). 2. Semantic Tokens: Ý nghĩa ngữ nghĩa trong giao diện (color.action.primary, surface.muted). 3. Component Tokens: Áp dụng riêng cho thành phần cụ thể (button.primary.bg). Quy tắc: Không hardcode màu vật lý trực tiếp trong component! |
| **SSR Theme Hydration Mismatch & Flash** | Lỗi xung đột theme khi đồng bộ giữa Server và Client | Xảy ra khi Server render theme mặc định (Light) nhưng Client có localStorage lưu theme Tối (Dark), gây hiện tượng chớp nháy giao diện và lỗi Hydration Error của React. Khắc phục bằng inline script đồng bộ theme class trước khi tải HTML hoặc dùng next-themes. |

## Thực hành

### Sản phẩm bàn giao: Một token system có theme, kèm tài liệu quy ước đặt tên
File JSON tokens, CSS output và tài liệu quy tắc đặt tên token đa tầng.

## Kiểm tra tự đánh giá

1. Thiết kế cấu trúc JSON cho một Token System theo chuẩn W3C Design Tokens Community Group (DTCG).
2. Khi chuyển đổi sang Brand mới có màu chủ đạo là Vàng chanh (#EAB308), làm sao để chữ trên nút primary vẫn đủ tương phản 4.5:1?

## Tài liệu tham khảo
- Nguồn: design-system-senior-frontend-roadmap.md (## Phần 2: Design Tokens và Themes (tuần 3–4))
- Nguồn: design-system-senior-frontend-roadmap.md (## Phần 2: Design Tokens và Themes (tuần 3–4) - Việc cần xong)
