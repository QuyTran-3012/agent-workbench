# Phần 1: UI Foundations

Nền tảng giao diện thị giác: lý thuyết màu, OKLCH, typography scale, spacing grid 4px/8px, fluid sizing và responsive.

> **Thời gian:** Tuần 1–2

## Mục tiêu

- Hiểu sâu không gian màu OKLCH đồng nhất tri giác và cách tính tỷ lệ tương phản WCAG 2.2 AA (4.5:1 text thường, 3:1 text lớn).
- Xây dựng thang kích thước chữ (Typography scale) (tỷ lệ 1.25 Major Third), line-height và thông số font metrics.
- Lưới Spacing 4px/8px: tạo nhịp điệu thị giác nhất quán trên toàn bộ ứng dụng.
- Kỹ thuật Responsive và Fluid Sizing bằng CSS `clamp()`.
- Tạo palette màu và thang typography hoàn chỉnh bằng biến CSS.
- Xây dựng một dashboard responsive trên 3 breakpoint (mobile 375px, tablet 768px, desktop 1440px) mà không phụ thuộc vào bất kỳ thư viện UI nào.
- Xử lý 3 lỗi thường gặp: Font metrics làm lệch nút bấm; Zoom 200% vỡ UI; Text dài đa ngôn ngữ gây tràn layout.
- Bàn giao bộ foundations (màu, chữ, khoảng cách) hoàn chỉnh.

## UI Foundations: Màu sắc, OKLCH, Typography & Lưới Spacing 4px/8px

> **Thời lượng:** 3–4 giờ

Foundations là nền móng của toàn bộ hệ thống thiết kế. HSL truyền thống không đồng nhất về mặt cảm nhận thị giác (màu vàng trông sáng hơn nhiều so với màu xanh ở cùng độ sáng 50%), khiến việc đảo màu Light/Dark dễ bị sai lệch tương phản. OKLCH có độ đồng nhất tri giác tốt hơn, giúp chọn màu theo độ sáng cảm nhận nhất quán hơn. Vẫn phải đo tỷ lệ tương phản của từng cặp màu chữ và nền sau khi chọn màu. Thang Typography tăng tiến theo tỷ lệ toán học giúp phân cấp thị giác rõ ràng, kết hợp lưới khoảng cách bội số 4px/8px giúp lập trình viên không phải đoán số pixel lẻ.

### Sơ đồ Phân tầng Kiến trúc Design Tokens & UI Foundations

*Từ Primitive Tokens (Global) đến Semantic Tokens, Component Primitives và Ứng dụng thực tế*

```mermaid
flowchart LR
  step1["Tier 1: Global / Primitive Tokens (Global Values)"]
  step2["Tier 2: Semantic / Alias Tokens (Semantic CSS Vars)"]
  step3["Tier 3: Component-level Tokens (Component Specs)"]
  step4["Tier 4: Headless Primitives (Radix / Base-UI)"]
  step5["Tier 5: Styled Components & Screens (App Screens)"]
  step1 --> step2 --> step3 --> step4 --> step5
```

**Chi tiết các bước:**
- **Bước 1: Tier 1: Global / Primitive Tokens** (Global Values): Các giá trị vật lý thô không phụ thuộc ngữ cảnh: Blue-500 (#3B82F6), Slate-900 (#0F172A), Spacing 4px, Font Geist Sans.
- **Bước 2: Tier 2: Semantic / Alias Tokens** (Semantic CSS Vars): Gán ý nghĩa sử dụng và hỗ trợ Dark/Light mode linh hoạt: --background, --foreground, --primary, --destructive, --border.
- **Bước 3: Tier 3: Component-level Tokens** (Component Specs): Quy chuẩn riêng từng component: --btn-height (40px), --dialog-radius (16px), --card-padding (24px).
- **Bước 4: Tier 4: Headless Primitives** (Radix / Base-UI): Xử lý phím tắt, focus trap, WAI-ARIA role không chứa style CSS (Radix UI / Base-UI / React Aria).
- **Bước 5: Tier 5: Styled Components & Screens** (App Screens): Tổ hợp shadcn + Tailwind v4 tạo nên Button, Dialog, Tabs được tái sử dụng trong Personal Workspace.

### Danh mục trọng tâm
- [ ] Lý thuyết màu, HSL, OKLCH, độ tương phản màu
- [ ] Thang typography, line-height, font metrics
- [ ] Thang spacing, lưới 4px/8px, layout
- [ ] Responsive design, breakpoint, fluid sizing
- [ ] Phân cấp thị giác, tính nhất quán, UX heuristics

### Ví dụ thực tế: Áp dụng Foundations trong Personal Workspace

Trong Personal Workspace (`design-system.md` mục 4–5): Hệ thống sử dụng font 'Geist Sans', màu sắc và khoảng cách tuân thủ semantic CSS variables trong `globals.css`. Toàn bộ nút bấm, hộp thoại và tabs đều có touch target >= 44px và hỗ trợ đầy đủ Dark/Light mode.

```css
/* src/app/globals.css (Trích xuất từ Personal Workspace) */
@theme inline {
  --color-background: var(--background);
  --color-foreground: var(--foreground);
  --color-primary: var(--primary);
  --color-primary-foreground: var(--primary-foreground);
  --font-sans: var(--font-geist-sans);
  --font-mono: var(--font-geist-mono);
}
```

### Điểm cốt lõi
- Độ tương phản màu sắc là yêu cầu bắt buộc (WCAG 2.2 AA), không phải tùy chọn thẩm mỹ.
- Headings cần line-height ngắn (1.1 - 1.25); Body text cần line-height thoáng (1.5 - 1.6) để tránh mỏi mắt.

### Cạm bẫy & Đánh đổi
- Dùng màu sắc làm chỉ dấu duy nhất để thể hiện trạng thái (người mù màu sẽ không thể nhận biết nếu thiếu nhãn text hoặc icon).

## Xây dựng Dashboard Responsive thuần CSS

> **Thời lượng:** 3 giờ

Thực hành rèn luyện cảm giác về không gian và tỷ lệ. Tự tay viết CSS Grid và Flexbox trên lưới 8px để hiểu sâu cách trình duyệt phân bổ layout.

### Điểm cốt lõi
- Nắm vững CSS nền tảng giúp bạn tùy biến và debug bất kỳ framework UI nào.

## Xử lý Lệch Layout & Bộ Foundations Hoàn Chỉnh

> **Thời lượng:** 2 giờ

Áp dụng `overflow-wrap: anywhere`, `min-w-0` cho flex child và kiểm tra độ lệch font metrics giữa các hệ điều hành (Windows, macOS, Android).

### Điểm cốt lõi
- Luôn kiểm tra đa ngôn ngữ (tiếng Việt có dấu, tiếng Anh) và zoom 200% trước khi nghiệm thu giao diện.

## Từ vựng kỹ thuật

| Thuật ngữ | Tiếng Việt | Định nghĩa |
|---|---|---|
| **OKLCH vs HSL Color Space** | Không gian màu đồng nhất tri giác OKLCH và HSL | HSL không đồng nhất về độ sáng cảm nhận (vàng trông sáng chói hơn xanh ở cùng Lightness 50%). OKLCH (Lightness, Chroma, Hue) gần đồng nhất về tri giác, thuận tiện khi xây dựng palette Light/Dark. Tỷ lệ tương phản cần được tính từ độ chói tương đối của màu chữ và nền; Lightness trong OKLCH không thay thế phép kiểm tra WCAG. |
| **WCAG 2.2 Color Contrast Ratios** | Tỷ lệ tương phản màu sắc theo chuẩn tiếp cận quốc tế | Tỷ lệ chênh lệch độ sáng tương đối giữa màu chữ và màu nền. Chuẩn WCAG 2.2 AA quy định tối thiểu 4.5:1 cho văn bản thông thường và 3:1 cho văn bản kích thước lớn (>=18pt hoặc >=14pt bold) và tỷ lệ 3:1 cho các chi tiết giao diện cần thiết để nhận biết điều khiển hoặc trạng thái (chẳng hạn input border, focus ring) so với màu liền kề. Cần xét riêng yêu cầu tương phản văn bản và tương phản phi văn bản. |
| **Modular Typography Scale & Line-height** | Thang tỷ lệ chữ hình học và Chiều cao dòng chuẩn UX | Tập hợp kích thước chữ tăng tiến theo một tỉ số nhân toán học cố định (như Major Second 1.125 hoặc Minor Third 1.2). Đi kèm quy tắc line-height: Tiêu đề dùng line-height ngắn (1.1 - 1.25) để không rời rạc, văn bản dài dùng line-height thoáng (1.5 - 1.6) để mắt không nhảy nhầm dòng. |
| **4px / 8px Spacing Grid** | Lưới khoảng cách chuẩn 4px và 8px | Toàn bộ padding, margin, gap đều là bội số của 4 hoặc 8 (4, 8, 12, 16, 24, 32, 48px). Tạo nhịp điệu thị giác nhất quán trên toàn bộ ứng dụng và hạn chế các giá trị pixel chọn tùy hứng; vẫn có thể dùng ngoại lệ có lý do như border 1px. |

## Code mẫu

### Cấu hình Design Tokens OKLCH trong Tailwind v4 & CSS Variables

*Hệ màu OKLCH tương phản đồng đều (perceptually uniform) cho Dark / Light mode*

```css
@layer base {
  :root {
    --background: oklch(1 0 0);                /* Trắng tinh khôi */
    --foreground: oklch(0.141 0.005 285.823);  /* Đen slate */
    --primary: oklch(0.488 0.243 264.376);      /* Tím indigo chủ đạo */
    --primary-foreground: oklch(0.985 0 0);
    --border: oklch(0.92 0.004 286.32);
    --radius: 0.75rem;
  }

  .dark {
    --background: oklch(0.141 0.005 285.823);  /* Nền tối sâu */
    --foreground: oklch(0.985 0 0);            /* Chữ sáng rõ */
    --primary: oklch(0.65 0.22 264.376);       /* Tím sáng nhẹ nhàng */
    --border: oklch(0.274 0.006 286.033);
  }
}
```

OKLCH cho phép giữ Lightness khi đổi Hue, thuận tiện khi tạo các màu có độ sáng cảm nhận gần nhau. Thao tác đó không tự bảo đảm đạt WCAG: cần đo lại độ tương phản của từng cặp màu ở cả Light và Dark mode.

### Tổ hợp Headless Primitive với CVA (Class Variance Authority)

*Pattern component linh hoạt, đa biến thể (variant/size) chuẩn Design System*

```tsx
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "inline-flex items-center justify-center rounded-xl font-medium transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-primary min-h-11 px-4 text-sm disabled:opacity-50",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground shadow-xs hover:bg-primary/90",
        outline: "border border-input bg-background hover:bg-muted hover:text-foreground",
        ghost: "hover:bg-muted hover:text-foreground",
      },
      size: {
        sm: "h-9 px-3 text-xs",
        default: "h-11 px-4 text-sm",
        lg: "h-12 px-6 text-base",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

export function Button({ className, variant, size, ...props }: React.ComponentProps<"button"> & VariantProps<typeof buttonVariants>) {
  return <button className={cn(buttonVariants({ variant, size }), className)} {...props} />
}
```

CVA quản lý biến thể button (default, outline, ghost) mà không lặp lại code CSS thừa thãi.

## Thực hành

### Bài tập thực hành
- [ ] Tạo color palette và thang typography
- [ ] Xây một dashboard responsive không dùng UI library
- [ ] Thiết kế palette Light/Dark

### Sản phẩm bàn giao: Bộ foundations (màu, chữ, spacing) và một dashboard responsive dùng chúng
Thư viện biến CSS tokens cơ sở kèm trang demo dashboard. Kiểm tra ở ba breakpoint đã nêu, khi zoom 200% và với văn bản dài để xác nhận layout thích ứng.

## Kiểm tra tự đánh giá

1. Tại sao khi zoom màn hình lên 200%, layout dùng `px` cố định dễ bị vỡ hơn layout dùng đơn vị tương đối `rem` và `clamp()`?
2. Kiểm tra dashboard với văn bản tiếng Đức hoặc tiếng Việt dài xem có bị tràn ngang không.
3. Tại sao flex child thích hợp cần có `min-w-0` để có thể co lại và tránh gây tràn màn hình?

## Tài liệu tham khảo
- Nguồn: design-system-senior-frontend-roadmap.md (## Phần 1: UI Foundations (tuần 1–2))
- Nguồn: design-system-senior-frontend-roadmap.md (## Phần 1: UI Foundations (tuần 1–2) - Thực hành)
- Nguồn: design-system-senior-frontend-roadmap.md (## Phần 1: UI Foundations (tuần 1–2) - Việc cần xong)

## Liên quan

- [Bài 05: CSS Deep Internals](/engineering-studio/lessons/05): nền tảng cascade, responsive, flex item và font metrics.
