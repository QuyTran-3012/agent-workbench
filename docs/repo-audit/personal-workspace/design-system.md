# Hệ thống thiết kế (design system) trong code

[← Tổng quan repo](../README.md) · Nhãn bằng chứng: [chú giải](../README.md#nhãn-bằng-chứng)

Nguồn chuẩn UI/UX là `personal-workspace/design-system.md` (bản đề xuất). File này so code với nguồn đó, không thay thế nó.

## Hiện trạng ngắn

- Tailwind v4 + shadcn (style `base-nova`, màu nền `neutral`, biến CSS, icon lucide; `app/components.json`). 13 component nền trong `src/components/ui/` **[Code]**.
- Token khai trong `src/app/globals.css` (`:root` dòng 53, `.dark` dòng 88, `@theme inline`). Giá trị sáng khớp bảng mục 4 của `design-system.md`, ví dụ `--background: #F8FAFC`, `--primary: #0F766E` **[Code]** **[Tài liệu]**.
- Nguồn chuẩn có token `success`, `warning`, `surface`, `input-border`; `globals.css` **không có** các token này **[Code]**. Code dùng thẳng màu palette thay vào: 587 class (`text-amber-*` 117, `text-emerald-*` 73, `text-slate-*` 62, `text-green-*` 56, `bg-amber-*` 41, `text-blue-*` 40…) và 29 giá trị hex tùy ý **[Code]**.
- Font Be Vietnam Pro qua `next/font/google`, gán vào `--font-sans` (`app/layout.tsx`) **[Code]**. Theme sáng/tối bằng next-themes, ngôn ngữ vi/en (`lib/i18n.ts`).

## Thuật ngữ

| Từ | Nghĩa |
|---|---|
| Token | Tên biến cho một quyết định thiết kế (màu, bo góc), ví dụ `--primary`. Đổi một chỗ là đổi cả app. |
| Semantic token | Token theo ý nghĩa (`destructive`) thay vì theo màu (`red-600`). |
| shadcn | Bộ component được chép vào repo (không phải thư viện cài), sửa trực tiếp được. |
| Breakpoint | Mốc độ rộng màn hình (`sm`, `md`, `lg`, `xl`) mà layout đổi. |
| `aria-live` | Thuộc tính báo trình đọc màn hình đọc nội dung vừa đổi. |
| Reduced motion | Cài đặt hệ điều hành xin giảm hiệu ứng chuyển động. |

## Token

| Nhóm | Có trong `globals.css` | Ghi chú |
|---|---|---|
| Màu nền, chữ, card, popover | có | khớp nguồn chuẩn |
| primary, secondary, muted, accent, destructive | có | |
| border, input, ring | có | nguồn chuẩn tách `border` và `input-border`; code dùng `--input` |
| sidebar-* | có | cho `components/ui/sidebar.tsx` |
| radius sm–xl | có | |
| font-sans, font-heading | có | |
| success, warning, surface | **không** | thay bằng emerald/green/amber cứng |
| chart-* | **không** | chưa có biểu đồ dùng token |

Lớp tùy biến: `system-grid-bg`, `system-card-glow`, `system-card-hover`, kiểu thanh cuộn, và khối `prefers-reduced-motion` (dòng 229) **[Code]**. `@xyflow/react` CSS bị import hai lần (dòng 2–3) **[Code]**.

## Component

`components/ui/`: button, card, dialog, dropdown-menu, field, input, label, separator, sheet, sidebar, skeleton, switch, tooltip **[Code]**.

- Chưa có `select`, `table`, `tabs`, `badge`, `alert` dạng shadcn. Badge trạng thái tự viết trong `components/prompts/shared/` (`SourceBadge`, `TypeBadge`, `StatusBadge`) **[Code]**.
- Native `<select>` cần `dark:[color-scheme:dark]` để popup không trắng trong dark mode trên Chromium/Windows **[Tài liệu]** (`personal-workspace/memory.md` 2026-11-13).

Ví dụ màu cứng thay cho token (dạng thường gặp trong `components/studio/`, `components/prompts/crawl/`):

```tsx
<span className="text-emerald-600 dark:text-emerald-400">…</span>
```

Với token `success` (đề xuất), cùng ý sẽ là `text-success`, và dark mode tự đổi.

## Responsive

Số lần dùng tiền tố: `sm:` 233, `md:` 155, `lg:` 76, `xl:` 10 **[Code]**. App đã tính tới màn hẹp. Hiển thị thật ở từng độ rộng thì **[Chưa xác minh]** (không mở trình duyệt).

## Trợ năng (accessibility)

| Dấu hiệu | Số lượng | Ý nghĩa |
|---|---|---|
| Thuộc tính `aria-*` | 266 | Có gắn nhãn cho điều khiển |
| `sr-only` | 15 | Chữ chỉ cho trình đọc màn hình |
| `alt=` | 11 | Ít so với số chỗ hiện ảnh; cần soát ảnh trang trí và ảnh nội dung |
| File có `role="alert"` hoặc `aria-live` | 18 | Thông báo lỗi/trạng thái được đọc |
| `prefers-reduced-motion` | 1 khối CSS | Có tôn trọng giảm chuyển động |

**[Code]** bằng grep. Đếm không nói được chất lượng: tương phản, thứ tự focus, bẫy focus trong dialog phải kiểm bằng trình duyệt và trình đọc màn hình **[Chưa xác minh]**.

## Trạng thái loading, empty, error

| Trạng thái | Có ở | Thiếu ở |
|---|---|---|
| Loading | `(app)/loading.tsx`, `tasks/loading.tsx`, `tasks/[ticketKey]/loading.tsx`; Skeleton dùng ở roadmap, tasks | Studio, Resources dùng loading chung |
| Empty | 13 file trong `components/` có chữ "Chưa có…" hoặc tương tự | Chưa có component EmptyState chung |
| Error | `tasks/error.tsx` | Không có `error.tsx` toàn cục, Studio và Resources không có |
| Not found | `tasks/[ticketKey]/not-found.tsx` | Video Studio, prompt không có trang riêng |

**[Code]**. Nguồn chuẩn mục 8 yêu cầu lỗi "có cách thử lại" và loading "phù hợp bố cục" **[Tài liệu]**; phần ngoài Tasks chưa đạt đủ.

## Giới hạn của lần kiểm này

- Chỉ đọc code và grep. Không chạy app, không chụp màn hình, không đo tương phản, không dùng trình đọc màn hình.
- Số đếm grep có thể lẫn class trong file test hoặc chuỗi không phải class.
- Không chạy `web-design-guidelines` (rule: chỉ khi người dùng yêu cầu).

## Khoảng trống và đề xuất

| Vấn đề | Đề xuất | Khi nào |
|---|---|---|
| Thiếu token `success`, `warning` | Thêm vào `:root`, `.dark`, `@theme inline` theo bảng của nguồn chuẩn | Lần tới sửa badge trạng thái |
| 587 class màu cứng | Thay dần theo màn đang sửa, không làm một đợt lớn | Mỗi khi chạm file |
| Không có error boundary ngoài Tasks | `(app)/error.tsx` có nút thử lại | Sớm, rẻ |
| `alt` ít | Soát ảnh trong Studio/kho prompt; ảnh trang trí dùng `alt=""` | Khi sửa gallery |
| xyflow CSS import hai lần | Bỏ một dòng | Lần sửa `globals.css` tới ([optimization.md](../optimization.md#nhóm-2-personal-workspace)) |

## Bài học và câu hỏi tự kiểm tra

Bài học: token có trong tài liệu chưa chắc có trong code. Khi thiếu token, người viết UI sẽ lấy màu palette gần nhất, và sau vài tháng app có hàng trăm chỗ phải sửa tay.

1. Vì sao `text-success` tốt hơn `text-emerald-600 dark:text-emerald-400` khi đổi theme?
2. Trang video Studio ném lỗi khi render. Người dùng thấy gì hôm nay?
3. Đếm `aria-*` cao có chứng minh app dễ dùng với trình đọc màn hình không? Cần kiểm gì thêm?
4. Native `<select>` trong dark mode gặp vấn đề gì, và vì sao `color-scheme` sửa được?
