import type { RoadmapTrack } from "../types"

export const DESIGN_SYSTEM_TRACK: RoadmapTrack = {
  id: "design-system",
  title: "Design System: từ cơ bản đến Senior Frontend",
  subtitle: "Thiết kế, xây dựng, kiểm thử, tối ưu, phân phối và vận hành Design System quy mô doanh nghiệp",
  description:
    "Lộ trình 16 tuần làm chủ hệ thống thiết kế frontend chuyên nghiệp: UI foundations, Design Tokens, Component Engineering, Accessibility WCAG 2.2, Monorepo Turborepo, kiểm thử Playwright/Storybook và quản trị Governance.",
  duration: "16 tuần (6 phần + Capstone + 3 phụ lục)",
  level: "Senior Frontend Engineer / Design System Lead",
  sourceFile: "design-system-senior-frontend-roadmap.md",
  sections: [
    {
      id: "ds-section-1",
      trackId: "design-system",
      number: 1,
      title: "Phần 1: UI Foundations",
      week: "Tuần 1–2",
      description: "Nền tảng giao diện thị giác: lý thuyết màu, OKLCH, typography scale, spacing grid 4px/8px, fluid sizing và responsive.",
      lessons: [
        {
          id: "ds-p1-theory",
          trackId: "design-system",
          sectionId: "ds-section-1",
          sectionTitle: "Phần 1: UI Foundations",
          week: "Tuần 1–2",
          title: "UI Foundations: Màu sắc, OKLCH, Typography & Lưới Spacing 4px/8px",
          type: "theory",
          estimatedDuration: "3–4 giờ",
          sourceReference: {
            file: "design-system-senior-frontend-roadmap.md",
            heading: "## Phần 1: UI Foundations (tuần 1–2)",
          },
          objectives: [
            "Hiểu sâu không gian màu OKLCH đồng nhất tri giác và cách tính tỷ lệ tương phản WCAG 2.2 AA (4.5:1 text thường, 3:1 text lớn).",
            "Xây dựng thang Typography scale chuẩn mực (tỷ lệ 1.25 Major Third), line-height và thông số font metrics.",
            "Lưới Spacing 4px/8px: tạo nhịp điệu thị giác nhất quán trên toàn bộ ứng dụng.",
            "Kỹ thuật Responsive và Fluid Sizing bằng CSS `clamp()`.",
          ],
          theoryOverview:
            "Foundations là nền móng của toàn bộ hệ thống thiết kế. HSL truyền thống không đồng nhất về mặt cảm nhận thị giác (màu vàng trông sáng hơn nhiều so với màu xanh ở cùng độ sáng 50%), khiến việc đảo màu Light/Dark dễ bị sai lệch tương phản. OKLCH giải quyết triệt để điều này. Thang Typography tăng tiến theo tỷ lệ toán học giúp phân cấp thị giác rõ ràng, kết hợp lưới khoảng cách bội số 4px/8px giúp lập trình viên không phải đoán số pixel lẻ.",
          diagram: {
            title: "Sơ đồ Phân tầng Kiến trúc Design Tokens & UI Foundations",
            subtitle: "Từ Primitive Tokens (Global) đến Semantic Tokens, Component Primitives và Ứng dụng thực tế",
            type: "layers",
            steps: [
              {
                step: 1,
                label: "Tier 1: Global / Primitive Tokens",
                detail: "Các giá trị vật lý thô không phụ thuộc ngữ cảnh: Blue-500 (#3B82F6), Slate-900 (#0F172A), Spacing 4px, Font Geist Sans.",
                badge: "Global Values",
              },
              {
                step: 2,
                label: "Tier 2: Semantic / Alias Tokens",
                detail: "Gán ý nghĩa sử dụng và hỗ trợ Dark/Light mode linh hoạt: --background, --foreground, --primary, --destructive, --border.",
                badge: "Semantic CSS Vars",
              },
              {
                step: 3,
                label: "Tier 3: Component-level Tokens",
                detail: "Quy chuẩn riêng từng component: --btn-height (40px), --dialog-radius (16px), --card-padding (24px).",
                badge: "Component Specs",
              },
              {
                step: 4,
                label: "Tier 4: Headless Primitives",
                detail: "Xử lý phím tắt, focus trap, WAI-ARIA role không chứa style CSS (Radix UI / Base-UI / React Aria).",
                badge: "Radix / Base-UI",
              },
              {
                step: 5,
                label: "Tier 5: Styled Components & Screens",
                detail: "Tổ hợp shadcn + Tailwind v4 tạo nên Button, Dialog, Tabs được tái sử dụng trong Personal Workspace.",
                badge: "App Screens",
              },
            ],
          },
          codeExamples: [
            {
              id: "code-tokens-oklch",
              title: "Cấu hình Design Tokens OKLCH trong Tailwind v4 & CSS Variables",
              language: "css",
              caption: "Hệ màu OKLCH tương phản đồng đều (perceptually uniform) cho Dark / Light mode",
              explanation: "Hệ màu OKLCH giữ nguyên độ sáng (Lightness) khi đổi màu sắc (Hue), giúp tỷ lệ tương phản WCAG luôn đạt chuẩn.",
              code: `@layer base {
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
}`,
            },
            {
              id: "code-headless-button",
              title: "Tổ hợp Headless Primitive với CVA (Class Variance Authority)",
              language: "tsx",
              caption: "Pattern component linh hoạt, đa biến thể (variant/size) chuẩn Design System",
              explanation: "CVA quản lý biến thể button (default, outline, ghost) mà không lặp lại code CSS thừa thãi.",
              code: `import { cva, type VariantProps } from "class-variance-authority"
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
}`,
            },
          ],
          theoryChecklist: [
            { id: "ds-p1-c1", label: "Lý thuyết màu, HSL, OKLCH, độ tương phản màu", type: "theory" },
            { id: "ds-p1-c2", label: "Thang typography, line-height, font metrics", type: "theory" },
            { id: "ds-p1-c3", label: "Thang spacing, lưới 4px/8px, layout", type: "theory" },
            { id: "ds-p1-c4", label: "Responsive design, breakpoint, fluid sizing", type: "theory" },
            { id: "ds-p1-c5", label: "Phân cấp thị giác, tính nhất quán, UX heuristics", type: "theory" },
          ],
          personalWorkspaceExample: {
            title: "Áp dụng Foundations trong Personal Workspace",
            content:
              "Trong Personal Workspace (`design-system.md` mục 4–5): Hệ thống sử dụng font 'Geist Sans', màu sắc và khoảng cách tuân thủ semantic CSS variables trong `globals.css`. Toàn bộ nút bấm, hộp thoại và tabs đều có touch target >= 44px và hỗ trợ đầy đủ Dark/Light mode.",
            codeSnippet: {
              filename: "src/app/globals.css (Trích xuất từ Personal Workspace)",
              language: "css",
              code: `@theme inline {
  --color-background: var(--background);
  --color-foreground: var(--foreground);
  --color-primary: var(--primary);
  --color-primary-foreground: var(--primary-foreground);
  --font-sans: var(--font-geist-sans);
  --font-mono: var(--font-geist-mono);
}`,
            },
          },
          keyTakeaways: [
            "Độ tương phản màu sắc là yêu cầu bắt buộc (WCAG 2.2 AA), không phải tùy chọn thẩm mỹ.",
            "Headings cần line-height ngắn (1.1 - 1.25); Body text cần line-height thoáng (1.5 - 1.6) để tránh mỏi mắt.",
          ],
          commonPitfallsOrTradeoffs: [
            "Dùng màu sắc làm chỉ dấu duy nhất để thể hiện trạng thái (người mù màu sẽ không thể nhận biết nếu thiếu nhãn text hoặc icon).",
          ],
          exercisesOrSelfCheck: [
            "Tại sao khi zoom màn hình lên 200%, layout dùng `px` cố định dễ bị vỡ hơn layout dùng đơn vị tương đối `rem` và `clamp()`?",
          ],
          relatedTerms: ["hsl-oklch", "color-contrast", "typography-scale", "spacing-grid"],
        },
        {
          id: "ds-p1-practice",
          trackId: "design-system",
          sectionId: "ds-section-1",
          sectionTitle: "Phần 1: UI Foundations",
          week: "Tuần 1–2",
          title: "Thực hành: Xây dựng Dashboard Responsive thuần CSS",
          type: "practice",
          estimatedDuration: "3 giờ",
          sourceReference: {
            file: "design-system-senior-frontend-roadmap.md",
            heading: "## Phần 1: UI Foundations (tuần 1–2) - Thực hành",
          },
          objectives: [
            "Tạo palette màu và thang typography hoàn chỉnh bằng biến CSS.",
            "Xây dựng một dashboard responsive trên 3 breakpoint (mobile 375px, tablet 768px, desktop 1440px) mà không phụ thuộc vào bất kỳ thư viện UI nào.",
          ],
          theoryOverview:
            "Thực hành rèn luyện cảm giác về không gian và tỷ lệ. Tự tay viết CSS Grid và Flexbox trên lưới 8px để hiểu sâu cách trình duyệt phân bổ layout.",
          practiceChecklist: [
            { id: "ds-p1-pr1", label: "Tạo color palette và thang typography", type: "practice" },
            { id: "ds-p1-pr2", label: "Xây một dashboard responsive không dùng UI library", type: "practice" },
            { id: "ds-p1-pr3", label: "Thiết kế palette Light/Dark", type: "practice" },
          ],
          keyTakeaways: ["Nắm vững CSS nền tảng giúp bạn tùy biến và debug bất kỳ framework UI nào."],
          commonPitfallsOrTradeoffs: [],
          exercisesOrSelfCheck: ["Kiểm tra dashboard với văn bản tiếng Đức hoặc tiếng Việt dài xem có bị tràn ngang không."],
        },
        {
          id: "ds-p1-problems-deliverable",
          trackId: "design-system",
          sectionId: "ds-section-1",
          sectionTitle: "Phần 1: UI Foundations",
          week: "Tuần 1–2",
          title: "Bài toán thực tế & Bàn giao: Xử lý Lệch Layout & Bộ Foundations Hoàn Chỉnh",
          type: "deliverable",
          estimatedDuration: "2 giờ",
          sourceReference: {
            file: "design-system-senior-frontend-roadmap.md",
            heading: "## Phần 1: UI Foundations (tuần 1–2) - Việc cần xong",
          },
          objectives: [
            "Giải quyết triệt để 3 lỗi kinh điển: Font metrics làm lệch nút bấm; Zoom 200% vỡ UI; Text dài đa ngôn ngữ gây tràn layout.",
            "Bàn giao bộ foundations (màu, chữ, khoảng cách) hoàn chỉnh.",
          ],
          theoryOverview:
            "Áp dụng `overflow-wrap: anywhere`, `min-w-0` cho flex child và kiểm tra độ lệch font metrics giữa các hệ điều hành (Windows, macOS, Android).",
          deliverable: {
            title: "Bộ foundations (màu, chữ, spacing) và một dashboard responsive dùng chúng",
            description: "Thư viện biến CSS tokens cơ sở kèm trang demo hiển thị dashboard mượt mà trên mọi thiết bị.",
          },
          keyTakeaways: ["Luôn kiểm tra đa ngôn ngữ (tiếng Việt có dấu, tiếng Anh) và zoom 200% trước khi nghiệm thu giao diện."],
          commonPitfallsOrTradeoffs: [],
          exercisesOrSelfCheck: ["Tại sao thẻ flex container cần có `min-w-0` để ngăn chặn phần tử con gây tràn màn hình?"],
        },
      ],
    },
    {
      id: "ds-section-2",
      trackId: "design-system",
      number: 2,
      title: "Phần 2: Design Tokens và Themes",
      week: "Tuần 3–4",
      description: "Kiến trúc token 3 tầng, CSS Custom Properties, cascade, Light/Dark SSR hydration và đa thương hiệu (Multi-brand).",
      lessons: [
        {
          id: "ds-p2-theory",
          trackId: "design-system",
          sectionId: "ds-section-2",
          sectionTitle: "Phần 2: Design Tokens và Themes",
          week: "Tuần 3–4",
          title: "Kiến trúc Token 3 Tầng & Đa Thương Hiệu (Multi-brand Theming)",
          type: "theory",
          estimatedDuration: "4 giờ",
          sourceReference: {
            file: "design-system-senior-frontend-roadmap.md",
            heading: "## Phần 2: Design Tokens và Themes (tuần 3–4)",
          },
          objectives: [
            "Kiến trúc phân tầng Token: Primitive (blue.500) -> Semantic (color.action.primary) -> Component (button.bg).",
            "Cơ chế phân giải Token Alias và quản lý biến CSS Custom Properties với `@layer`.",
            "Nguyên nhân và giải pháp triệt để cho lỗi Theme Hydration Mismatch và Flash of Incorrect Theme (FOIT) trong Next.js/SSR.",
            "Thiết kế hệ thống theme hỗ trợ đa thương hiệu (Multi-brand) trên cùng một bộ component.",
          ],
          theoryOverview:
            "Design Token là ngôn ngữ chung kết nối giữa Designer trong Figma và Kỹ sư trong Code. Quy tắc vàng: 'Không bao giờ hardcode màu vật lý trong component'. Khi một thương hiệu đổi nhận diện từ xanh lam sang tím lục, ta chỉ cần thay đổi ánh xạ của Semantic Token mà không cần sửa một dòng code nào trong hàng trăm component.",
          theoryChecklist: [
            { id: "ds-p2-c1", label: "Primitive, semantic và component tokens", type: "theory" },
            { id: "ds-p2-c2", label: "Token alias và cách phân giải token", type: "theory" },
            { id: "ds-p2-c3", label: "CSS Custom Properties, cascade, @layer", type: "theory" },
            { id: "ds-p2-c4", label: "Dark mode, chuyển theme, nháy sai theme khi SSR", type: "theory" },
            { id: "ds-p2-c5", label: "Multi-brand theming, quy ước đặt tên token", type: "theory" },
          ],
          personalWorkspaceExample: {
            title: "Semantic Tokens trong Personal Workspace",
            content:
              "Personal Workspace sử dụng Tailwind v4 kết hợp shadcn base-nova: Biến theme ngữ nghĩa `--background`, `--surface`, `--foreground`, `--primary`, `--border` được định nghĩa trong `globals.css`. Thư viện `next-themes` điều khiển class `dark` trên thẻ `<html>` với script inline ngăn chặn chớp nháy theme lúc tải trang.",
          },
          keyTakeaways: [
            "Không phải thành phần nào cũng cần Component Token riêng; 80% trường hợp chỉ cần dùng Semantic Token là đủ chuẩn xác.",
          ],
          commonPitfallsOrTradeoffs: [
            "Đặt tên semantic token theo vị trí hiển thị (`button-top-left-color`) hoặc theo màu sắc vật lý (`dark-blue-card`).",
          ],
          exercisesOrSelfCheck: [
            "Thiết kế cấu trúc JSON cho một Token System theo chuẩn W3C Design Tokens Community Group (DTCG).",
          ],
          relatedTerms: ["primitive-semantic-tokens", "theme-hydration-mismatch"],
        },
        {
          id: "ds-p2-practice-deliverable",
          trackId: "design-system",
          sectionId: "ds-section-2",
          sectionTitle: "Phần 2: Design Tokens và Themes",
          week: "Tuần 3–4",
          title: "Thực hành & Bàn giao: Hệ thống Token Đa Theme & Quy ước Đặt tên",
          type: "deliverable",
          estimatedDuration: "3 giờ",
          sourceReference: {
            file: "design-system-senior-frontend-roadmap.md",
            heading: "## Phần 2: Design Tokens và Themes (tuần 3–4) - Việc cần xong",
          },
          objectives: [
            "Xây dựng file token JSON và bộ xuất CSS Custom Properties tự động.",
            "Tạo 1 theme Sáng, 1 theme Tối và 2 brand theme riêng biệt.",
          ],
          theoryOverview:
            "Bàn giao hệ thống token chuẩn hoá có tài liệu quy ước đặt tên (Naming Convention RFC), chứng minh chuyển đổi thương hiệu tức thì mà vẫn bảo toàn tỷ lệ tương phản WCAG.",
          deliverable: {
            title: "Một token system có theme, kèm tài liệu quy ước đặt tên",
            description: "File JSON tokens, CSS output và tài liệu quy tắc đặt tên token đa tầng.",
          },
          keyTakeaways: [
            "Sự kỷ luật trong đặt tên token quyết định khả năng mở rộng của Design System trong 5 năm tiếp theo.",
          ],
          commonPitfallsOrTradeoffs: [],
          exercisesOrSelfCheck: [
            "Khi chuyển đổi sang Brand mới có màu chủ đạo là Vàng chanh (#EAB308), làm sao để chữ trên nút primary vẫn đủ tương phản 4.5:1?",
          ],
        },
      ],
    },
    {
      id: "ds-section-3",
      trackId: "design-system",
      number: 3,
      title: "Phần 3: Component Engineering",
      week: "Tuần 5–7",
      description: "Atomic design, thiết kế API Props an toàn kiểu, Composition, Compound components, Headless UI và Polymorphism.",
      lessons: [
        {
          id: "ds-p3-theory",
          trackId: "design-system",
          sectionId: "ds-section-3",
          sectionTitle: "Phần 3: Component Engineering",
          week: "Tuần 5–7",
          title: "Kỹ nghệ Thành phần UI: Props API, Composition & Headless Polymorphism",
          type: "theory",
          estimatedDuration: "5 giờ",
          sourceReference: {
            file: "design-system-senior-frontend-roadmap.md",
            heading: "## Phần 3: Component Engineering (tuần 5–7)",
          },
          objectives: [
            "Áp dụng Atomic Design vào phân chia ranh giới component trong ứng dụng thực tế.",
            "Thiết kế Props API chuẩn Senior: chống bùng nổ boolean props (`isPrimary`, `isDanger`, `isOutline`) bằng Discriminated Unions.",
            "Kỹ thuật Composition, Slot pattern và Compound Components (sử dụng React Context có kiểm soát).",
            "Xây dựng Controlled vs Uncontrolled Components, máy trạng thái (State Machine).",
            "Mô hình Headless UI và tính đa hình (Polymorphism) qua thuộc tính `asChild` / render props.",
          ],
          theoryOverview:
            "Một component tồi có hàng chục boolean flags xung đột nhau: `<Button primary secondary outline danger />`. Một Senior Engineer thiết kế API thanh lịch: `<Button variant='solid' tone='danger' />`. Headless UI (như Base UI, Radix UI) tách biệt hoàn toàn hành vi tương tác và a11y khỏi phần giao diện, cho phép lập trình viên tái sử dụng 100% logic phức tạp mà vẫn toàn quyền tự do tạo hình phong cách.",
          theoryChecklist: [
            { id: "ds-p3-c1", label: "Atomic Design và ranh giới component", type: "theory" },
            { id: "ds-p3-c2", label: "Thiết kế props API, discriminated unions, generics", type: "theory" },
            { id: "ds-p3-c3", label: "Composition, slots, compound components", type: "theory" },
            { id: "ds-p3-c4", label: "Controlled/uncontrolled component, state machine", type: "theory" },
            { id: "ds-p3-c5", label: "Headless UI, polymorphism, ref forwarding", type: "theory" },
          ],
          personalWorkspaceExample: {
            title: "Thư viện Thành phần shadcn trong Personal Workspace",
            content:
              "Trong Personal Workspace: Các component nền tảng (`Button`, `Card`, `Dialog`, `Sheet`, `DropdownMenu`) được xây dựng trên `@base-ui/react`. Nút bấm dùng `variant` và `size`, hỗ trợ thuộc tính đa hình `render={<Link href='...' />}` giúp kết hợp liền mạch với Next.js Link mà không sinh thẻ DOM thừa.",
          },
          keyTakeaways: [
            "Ưu tiên Composition hơn Configuration: Ghép nối các component nhỏ linh hoạt hơn nhiều so với việc tạo một siêu component có 50 props.",
            "Luôn dùng `forwardRef` để thành phần có thể tương thích với các thư viện hoạt ảnh và quản lý focus.",
          ],
          commonPitfallsOrTradeoffs: [
            "Compound components sử dụng Context mà không kiểm tra giá trị null: khi người dùng quên bọc trong thẻ cha, ứng dụng crash không có thông báo lỗi rõ ràng.",
          ],
          exercisesOrSelfCheck: [
            "Viết kiểu dữ liệu TypeScript cho component `Select<T>` dạng Generic có Type-safety đầy đủ cho giá trị được chọn.",
          ],
          relatedTerms: ["atomic-design", "headless-ui"],
        },
        {
          id: "ds-p3-practice-deliverable",
          trackId: "design-system",
          sectionId: "ds-section-3",
          sectionTitle: "Phần 3: Component Engineering",
          week: "Tuần 5–7",
          title: "Thực hành & Bàn giao: Thư viện 10–15 Core Components Tái sử dụng",
          type: "deliverable",
          estimatedDuration: "5 giờ",
          sourceReference: {
            file: "design-system-senior-frontend-roadmap.md",
            heading: "## Phần 3: Component Engineering (tuần 5–7) - Việc cần xong",
          },
          objectives: [
            "Xây dựng hoàn chỉnh bộ core components: Button, Input, Checkbox, Select, Dialog, Tabs, Tooltip, Dropdown, DataTable Generic.",
            "Tất cả components đều có API nhất quán, hỗ trợ bàn phím và TypeScript an toàn.",
          ],
          theoryOverview:
            "Hoàn thành gói component có tính tái sử dụng cao, không rò rỉ chi tiết cài đặt nội bộ, xử lý hoàn hảo các trường hợp biên (edge cases) như loading state, disabled state và focus restoration.",
          deliverable: {
            title: "10–15 component dùng lại được, API nhất quán",
            description: "Thư viện component hoàn chỉnh có tài liệu props, ví dụ sử dụng và bài test hành vi tương tác.",
          },
          keyTakeaways: [
            "Tập trung hoàn thiện sâu 10 component cốt lõi có chất lượng đỉnh cao hơn là làm 50 component sơ sài.",
          ],
          commonPitfallsOrTradeoffs: [],
          exercisesOrSelfCheck: [
            "Làm thế nào để xử lý Race Condition trong một component Async Autocomplete khi người dùng gõ phím liên tục?",
          ],
        },
      ],
    },
    {
      id: "ds-section-4",
      trackId: "design-system",
      number: 4,
      title: "Phần 4: Accessibility và Testing",
      week: "Tuần 8–10",
      description: "WCAG 2.2 AA, tương tác bàn phím, Roving Tabindex, Focus Trap, Unit/Interaction/Visual Regression Test.",
      lessons: [
        {
          id: "ds-p4-theory",
          trackId: "design-system",
          sectionId: "ds-section-4",
          sectionTitle: "Phần 4: Accessibility và Testing",
          week: "Tuần 8–10",
          title: "Khả năng Tiếp cận Toàn diện & Chiến lược Kiểm thử Đa Tầng",
          type: "theory",
          estimatedDuration: "4 giờ",
          sourceReference: {
            file: "design-system-senior-frontend-roadmap.md",
            heading: "## Phần 4: Accessibility và Testing (tuần 8–10)",
          },
          objectives: [
            "Nắm vững chuẩn WCAG 2.2 AA và WAI-ARIA Authoring Practices.",
            "Điều hướng bàn phím: Roving Tabindex, phím Mũi tên trong Menu/Tabs, phím Tab, Space, Enter và Escape.",
            "Quản lý Focus: Focus Trap trong Modal Dialog, khóa cuộn trang (Scroll Lock) và trả Focus về nút kích hoạt ban đầu khi đóng.",
            "Kim tự tháp kiểm thử cho Design System: Unit tests (Vitest), Interaction tests (@storybook/test), Visual Regression (Playwright).",
            "Thực nghiệm với công cụ hỗ trợ người khuyết tật: Screen Reader (VoiceOver, NVDA).",
          ],
          theoryOverview:
            "Accessibility (a11y) không phải là việc gắn bừa các thuộc tính `aria-*` vào code. Quy tắc đầu tiên của ARIA: 'Đừng dùng ARIA nếu có thể dùng thẻ HTML có sẵn đúng ngữ nghĩa' (Semantic HTML). Một Dialog dùng được trên production bắt buộc phải nhốt focus bên trong modal (Focus Trap), ngăn screen reader đọc các phần tử nền bị che khuất (`aria-hidden='true'`), và quan trọng nhất là phải trả focus về chính xác nút đã mở modal khi người dùng bấm Escape.",
          theoryChecklist: [
            { id: "ds-p4-c1", label: "WCAG 2.2, semantic HTML, ARIA", type: "theory" },
            { id: "ds-p4-c2", label: "Tương tác bàn phím, roving tabindex", type: "theory" },
            { id: "ds-p4-c3", label: "Focus trap, trả focus, portal", type: "theory" },
            { id: "ds-p4-c4", label: "Unit test, interaction test, visual regression test", type: "theory" },
            { id: "ds-p4-c5", label: "Test trên nhiều trình duyệt và với screen reader", type: "theory" },
          ],
          personalWorkspaceExample: {
            title: "Tiêu chí Accessibility trong Personal Workspace",
            content:
              "Personal Workspace (`design-system.md` mục 9): Quy định target tương tác tối thiểu 44×44px cho mobile, mọi nút bấm icon phải có `aria-label` hoặc `<span className='sr-only'>`. Dialog xác nhận xóa và quản lý module có cơ chế focus trap tự động của Base UI, đóng bằng Escape và trả focus nguyên vẹn.",
          },
          keyTakeaways: [
            "Snapshot markup (`toMatchSnapshot`) rất dễ giòn và vô nghĩa; hãy kiểm tra hành vi tương tác thật (Interaction Testing) của người dùng.",
            "Mất focus sau khi đóng Dialog là một trong những lỗi a11y phổ biến và gây ức chế nhất cho người dùng khiếm thị.",
          ],
          commonPitfallsOrTradeoffs: [
            "Lạm dụng `tabindex='1'` hoặc số dương phá vỡ thứ tự tab tự nhiên của trình duyệt; chỉ dùng `tabindex='0'` hoặc `tabindex='-1'`.",
          ],
          exercisesOrSelfCheck: [
            "Tự tắt màn hình hoặc che mắt, bật VoiceOver (macOS) hoặc NVDA (Windows) và thử hoàn thành một luồng đăng nhập trong ứng dụng bằng bàn phím.",
          ],
          relatedTerms: ["wcag-aria"],
        },
        {
          id: "ds-p4-practice-deliverable",
          trackId: "design-system",
          sectionId: "ds-section-4",
          sectionTitle: "Phần 4: Accessibility và Testing",
          week: "Tuần 8–10",
          title: "Thực hành & Bàn giao: Bộ Kiểm thử Playwright & Checklist WCAG",
          type: "deliverable",
          estimatedDuration: "4 giờ",
          sourceReference: {
            file: "design-system-senior-frontend-roadmap.md",
            heading: "## Phần 4: Accessibility và Testing (tuần 8–10) - Việc cần xong",
          },
          objectives: [
            "Viết bộ test bàn phím tự động cho Dialog và Dropdown Menu bằng Playwright.",
            "Tích hợp công cụ quét a11y tự động (axe-core) vào pipeline CI.",
          ],
          theoryOverview:
            "Hoàn thành bộ test tự động kiểm tra tương tác bàn phím, kiểm tra tỷ lệ tương phản màu và xuất bản tài liệu Checklist Accessibility chuẩn WCAG 2.2 AA.",
          deliverable: {
            title: "Component library có bộ test và checklist accessibility",
            description: "Mã nguồn kiểm thử tự động, cấu hình Playwright a11y audit và checklist nghiệm thu trước khi release.",
          },
          keyTakeaways: [
            "Kiểm thử tự động chỉ phát hiện được khoảng 30–40% lỗi a11y; 60% còn lại bắt buộc phải kiểm tra thủ công bằng bàn phím và screen reader.",
          ],
          commonPitfallsOrTradeoffs: [],
          exercisesOrSelfCheck: [
            "Tại sao visual regression test bằng ảnh chụp màn hình thường bị chập chờn (flaky) và cách khử nhiễu bằng font loading và tắt animation?",
          ],
        },
      ],
    },
    {
      id: "ds-section-5",
      trackId: "design-system",
      number: 5,
      title: "Phần 5: Kiến trúc và Performance",
      week: "Tuần 11–13",
      description: "Monorepo Turborepo, ranh giới package, ESM/CJS, Tree-shaking, Bundle Budget, RSC hydration và Semantic Versioning.",
      lessons: [
        {
          id: "ds-p5-theory",
          trackId: "design-system",
          sectionId: "ds-section-5",
          sectionTitle: "Phần 5: Kiến trúc và Performance",
          week: "Tuần 11–13",
          title: "Kiến trúc Monorepo, Tree-shaking, Bundle Budget & Release Changesets",
          type: "theory",
          estimatedDuration: "4 giờ",
          sourceReference: {
            file: "design-system-senior-frontend-roadmap.md",
            heading: "## Phần 5: Kiến trúc và Performance (tuần 11–13)",
          },
          objectives: [
            "Thiết lập cấu trúc Monorepo chuẩn bằng pnpm workspace và Turborepo, phân chia ranh giới các gói: `tokens`, `primitives`, `react`, `icons`.",
            "Cấu hình xuất khẩu gói hiện đại: `exports` trong `package.json`, phân tách ESM và CJS, cờ `sideEffects: false` hỗ trợ Tree-shaking.",
            "Phân tích kích thước bundle (Bundle Analyzer) và thiết lập ngân sách kích thước (Bundle Budget) chặn đứng mã phình to trong CI.",
            "Tương thích với React Server Components (RSC) và tránh lỗi Hydration trong Next.js.",
            "Tự động hoá phát hành phiên bản: Semantic Versioning (SemVer) và công cụ Changesets.",
          ],
          theoryOverview:
            "Một lỗi kinh điển của các thư viện UI: Người dùng chỉ `import { Button }` nhưng bundler kéo theo toàn bộ 500 icon SVG và hàng chục component khác làm bundle tăng vọt 500KB. Nguyên nhân là do cấu trúc barrel file (`index.ts`) bừa bãi và thiếu khai báo `sideEffects`. Trong kiến trúc Monorepo chuyên nghiệp, ta tách biệt các gói nhỏ, build đa định dạng hỗ trợ cả Next.js và Vite, có CI tự động kiểm tra kích thước bundle theo từng commit.",
          theoryChecklist: [
            { id: "ds-p5-c1", label: "pnpm workspace, Turborepo, ranh giới package", type: "theory" },
            { id: "ds-p5-c2", label: "ESM exports, peer dependencies, tree shaking", type: "theory" },
            { id: "ds-p5-c3", label: "Phân tích bundle, cách nạp CSS, code splitting", type: "theory" },
            { id: "ds-p5-c4", label: "SSR, ranh giới React Server Components, hydration", type: "theory" },
            { id: "ds-p5-c5", label: "Semantic Versioning, Changesets, tự động hóa release", type: "theory" },
          ],
          personalWorkspaceExample: {
            title: "Quy tắc Cấm Barrel Index trong Personal Workspace",
            content:
              "Personal Workspace (`AGENTS.md` mục Commands): Nghiêm cấm sử dụng barrel file `index.ts`, mọi import đều phải dẫn trực tiếp đến file module cụ thể (ví dụ `@/modules/tasks/repository`). Điều này giúp Turbopack biên dịch siêu nhanh và triệt tiêu hoàn toàn nguy cơ kéo nhầm các dependency nặng vào client bundle.",
          },
          keyTakeaways: [
            "Barrel file là kẻ thù số một của hiệu năng build và khả năng tree-shaking.",
            "Changesets giúp nhiều lập trình viên cùng đóng góp tính năng mà không bị xung đột phiên bản hay quên ghi changelog.",
          ],
          commonPitfallsOrTradeoffs: [
            "Khai báo sai `peerDependencies` dẫn đến việc ứng dụng của người dùng bị cài 2 bản React khác nhau trong `node_modules`, gây lỗi crash hook huyền bí.",
          ],
          exercisesOrSelfCheck: [
            "Cấu hình trường `exports` trong `package.json` để hỗ trợ cả `import` (ESM) và `require` (CommonJS) kèm type definitions `.d.ts`.",
          ],
          relatedTerms: ["tree-shaking"],
        },
        {
          id: "ds-p5-practice-deliverable",
          trackId: "design-system",
          sectionId: "ds-section-5",
          sectionTitle: "Phần 5: Kiến trúc và Performance",
          week: "Tuần 11–13",
          title: "Thực hành & Bàn giao: Monorepo Sẵn Sàng Production & CI Pipeline",
          type: "deliverable",
          estimatedDuration: "4 giờ",
          sourceReference: {
            file: "design-system-senior-frontend-roadmap.md",
            heading: "## Phần 5: Kiến trúc và Performance (tuần 11–13) - Việc cần xong",
          },
          objectives: [
            "Tách các package: tokens, primitives, components trong một pnpm monorepo.",
            "Tạo pipeline GitHub Actions kiểm tra bundle budget và tự động phát hành qua Changesets.",
          ],
          theoryOverview:
            "Hoàn thành kiến trúc kho mã nguồn monorepo sẵn sàng cho doanh nghiệp, đảm bảo các ứng dụng tiêu thụ có thể nạp components mượt mà ở cả môi trường SSR lẫn CSR.",
          deliverable: {
            title: "Monorepo sẵn sàng production, có pipeline release",
            description: "Kho mã nguồn Monorepo hoàn chỉnh cấu hình Turborepo, pnpm workspaces, changeset và bundle size guardrail.",
          },
          keyTakeaways: [
            "Kiến trúc Monorepo tốt giúp chia sẻ mã nguồn tức thì giữa các team mà không cần publish lên npm công khai ở từng lần sửa lỗi.",
          ],
          commonPitfallsOrTradeoffs: [],
          exercisesOrSelfCheck: [
            "Làm thế nào để phân phối CSS trong một package npm: nên đóng gói CSS đi kèm từng JS component hay xuất một file CSS riêng biệt?",
          ],
        },
      ],
    },
    {
      id: "ds-section-6",
      trackId: "design-system",
      number: 6,
      title: "Phần 6: Senior Design System Engineering",
      week: "Tuần 14–16",
      description: "Governance, mô hình đóng góp, tương thích ngược, RFC/ADR, Codemod, đo lường Adoption và cân bằng nhất quán vs linh hoạt.",
      lessons: [
        {
          id: "ds-p6-theory",
          trackId: "design-system",
          sectionId: "ds-section-6",
          sectionTitle: "Phần 6: Senior Design System Engineering",
          week: "Tuần 14–16",
          title: "Quản trị Hệ thống Thiết kế: Governance, Adoption, Codemod & RFC",
          type: "theory",
          estimatedDuration: "4 giờ",
          sourceReference: {
            file: "design-system-senior-frontend-roadmap.md",
            heading: "## Phần 6: Senior Design System Engineering (tuần 14–16)",
          },
          objectives: [
            "Mô hình quản trị (Governance Model): Centralized (Tập trung), Federated (Liên kết), Hybrid (Lai).",
            "Chính sách duy trì tương thích ngược và kế hoạch Deprecation có lộ trình rõ ràng.",
            "Viết Codemod (sử dụng jscodeshift / ast-grep) để tự động hóa việc nâng cấp mã nguồn cho hàng trăm lập trình viên.",
            "Đo lường mức độ được áp dụng (Adoption Metrics): Tỷ lệ component của Design System so với code custom, số lượng token được dùng.",
            "Cân bằng giữa sự Nhất quán (Consistency) và tính Linh hoạt (Flexibility) cho các team sản phẩm.",
          ],
          theoryOverview:
            "Thách thức lớn nhất của một Design System không phải là code, mà là Con người và Sự đón nhận (Adoption). Một hệ thống thiết kế dù đẹp đến đâu nhưng các team sản phẩm từ chối dùng hoặc liên tục 'vượt rào' tự viết CSS riêng thì hệ thống đó coi như thất bại. Senior Design System Engineer phải đóng vai trò là người lắng nghe, thiết lập quy trình đóng góp minh bạch (RFC), hỗ trợ các team migrate bằng Codemod tự động và đo lường chỉ số đón nhận định kỳ.",
          theoryChecklist: [
            { id: "ds-p6-c1", label: "Governance và mô hình đóng góp", type: "theory" },
            { id: "ds-p6-c2", label: "Tương thích ngược và chiến lược migration", type: "theory" },
            { id: "ds-p6-c3", label: "Kiến trúc nhiều sản phẩm, nhiều brand", type: "theory" },
            { id: "ds-p6-c4", label: "RFC, ADR và cách ra quyết định kỹ thuật", type: "theory" },
            { id: "ds-p6-c5", label: "Chỉ số adoption, ownership, bảo trì", type: "theory" },
          ],
          personalWorkspaceExample: {
            title: "Quy tắc Cấm Tạo Bản Sao MASTER trong Personal Workspace",
            content:
              "Trong Personal Workspace (`AGENTS.md` & `design-system.md`): Quy định chặt chẽ: 'Hai thiết kế nguồn là design-system.md cho UI/UX và design-architecture.md cho kỹ thuật. Không tạo MASTER.md lặp lại nội dung'. Khi thêm component mới, phải cập nhật trực tiếp nguồn chuẩn, không tạo các tài liệu rác làm phân mảnh kiến trúc.",
          },
          keyTakeaways: [
            "Design System là một Sản phẩm phục vụ Khách hàng nội bộ (các developer và designer khác). Hãy đối xử với họ như khách hàng thực thụ.",
            "Khi thay đổi breaking change, luôn cung cấp Codemod tự động chuyển đổi mã nguồn thay vì bắt các team sửa tay.",
          ],
          commonPitfallsOrTradeoffs: [
            "Quản lý độc tài (Dictatorial Governance): Cấm đoán mọi sự tùy biến khiến các team bị tắc nghẽn tiến độ ra mắt tính năng và tìm cách lách luật.",
          ],
          exercisesOrSelfCheck: [
            "Viết một Codemod đơn giản bằng jscodeshift đổi tên prop `isPrimary={true}` thành `variant='primary'` trên toàn bộ file `.tsx`.",
          ],
        },
        {
          id: "ds-p6-practice-deliverable",
          trackId: "design-system",
          sectionId: "ds-section-6",
          sectionTitle: "Phần 6: Senior Design System Engineering",
          week: "Tuần 14–16",
          title: "Thực hành & Bàn giao: Bản Thiết Kế Hệ Thống, 1 RFC & Migration Plan",
          type: "deliverable",
          estimatedDuration: "4 giờ",
          sourceReference: {
            file: "design-system-senior-frontend-roadmap.md",
            heading: "## Phần 6: Senior Design System Engineering (tuần 14–16) - Việc cần xong",
          },
          objectives: [
            "Soạn thảo tài liệu System Design cho hệ thống thiết kế đa sản phẩm.",
            "Viết 1 RFC đề xuất thay đổi lớn (ví dụ: đổi kiến trúc Button API hoặc nâng cấp Token v2).",
            "Lập kế hoạch di chuyển (Migration Plan) cho ba ứng dụng lớn.",
          ],
          theoryOverview:
            "Bộ tài liệu hoàn chỉnh thể hiện tư duy chiến lược và năng lực dẫn dắt của một Design System Lead: Phân tích tác động, kế hoạch rollout từng đợt, cơ chế cảnh báo deprecation và chỉ số đo lường thành công.",
          deliverable: {
            title: "Tài liệu system design, một RFC và một migration plan",
            description: "Bộ tài liệu quản trị và di chuyển hệ thống thiết kế quy mô lớn kèm chính sách deprecation minh bạch.",
          },
          keyTakeaways: [
            "Một migration plan thành công là plan mà các team sản phẩm có thể thực hiện dần dần từng trang mà không làm gián đoạn việc phát triển tính năng mới.",
          ],
          commonPitfallsOrTradeoffs: [],
          exercisesOrSelfCheck: [
            "Làm thế nào để đồng bộ giữa bản thiết kế trên Figma và các token/component trong code để không bao giờ bị lệch nhau?",
          ],
        },
      ],
    },
    {
      id: "ds-capstone",
      trackId: "design-system",
      number: "capstone",
      title: "Capstone: Design System Dùng Chung cho 3 Ứng Dụng",
      week: "Capstone",
      description: "Xây dựng hệ thống thiết kế hoàn chỉnh dùng chung cho AI Video Dashboard, Admin Panel và Customer Portal.",
      lessons: [
        {
          id: "ds-capstone-spec",
          trackId: "design-system",
          sectionId: "ds-capstone",
          sectionTitle: "Capstone: Design System Dùng Chung cho 3 Ứng Dụng",
          week: "Capstone",
          title: "Đề bài Capstone: Thiết kế Monorepo UI Chung Cho 3 Sản Phẩm",
          type: "capstone",
          estimatedDuration: "8–10 giờ",
          sourceReference: {
            file: "design-system-senior-frontend-roadmap.md",
            heading: "## Capstone: Design System dùng chung cho ba ứng dụng",
          },
          objectives: [
            "Xây dựng monorepo hoàn chỉnh gồm: apps (Storybook, Video Dashboard, Admin Panel, Customer Portal) và packages (tokens, primitives, react, icons, eslint-config).",
            "15–20 components có tài liệu đầy đủ trong Storybook.",
            "Light/Dark và 2 brand theme khác nhau.",
            "Đạt chuẩn accessibility WCAG 2.2 AA có kiểm thử tự động.",
            "Thử thách cuối cùng: Đổi màu thương hiệu hoặc API của Button, nâng version các package, migrate cả 3 app mà không làm gãy bất kỳ bài test nào.",
          ],
          theoryOverview:
            "Dự án Capstone là kết tinh toàn bộ kỹ năng của một Senior Frontend Engineer về kiến trúc giao diện, đóng gói phần mềm và khả năng mở rộng. Nó chứng minh bạn hoàn toàn có thể lãnh đạo và chịu trách nhiệm cho một nền tảng giao diện phục vụ hàng chục kỹ sư và hàng triệu người dùng cuối.",
          theoryChecklist: [
            { id: "ds-cap-c1", label: "15–20 component có tài liệu", type: "theory" },
            { id: "ds-cap-c2", label: "Light/Dark và hai brand theme", type: "theory" },
            { id: "ds-cap-c3", label: "Đánh giá accessibility theo WCAG 2.2 AA", type: "theory" },
            { id: "ds-cap-c4", label: "Unit, interaction, E2E và visual regression test", type: "theory" },
            { id: "ds-cap-c5", label: "Storybook và hướng dẫn sử dụng", type: "theory" },
            { id: "ds-cap-c6", label: "Baseline performance và ngân sách bundle", type: "theory" },
            { id: "ds-cap-c7", label: "Package exports, semantic versioning, changelog", type: "theory" },
            { id: "ds-cap-c8", label: "Migration plan, chính sách deprecation", type: "theory" },
          ],
          keyTakeaways: [
            "Một hệ thống thiết kế thành công là khi các kỹ sư sản phẩm cảm thấy công việc của họ nhanh hơn, an tâm hơn và ít phải bận tâm về CSS lẻ tẻ.",
          ],
          commonPitfallsOrTradeoffs: [
            "Cố gắng nhét logic nghiệp vụ của một app cụ thể vào trong component của design system dùng chung.",
          ],
          exercisesOrSelfCheck: [
            "Thực hiện bài kiểm tra cuối: Đổi API của Button, chạy Changesets sinh changelog và migrate cả 3 ứng dụng mẫu.",
          ],
        },
      ],
    },
    {
      id: "ds-appendix-a",
      trackId: "design-system",
      number: "appendix-a",
      title: "Phụ lục A: Các chủ đề Senior phải đào sâu",
      week: "Phụ lục",
      description: "Bốn chủ đề kỹ thuật cốt lõi định hình đẳng cấp Senior: Component API, Token Architecture, Bundle Optimization & A11y Engineering.",
      lessons: [
        {
          id: "ds-app-deep-dives",
          trackId: "design-system",
          sectionId: "ds-appendix-a",
          sectionTitle: "Phụ lục A: Các chủ đề Senior phải đào sâu",
          week: "Phụ lục A",
          title: "Bốn Chủ đề Chuyên sâu: API, Tokens, Bundle & A11y",
          type: "deep-dive",
          estimatedDuration: "4 giờ",
          sourceReference: {
            file: "design-system-senior-frontend-roadmap.md",
            heading: "## Phụ lục A: các chủ đề Senior phải đào sâu",
          },
          objectives: [
            "1. Thiết kế Component API: Props an toàn kiểu, `asChild`, composition và chống over-engineering.",
            "2. Kiến trúc Design Token: Phân biệt rõ khi nào dùng semantic token chung, khi nào override ở component.",
            "3. Performance và tối ưu bundle: Xử lý tree-shaking icon, re-render context, duplicate CSS, hydration mismatch, và virtualization cho DataTable.",
            "4. Accessibility Engineering nâng cao: Xây dựng Dialog primitive xử lý hoàn hảo accessible name, focus trap, escape key, scroll lock, nested dialogs.",
          ],
          theoryOverview:
            "Tổng hợp các kỹ thuật cao cấp giải quyết các bài toán hóc búa nhất trong các ứng dụng web phức tạp. Đòi hỏi hiểu sâu cơ chế hoạt động của trình duyệt, React Reconciliation, và tiêu chuẩn ARIA.",
          keyTakeaways: [
            "Đo lường bằng React Profiler và Bundle Analyzer trước khi quyết định tối ưu hóa bất kỳ thành phần nào.",
          ],
          commonPitfallsOrTradeoffs: [
            "Bọc `useMemo` và `useCallback` tràn lan khắp nơi mà không hiểu rằng chi phí khởi tạo hook đôi khi còn lớn hơn chi phí tính toán lại hàm đơn giản.",
          ],
          exercisesOrSelfCheck: [
            "Tại sao việc import Button lại có thể kéo theo toàn bộ thư viện Lucide Icon và cách cấu hình package exports để loại bỏ triệt để lỗi này?",
          ],
        },
      ],
    },
    {
      id: "ds-appendix-b",
      trackId: "design-system",
      number: "appendix-b",
      title: "Phụ lục B: 12 Câu hỏi phỏng vấn Senior Frontend",
      week: "Phụ lục",
      description: "Bộ 12 câu hỏi phỏng vấn kiến trúc Design System chuyên sâu dành cho ứng viên Senior Frontend.",
      lessons: [
        {
          id: "ds-qa-1-6",
          trackId: "design-system",
          sectionId: "ds-appendix-b",
          sectionTitle: "Phụ lục B: 12 Câu hỏi phỏng vấn Senior Frontend",
          week: "Phụ lục B",
          title: "Bộ câu hỏi 1–6: DS vs UI Kit, Headless, Button API, Theming, Tree-shaking, Hydration",
          type: "interview-question",
          estimatedDuration: "3 giờ",
          sourceReference: {
            file: "design-system-senior-frontend-roadmap.md",
            heading: "## Phụ lục B: 12 câu hỏi phỏng vấn Senior Frontend (câu 1–6)",
          },
          objectives: [
            "1. Design System khác Component Library thế nào? (Foundations, tokens, patterns, a11y, governance, adoption vs pure code).",
            "2. Khi nào chọn headless component thay vì styled component? (Độc lập giao diện, dùng cho nhiều app khác thương hiệu).",
            "3. Thiết kế Button API thế nào để tránh boolean props explosion? (variant, tone, size, discriminated unions).",
            "4. Triển khai multi-brand theming cho 10 ứng dụng thế nào? (Phân lớp token, tách theme package, visual regression test).",
            "5. Tree shaking không hoạt động thì kiểm tra gì? (ESM exports, sideEffects, barrel files, bundler config).",
            "6. Tránh hydration mismatch với theme và Dialog thế nào? (Inline script khởi tạo theme, ID ổn định, portal client-only).",
          ],
          theoryOverview:
            "Bộ câu hỏi phân loại rõ ràng giữa một lập trình viên biết dùng thư viện có sẵn với một kỹ sư có khả năng tự tay kiến thiết một hệ thống thiết kế quy mô lớn.",
          keyTakeaways: [
            "Câu trả lời hay luôn so sánh các giải pháp khác nhau và nêu bật cái giá phải trả của từng phương án.",
          ],
          commonPitfallsOrTradeoffs: [],
          exercisesOrSelfCheck: [
            "Tự trả lời câu 3: Viết định nghĩa TypeScript cho một `ButtonProps` an toàn tuyệt đối, không cho phép kết hợp sai giữa các trạng thái.",
          ],
        },
        {
          id: "ds-qa-7-12",
          trackId: "design-system",
          sectionId: "ds-appendix-b",
          sectionTitle: "Phụ lục B: 12 Câu hỏi phỏng vấn Senior Frontend",
          week: "Phụ lục B",
          title: "Bộ câu hỏi 7–12: Nâng cấp 100 màn hình, Build vs Buy, Re-render, Bất đồng ý kiến, Adoption, Khi nào không nên làm DS",
          type: "interview-question",
          estimatedDuration: "3 giờ",
          sourceReference: {
            file: "design-system-senior-frontend-roadmap.md",
            heading: "## Phụ lục B: 12 câu hỏi phỏng vấn Senior Frontend (câu 7–12)",
          },
          objectives: [
            "7. Nâng cấp component có hơn 100 nơi dùng thế nào? (RFC, tương thích ngược, deprecation warning, codemod tự động, rollout từng đợt).",
            "8. Vì sao không nên tự xây mọi component từ đầu? (Độ phức tạp khổng lồ của bàn phím, screen reader và các bug riêng của từng trình duyệt).",
            "9. Context làm DataTable re-render hàng loạt thì xử lý sao? (Tách context, ổn định provider value, selector/external store, virtualization).",
            "10. Hai team cần hai behavior trái ngược cho Select thì giải quyết sao? (Phân tích use case, điểm mở rộng, ghi nhận bằng ADR).",
            "11. Đo hiệu quả Design System bằng chỉ số nào? (Adoption rate, UI duplication, a11y bugs, dev velocity, developer satisfaction).",
            "12. Khi nào không nên xây Design System riêng? (Sản phẩm nhỏ, thiếu nhân sự duy trì; giải pháp: bắt đầu từ tokens và thư viện có sẵn).",
          ],
          theoryOverview:
            "Đánh giá năng lực lãnh đạo, khả năng giải quyết xung đột kỹ thuật và tầm nhìn kinh doanh của Senior Frontend Engineer.",
          keyTakeaways: [
            "Kỹ sư xuất sắc biết khi nào KHÔNG NÊN làm một việc gì đó để tiết kiệm tài nguyên cho công ty.",
          ],
          commonPitfallsOrTradeoffs: [],
          exercisesOrSelfCheck: [
            "Tự trả lời câu 12: Đưa ra 3 lý do thuyết phục một startup mới thành lập không nên dành thời gian xây Design System riêng.",
          ],
        },
      ],
    },
    {
      id: "ds-appendix-c",
      trackId: "design-system",
      number: "appendix-c",
      title: "Phụ lục C: Bảng Do / Don't trong Design System",
      week: "Phụ lục",
      description: "Bảng tổng hợp thực hành chuẩn mực nên làm và những sai lầm tai hại cần tránh tuyệt đối trong thiết kế hệ thống.",
      lessons: [
        {
          id: "ds-app-dos-donts",
          trackId: "design-system",
          sectionId: "ds-appendix-c",
          sectionTitle: "Phụ lục C: Bảng Do / Don't trong Design System",
          week: "Phụ lục C",
          title: "Bảng Tổng Hợp: Những Điều Nên Làm & Điều Cần Tránh",
          type: "reference",
          estimatedDuration: "1 giờ",
          sourceReference: {
            file: "design-system-senior-frontend-roadmap.md",
            heading: "## Phụ lục C: nên làm và nên tránh",
          },
          objectives: [
            "Nắm vững bảng đối chiếu các thực hành tốt nhất (Best Practices) và các phản mẫu (Anti-patterns) trong Design System.",
          ],
          theoryOverview:
            "Bảng tóm tắt các nguyên tắc cốt lõi: 1. Nên dùng Semantic tokens - Tránh hardcode màu vật lý trong component. 2. Ưu tiên Composition - Tránh quá nhiều boolean props. 3. Accessibility ngay từ đầu - Tránh chỉ sửa a11y khi QA báo lỗi. 4. Public API rõ ràng - Tránh export tùy tiện các utility nội bộ. 5. Test behavior - Tránh chỉ snapshot markup. 6. Đo performance - Tránh memo hóa mọi component một cách máy móc. 7. Versioning kèm migration - Tránh đổi API không báo trước. 8. Tài liệu đi cùng code - Tránh viết tài liệu sau khi release.",
          keyTakeaways: [
            "Tài liệu đi cùng code là cách duy nhất để tài liệu không bị lỗi thời (stale docs).",
          ],
          commonPitfallsOrTradeoffs: [],
          exercisesOrSelfCheck: [
            "Kiểm tra lại toàn bộ component bạn đã xây dựng xem có vi phạm bất kỳ điều nào trong cột Tránh (Don't) không.",
          ],
        },
      ],
    },
  ],
}
