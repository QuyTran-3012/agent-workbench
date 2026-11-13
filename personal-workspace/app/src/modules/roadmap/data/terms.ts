import type { TermDefinition } from "../types"

export const ROADMAP_TERMS: Record<string, TermDefinition> = {
  // === SYSTEM DESIGN TERMS ===
  dns: {
    id: "dns",
    term: "DNS - Domain Name System",
    vietnameseTitle: "Hệ thống phân giải tên miền",
    category: "system-design",
    meaning:
      "Dịch tên miền có thể đọc được (như workspace.local) thành địa chỉ IP máy chủ vật lý (104.21.48.12). Bao gồm đệ quy DNS query qua Root, TLD, và Authoritative Name Servers, có cơ chế cache TTL ở OS và ISP.",
    tradeOffs:
      "TTL dài giúp giảm tải và tăng tốc độ truy vấn, nhưng làm chậm thời gian cập nhật khi cần chuyển giao hạ tầng hoặc failover sang IP mới.",
    codeSnippet: {
      language: "typescript",
      code: `import dns from "node:dns/promises"\n\nconst addresses = await dns.resolve4("google.com")\nconsole.log("IP Addresses:", addresses)`,
      caption: "Phân giải DNS bằng Node.js dns/promises",
    },
  },
  "tcp-tls": {
    id: "tcp-tls",
    term: "TCP 3-Way Handshake & TLS 1.3",
    vietnameseTitle: "Bắt tay kết nối mạng và Mã hóa bảo mật tầng vận chuyển",
    category: "system-design",
    meaning:
      "TCP thiết lập kênh truyền tin cậy 3 bước (SYN, SYN-ACK, ACK). TLS 1.3 mã hóa dữ liệu đầu cuối qua 1-RTT handshake (hoặc 0-RTT resumption), trao đổi khóa bằng ECDH và xác thực chứng chỉ số X.509.",
    tradeOffs:
      "Mỗi bước handshake tiêu tốn 1 RTT (round-trip time) độ trễ mạng. TLS 1.3 giảm xuống 1 RTT so với 2 RTT của TLS 1.2.",
    codeSnippet: {
      language: "bash",
      code: `curl -Iv --tlsv1.3 https://api.workspace.local\n# Kiểm tra phiên bản TLS và thời gian bắt tay kết nối`,
      caption: "Kiểm tra handshake TLS 1.3 bằng curl",
    },
  },
  "http2-http3": {
    id: "http2-http3",
    term: "HTTP/2 Multiplexing & HTTP/3 QUIC",
    vietnameseTitle: "Ghép kênh truyền dữ liệu và Giao thức QUIC trên nền UDP",
    category: "system-design",
    meaning:
      "HTTP/2 cho phép truyền đồng thời hàng trăm request/response dạng frame nhị phân trên 1 kết nối TCP duy nhất (Multiplexing). HTTP/3 thay thế TCP bằng QUIC trên nền UDP, loại bỏ hoàn toàn hiện tượng nghẽn đầu hàng (Head-of-Line Blocking) khi rớt gói tin.",
    tradeOffs:
      "HTTP/2 vẫn bị HoL blocking ở tầng TCP nếu mạng chập chờn. HTTP/3 giải quyết triệt để nhưng tiêu tốn thêm tài nguyên CPU của server cho mã hóa packet UDP.",
    codeSnippet: {
      language: "nginx",
      code: `server {\n  listen 443 ssl http2;\n  listen 443 quic reuseport;\n  add_header Alt-Svc 'h3=":443"; ma=86400';\n}`,
      caption: "Cấu hình song song HTTP/2 và HTTP/3 trong Nginx",
    },
  },
  "rendering-strategies": {
    id: "rendering-strategies",
    term: "Rendering Strategies: CSR, SSR, SSG, ISR & RSC",
    vietnameseTitle: "Chiến lược kết xuất giao diện",
    category: "system-design",
    meaning:
      "CSR kết xuất tại trình duyệt; SSR sinh HTML động theo từng request; SSG đóng gói HTML tĩnh khi build; ISR tái tạo trang tĩnh định kỳ ngầm dưới nền; React Server Components (RSC) cho phép thành phần chạy thuần trên server, gửi payload dữ liệu gọn nhẹ không kèm mã JS client.",
    tradeOffs:
      "SSR tăng tải CPU server và TTFB nhưng tối ưu SEO; SSG/ISR siêu nhanh với CDN nhưng khó hiển thị dữ liệu cá nhân hóa tức thì; CSR tải trang đầu chậm nhưng chuyển trang nhanh.",
    codeSnippet: {
      language: "typescript",
      code: `// Next.js App Router (RSC + ISR)\nexport const revalidate = 60 // Tái tạo ngầm mỗi 60 giây\n\nexport default async function Page() {\n  const data = await fetch("https://api/db", { next: { tags: ["posts"] } })\n  return <main>{/* Render dữ liệu */}</main>\n}`,
      caption: "Cấu hình ISR và On-demand revalidation trong Next.js",
    },
  },
  "cdn-edge": {
    id: "cdn-edge",
    term: "CDN & Edge Functions",
    vietnameseTitle: "Mạng phân phối nội dung và Xử lý tính toán tại biên",
    category: "system-design",
    meaning:
      "CDN phân tán hàng trăm máy chủ PoP gần người dùng nhất để lưu bộ nhớ đệm tài nguyên tĩnh (ảnh, css, js). Edge Functions thực thi logic kiểm tra quyền, định tuyến địa lý hoặc A/B test ngay tại node biên với độ trễ cực thấp (<20ms).",
    tradeOffs:
      "Edge runtime thường bị giới hạn thời gian chạy (<30s), giới hạn dung lượng RAM (<128MB) và không hỗ trợ kết nối trực tiếp đến PostgreSQL truyền thống nếu thiếu Connection Pooling.",
  },
  "http-cache": {
    id: "http-cache",
    term: "HTTP Cache-Control & Stale-While-Revalidate",
    vietnameseTitle: "Tiêu chuẩn bộ nhớ đệm HTTP và cơ chế dữ liệu ngầm",
    category: "system-design",
    meaning:
      "Header Cache-Control điều phối cách trình duyệt và CDN lưu đệm. Chỉ thị 'stale-while-revalidate' cho phép trả ngay phiên bản đệm cũ cho client để giao diện phản hồi tức thì, đồng thời ngầm gửi request lên máy chủ gốc để cập nhật bản đệm mới.",
    codeSnippet: {
      language: "http",
      code: `Cache-Control: public, max-age=3600, stale-while-revalidate=86400, s-maxage=604800\nETag: W/"123456789"`,
      caption: "Header tối ưu cache CDN và trình duyệt",
    },
  },
  "sla-slo-sli": {
    id: "sla-slo-sli",
    term: "SLA, SLO, SLI & Error Budget",
    vietnameseTitle: "Cam kết, Mục tiêu, Chỉ số độ tin cậy và Ngân sách lỗi",
    category: "system-design",
    meaning:
      "SLI là chỉ số đo lường thực tế (ví dụ: tỷ lệ request thành công); SLO là mục tiêu nội bộ nhóm kỹ thuật hướng tới (ví dụ: 99.9% request dưới 200ms); SLA là cam kết pháp lý với khách hàng kèm mức đền bù; Error Budget là khoảng lỗi cho phép (100% - SLO) được dùng để đánh đổi cho tốc độ phát hành tính năng mới.",
    tradeOffs:
      "SLO càng nhiều số 9 (99.99% so với 99.9%) chi phí hạ tầng và vận hành tăng theo cấp số nhân.",
  },
  idempotency: {
    id: "idempotency",
    term: "Idempotency (Tính bất biến khi thực thi lặp lại)",
    vietnameseTitle: "Tính chất lũy kế bảo vệ dữ liệu chống trùng lặp",
    category: "system-design",
    meaning:
      "Đặc tính cho phép một yêu cầu mạng được gửi nhiều lần mà không làm thay đổi trạng thái hệ thống sau lần thành công đầu tiên. Rất quan trọng khi xử lý thanh toán, trừ tiền hoặc tạo bản ghi khi mạng chập chờn.",
    codeSnippet: {
      language: "typescript",
      code: `// Sử dụng Idempotency-Key trong Header\nconst res = await fetch("/api/tasks", {\n  method: "POST",\n  headers: { "Idempotency-Key": crypto.randomUUID() },\n  body: JSON.stringify(taskData)\n})`,
      caption: "Gửi yêu cầu an toàn kèm Idempotency-Key",
    },
  },
  "optimistic-concurrency": {
    id: "optimistic-concurrency",
    term: "Optimistic Concurrency Control (OCC)",
    vietnameseTitle: "Kiểm soát đồng thời lạc quan dựa trên phiên bản",
    category: "system-design",
    meaning:
      "Thay vì khóa hàng trong database (Pessimistic Locking), hệ thống gán một số version hoặc ETag cho mỗi bản ghi. Khi ghi đè, câu lệnh SQL kiểm tra WHERE version = expectedVersion. Nếu version đã bị người khác tăng lên, server từ chối và yêu cầu client nạp lại dữ liệu.",
    codeSnippet: {
      language: "sql",
      code: `UPDATE tasks\nSET title = 'Mới', version = version + 1\nWHERE id = 'task-1' AND version = 2;`,
      caption: "Atomic check-and-set trong SQL",
    },
  },
  "zero-downtime-migration": {
    id: "zero-downtime-migration",
    term: "Expand & Contract Migration (Parallel Run)",
    vietnameseTitle: "Nâng cấp cơ sở dữ liệu không gián đoạn dịch vụ",
    category: "system-design",
    meaning:
      "Kỹ thuật 4 bước để sửa hoặc đổi tên cột/bảng lớn: 1. Expand: Thêm cột mới nullable. 2. Dual Write: Ứng dụng ghi song song cả cột cũ và mới. 3. Backfill: Chạy worker chạy ngầm copy dữ liệu cũ sang mới. 4. Contract: Chuyển code đọc sang cột mới, sau đó xóa an toàn cột cũ.",
  },
  "cache-aside": {
    id: "cache-aside",
    term: "Cache-Aside Pattern (Lazy Loading)",
    vietnameseTitle: "Mô hình bộ nhớ đệm đứng cạnh",
    category: "system-design",
    meaning:
      "Ứng dụng chủ động đọc từ Redis trước; nếu Cache Miss thì truy vấn PostgreSQL, sau đó ghi kết quả vào Redis kèm TTL. Khi dữ liệu bị thay đổi, ứng dụng xóa khóa tương ứng trong Redis (Cache Invalidation).",
    codeSnippet: {
      language: "typescript",
      code: `async function getCachedTask(id: string) {\n  const cached = await redis.get(\`task:\${id}\`)\n  if (cached) return JSON.parse(cached)\n  const task = await prisma.task.findUnique({ where: { id } })\n  if (task) await redis.set(\`task:\${id}\`, JSON.stringify(task), "EX", 300)\n  return task\n}`,
      caption: "Triển khai Cache-Aside với Redis và Prisma",
    },
  },
  "cache-stampede": {
    id: "cache-stampede",
    term: "Cache Stampede & Thundering Herd",
    vietnameseTitle: "Sự cố sụp đổ đồng loạt khi hết hạn bộ nhớ đệm",
    category: "system-design",
    meaning:
      "Hiện tượng khi một khóa cache phổ biến (hot key) đột ngột hết hạn, hàng nghìn request đồng thời ập thẳng vào database gốc gây cạn kiệt connection pool và sập hệ thống. Khắc phục bằng Mutex Lock (chỉ 1 tiến trình được phép tải lại DB) hoặc Probabilistic Early Expiration (XFetch).",
  },
  "outbox-pattern": {
    id: "outbox-pattern",
    term: "Transactional Outbox Pattern",
    vietnameseTitle: "Mô hình Hộp thư gửi đi trong Giao dịch",
    category: "system-design",
    meaning:
      "Đảm bảo tính nhất quán cuối cùng giữa Database và Message Queue/Event Bus. Bản ghi nghiệp vụ và sự kiện gửi đi được lưu chung trong một Database Transaction duy nhất vào bảng 'outbox_events'. Một tiến trình relay riêng đọc bảng này và bắn vào Kafka/RabbitMQ.",
    tradeOffs:
      "Tránh triệt để lỗi ghi DB thành công nhưng publish message thất bại, nhưng làm tăng độ trễ gửi tin một vài mili-giây.",
  },
  "multi-tenant-rls": {
    id: "multi-tenant-rls",
    term: "Multi-tenant Row-Level Security (RLS)",
    vietnameseTitle: "Bảo mật phân lập dữ liệu đa tổ chức ở cấp độ dòng",
    category: "system-design",
    meaning:
      "Tính năng của PostgreSQL cho phép áp đặt chính sách bảo mật tự động: mọi câu lệnh SELECT/UPDATE/DELETE đều tự động bị giới hạn WHERE organization_id = current_setting('app.current_org_id'), ngăn chặn tuyệt đối lỗi rò rỉ dữ liệu chéo tổ chức.",
  },
  "strangler-fig": {
    id: "strangler-fig",
    term: "Strangler Fig Pattern",
    vietnameseTitle: "Mô hình Cây đa bóp cổ trong Tái cấu trúc Hệ thống",
    category: "system-design",
    meaning:
      "Chiến lược thay thế từng phần một hệ thống cũ (Monolith) bằng hệ thống mới (Modular/Microservices) thông qua một Reverse Proxy/API Gateway định tuyến từng endpoint, thay vì đập đi xây lại toàn bộ (Big Bang Rewrite).",
  },

  // === DESIGN SYSTEM TERMS ===
  "hsl-oklch": {
    id: "hsl-oklch",
    term: "OKLCH vs HSL Color Space",
    vietnameseTitle: "Không gian màu đồng nhất tri giác OKLCH và HSL",
    category: "design-system",
    meaning:
      "HSL không đồng nhất về độ sáng cảm nhận (vàng trông sáng chói hơn xanh ở cùng Lightness 50%). OKLCH (Lightness, Chroma, Hue) đồng nhất tri giác người nhìn, cho phép tính toán độ tương phản và xây dựng theme Light/Dark với màu sắc hài hòa tuyệt đối.",
    codeSnippet: {
      language: "css",
      code: `:root {\n  /* OKLCH: Độ sáng cảm nhận (L 0-1), Độ rực (C), Góc sắc thái (H 0-360) */\n  --brand-primary: oklch(0.65 0.24 250);\n  --brand-surface: oklch(0.98 0.01 250);\n  --brand-text: oklch(0.2 0.02 250);\n}`,
      caption: "Khai báo biến màu hiện đại bằng OKLCH",
    },
  },
  "color-contrast": {
    id: "color-contrast",
    term: "WCAG 2.2 Color Contrast Ratios",
    vietnameseTitle: "Tỷ lệ tương phản màu sắc theo chuẩn tiếp cận quốc tế",
    category: "design-system",
    meaning:
      "Tỷ lệ chênh lệch độ sáng tương đối giữa màu chữ và màu nền. Chuẩn WCAG 2.2 AA quy định tối thiểu 4.5:1 cho văn bản thông thường và 3:1 cho văn bản kích thước lớn (>=18pt hoặc >=14pt bold) và các viền điều khiển tương tác (input border, focus ring).",
  },
  "typography-scale": {
    id: "typography-scale",
    term: "Modular Typography Scale & Line-height",
    vietnameseTitle: "Thang tỷ lệ chữ hình học và Chiều cao dòng chuẩn UX",
    category: "design-system",
    meaning:
      "Tập hợp kích thước chữ tăng tiến theo một tỉ số nhân toán học cố định (như Major Second 1.125 hoặc Minor Third 1.2). Đi kèm quy tắc line-height: Tiêu đề dùng line-height ngắn (1.1 - 1.25) để không rời rạc, văn bản dài dùng line-height thoáng (1.5 - 1.6) để mắt không nhảy nhầm dòng.",
  },
  "spacing-grid": {
    id: "spacing-grid",
    term: "4px / 8px Spacing Grid",
    vietnameseTitle: "Lưới khoảng cách chuẩn 4px và 8px",
    category: "design-system",
    meaning:
      "Toàn bộ padding, margin, gap đều là bội số của 4 hoặc 8 (4, 8, 12, 16, 24, 32, 48px). Tạo nhịp điệu thị giác nhất quán trên toàn bộ ứng dụng và loại bỏ hoàn toàn các con số pixel lẻ ngẫu hứng.",
  },
  "primitive-semantic-tokens": {
    id: "primitive-semantic-tokens",
    term: "Primitive vs Semantic vs Component Tokens",
    vietnameseTitle: "Kiến trúc 3 tầng Design Token",
    category: "design-system",
    meaning:
      "1. Primitive Tokens: Màu vật lý cơ sở (blue.500, gray.100). 2. Semantic Tokens: Ý nghĩa ngữ nghĩa trong giao diện (color.action.primary, surface.muted). 3. Component Tokens: Áp dụng riêng cho thành phần cụ thể (button.primary.bg). Quy tắc: Không hardcode màu vật lý trực tiếp trong component!",
    codeSnippet: {
      language: "css",
      code: `/* Primitive -> Semantic -> Component */\n:root {\n  --color-teal-600: #0d9488; /* Primitive */\n  --action-primary: var(--color-teal-600); /* Semantic */\n  --button-bg-hover: var(--action-primary); /* Component */\n}`,
      caption: "Luồng phân giải Design Token nhiều tầng",
    },
  },
  "theme-hydration-mismatch": {
    id: "theme-hydration-mismatch",
    term: "SSR Theme Hydration Mismatch & Flash",
    vietnameseTitle: "Lỗi xung đột theme khi đồng bộ giữa Server và Client",
    category: "design-system",
    meaning:
      "Xảy ra khi Server render theme mặc định (Light) nhưng Client có localStorage lưu theme Tối (Dark), gây hiện tượng chớp nháy giao diện và lỗi Hydration Error của React. Khắc phục bằng inline script đồng bộ theme class trước khi tải HTML hoặc dùng next-themes.",
  },
  "atomic-design": {
    id: "atomic-design",
    term: "Atomic Design Methodology",
    vietnameseTitle: "Phương pháp phân cấp nguyên tử trong thiết kế giao diện",
    category: "design-system",
    meaning:
      "Mô hình phân tầng UI theo 5 cấp độ: Atoms (Nút, Input, Icon) -> Molecules (Thanh tìm kiếm gồm Input + Nút) -> Organisms (Header, Sidebar) -> Templates (Khung trang) -> Pages (Trang hoàn chỉnh với dữ liệu thật).",
  },
  "headless-ui": {
    id: "headless-ui",
    term: "Headless UI & Polymorphism (asChild)",
    vietnameseTitle: "Thành phần không giao diện và Tính đa hình",
    category: "design-system",
    meaning:
      "Headless UI (như Radix UI, Base UI) cung cấp 100% logic tương tác, trạng thái ARIA và bàn phím mà không ép buộc bất kỳ style CSS nào. Thuộc tính 'asChild' cho phép gán toàn bộ hành vi lên một thẻ HTML con tùy ý mà không tạo thêm thẻ div bao bọc thừa.",
    codeSnippet: {
      language: "tsx",
      code: `// Base UI render prop hoặc Radix asChild\n<Dialog.Trigger render={<Button variant="outline">Mở</Button>} />`,
      caption: "Ủy quyền render phần tử con trong headless component",
    },
  },
  "wcag-aria": {
    id: "wcag-aria",
    term: "WCAG 2.2 & WAI-ARIA Authoring Practices",
    vietnameseTitle: "Tiêu chuẩn khả năng tiếp cận và Quy chuẩn ARIA",
    category: "design-system",
    meaning:
      "Bộ quy tắc giúp người khuyết tật dùng screen reader hoặc bàn phím có thể sử dụng web thuận tiện. Bao gồm: nhãn accessible name rõ ràng, vai trò role đúng nghĩa, thuộc tính aria-expanded/aria-controls, phím Tab/Arrow di chuyển và phím Escape đóng modal.",
  },
  "tree-shaking": {
    id: "tree-shaking",
    term: "Tree Shaking & SideEffects Flag",
    vietnameseTitle: "Kỹ thuật loại bỏ mã nguồn thừa khi đóng gói",
    category: "design-system",
    meaning:
      "Cơ chế bundler dựa trên cấu trúc tĩnh của ES Modules (import/export) để loại bỏ các hàm, component không được sử dụng khỏi bundle cuối cùng. Yêu cầu tránh dùng export default bừa bãi và khai báo `sideEffects: false` trong package.json.",
  },
}
