# Thuật ngữ Kỹ thuật (Glossary)

Bảng thuật ngữ chuyên sâu cho System Design và Design System Architecture.

## System Design

### DNS - Domain Name System

- **Tiếng Việt:** Hệ thống phân giải tên miền

- **Định nghĩa:** Dịch tên miền có thể đọc được (như workspace.local) thành địa chỉ IP máy chủ vật lý (104.21.48.12). Bao gồm đệ quy DNS query qua Root, TLD, và Authoritative Name Servers, có cơ chế cache TTL ở OS và ISP.

- **Đánh đổi (Trade-offs):** TTL dài giúp giảm tải và tăng tốc độ truy vấn, nhưng làm chậm thời gian cập nhật khi cần chuyển giao hạ tầng hoặc failover sang IP mới.

**Code mẫu:**

*Phân giải DNS bằng Node.js dns/promises*

```typescript
import dns from "node:dns/promises"

const addresses = await dns.resolve4("google.com")
console.log("IP Addresses:", addresses)
```

### TCP 3-Way Handshake & TLS 1.3

- **Tiếng Việt:** Bắt tay kết nối mạng và Mã hóa bảo mật tầng vận chuyển

- **Định nghĩa:** TCP thiết lập kênh truyền tin cậy 3 bước (SYN, SYN-ACK, ACK). TLS 1.3 mã hóa dữ liệu đầu cuối qua 1-RTT handshake (hoặc 0-RTT resumption), trao đổi khóa bằng ECDH và xác thực chứng chỉ số X.509.

- **Đánh đổi (Trade-offs):** Mỗi bước handshake tiêu tốn 1 RTT (round-trip time) độ trễ mạng. TLS 1.3 giảm xuống 1 RTT so với 2 RTT của TLS 1.2.

**Code mẫu:**

*Kiểm tra handshake TLS 1.3 bằng curl*

```bash
curl -Iv --tlsv1.3 https://api.workspace.local
# Kiểm tra phiên bản TLS và thời gian bắt tay kết nối
```

### HTTP/2 Multiplexing & HTTP/3 QUIC

- **Tiếng Việt:** Ghép kênh truyền dữ liệu và Giao thức QUIC trên nền UDP

- **Định nghĩa:** HTTP/2 cho phép truyền đồng thời hàng trăm request/response dạng frame nhị phân trên 1 kết nối TCP duy nhất (Multiplexing). HTTP/3 thay thế TCP bằng QUIC trên nền UDP, tránh nghẽn đầu hàng (Head-of-Line Blocking) giữa các stream do mất gói ở tầng TCP; dữ liệu trong cùng một stream vẫn phải được giao đúng thứ tự.

- **Đánh đổi (Trade-offs):** HTTP/2 vẫn bị HoL blocking ở tầng TCP nếu mạng chập chờn. HTTP/3 giảm nghẽn giữa các stream nhưng chi phí CPU còn phụ thuộc triển khai QUIC, mã hóa và đặc điểm tải.

**Code mẫu:**

*Cấu hình song song HTTP/2 và HTTP/3 trong Nginx*

```nginx
server {
  listen 443 ssl http2;
  listen 443 quic reuseport;
  add_header Alt-Svc 'h3=":443"; ma=86400';
}
```

### Rendering Strategies: CSR, SSR, SSG, ISR & RSC

- **Tiếng Việt:** Chiến lược kết xuất giao diện

- **Định nghĩa:** CSR kết xuất tại trình duyệt; SSR sinh HTML động theo từng request; SSG đóng gói HTML tĩnh khi build; ISR tái tạo trang tĩnh định kỳ ngầm dưới nền; React Server Components (RSC) cho phép thành phần chạy thuần trên server, gửi payload dữ liệu gọn nhẹ không kèm mã JS client.

- **Đánh đổi (Trade-offs):** SSR tăng tải CPU server và TTFB nhưng tối ưu SEO; SSG/ISR siêu nhanh với CDN nhưng khó hiển thị dữ liệu cá nhân hóa tức thì; CSR tải trang đầu chậm nhưng chuyển trang nhanh.

**Code mẫu:**

*Cấu hình ISR và On-demand revalidation trong Next.js*

```typescript
// Next.js App Router (RSC + ISR)
export const revalidate = 60 // Tái tạo ngầm mỗi 60 giây

export default async function Page() {
  const data = await fetch("https://api/db", { next: { tags: ["posts"] } })
  return <main>{/* Render dữ liệu */}</main>
}
```

### CDN & Edge Functions

- **Tiếng Việt:** Mạng phân phối nội dung và Xử lý tính toán tại biên

- **Định nghĩa:** CDN phân tán hàng trăm máy chủ PoP gần người dùng nhất để lưu bộ nhớ đệm tài nguyên tĩnh (ảnh, css, js). Edge Functions thực thi logic kiểm tra quyền, định tuyến địa lý hoặc A/B test ngay tại node biên với độ trễ cực thấp (<20ms).

- **Đánh đổi (Trade-offs):** Edge runtime thường bị giới hạn thời gian chạy (<30s), giới hạn dung lượng RAM (<128MB) và không hỗ trợ kết nối trực tiếp đến PostgreSQL truyền thống nếu thiếu Connection Pooling.

### HTTP Cache-Control & Stale-While-Revalidate

- **Tiếng Việt:** Tiêu chuẩn bộ nhớ đệm HTTP và cơ chế dữ liệu ngầm

- **Định nghĩa:** Header Cache-Control điều phối cách trình duyệt và CDN lưu đệm. Chỉ thị 'stale-while-revalidate' cho phép trả ngay phiên bản đệm cũ cho client để giao diện phản hồi tức thì, đồng thời ngầm gửi request lên máy chủ gốc để cập nhật bản đệm mới.

**Code mẫu:**

*Header tối ưu cache CDN và trình duyệt*

```http
Cache-Control: public, max-age=3600, stale-while-revalidate=86400, s-maxage=604800
ETag: W/"123456789"
```

### SLA, SLO, SLI & Error Budget

- **Tiếng Việt:** Cam kết, Mục tiêu, Chỉ số độ tin cậy và Ngân sách lỗi

- **Định nghĩa:** SLI là chỉ số đo lường thực tế (ví dụ: tỷ lệ request thành công); SLO là mục tiêu nội bộ nhóm kỹ thuật hướng tới (ví dụ: 99.9% request dưới 200ms); SLA là cam kết pháp lý với khách hàng kèm mức đền bù; Error Budget là khoảng lỗi cho phép (100% - SLO) được dùng để đánh đổi cho tốc độ phát hành tính năng mới.

- **Đánh đổi (Trade-offs):** SLO càng nhiều số 9 (99.99% so với 99.9%) chi phí hạ tầng và vận hành tăng theo cấp số nhân.

### Idempotency (Tính lũy đẳng)

- **Tiếng Việt:** Tính lũy đẳng: lặp cùng thao tác không tạo thêm hiệu ứng lên trạng thái

- **Định nghĩa:** Đặc tính mà việc lặp lại cùng một thao tác có hiệu ứng lên trạng thái tương đương thực hiện một lần. Phản hồi hoặc log của từng lần gọi vẫn có thể khác nhau. Rất quan trọng khi xử lý thanh toán, trừ tiền hoặc tạo bản ghi khi mạng chập chờn.

**Code mẫu:**

*Gửi yêu cầu an toàn kèm Idempotency-Key*

```typescript
// Tạo idempotencyKey một lần cho thao tác logic và tái sử dụng khi retry.
// Server phải lưu key, đối chiếu payload và kết quả để chống tạo trùng.
const res = await fetch("/api/tasks", {
  method: "POST",
  headers: { "Idempotency-Key": idempotencyKey },
  body: JSON.stringify(taskData)
})
```

### Optimistic Concurrency Control (OCC)

- **Tiếng Việt:** Kiểm soát đồng thời lạc quan dựa trên phiên bản

- **Định nghĩa:** Thay vì khóa hàng trong database (Pessimistic Locking), hệ thống gán một số version hoặc ETag cho mỗi bản ghi. Khi ghi đè, câu lệnh SQL kiểm tra WHERE version = expectedVersion. Nếu version đã bị người khác tăng lên, server từ chối và yêu cầu client nạp lại dữ liệu.

**Code mẫu:**

*Atomic check-and-set trong SQL*

```sql
UPDATE tasks
SET title = 'Mới', version = version + 1
WHERE id = 'task-1' AND version = 2;
```

### Expand & Contract Migration (Parallel Run)

- **Tiếng Việt:** Nâng cấp cơ sở dữ liệu không gián đoạn dịch vụ

- **Định nghĩa:** Kỹ thuật 4 bước để sửa hoặc đổi tên cột/bảng lớn: 1. Expand: Thêm cột mới nullable. 2. Dual Write: Ứng dụng ghi song song cả cột cũ và mới. 3. Backfill: Chạy worker chạy ngầm copy dữ liệu cũ sang mới. 4. Contract: Chuyển code đọc sang cột mới, sau đó xóa an toàn cột cũ.

### Cache-Aside Pattern (Lazy Loading)

- **Tiếng Việt:** Mô hình bộ nhớ đệm đứng cạnh

- **Định nghĩa:** Ứng dụng chủ động đọc từ Redis trước; nếu Cache Miss thì truy vấn PostgreSQL, sau đó ghi kết quả vào Redis kèm TTL. Khi dữ liệu bị thay đổi, ứng dụng xóa khóa tương ứng trong Redis (Cache Invalidation).

**Code mẫu:**

*Triển khai Cache-Aside với Redis và Prisma*

```typescript
async function getCachedTask(id: string) {
  const cached = await redis.get(`task:${id}`)
  if (cached) return JSON.parse(cached)
  const task = await prisma.task.findUnique({ where: { id } })
  if (task) await redis.set(`task:${id}`, JSON.stringify(task), "EX", 300)
  return task
}
```

### Cache Stampede & Thundering Herd

- **Tiếng Việt:** Sự cố sụp đổ đồng loạt khi hết hạn bộ nhớ đệm

- **Định nghĩa:** Hiện tượng khi một khóa cache phổ biến (hot key) đột ngột hết hạn, hàng nghìn request đồng thời ập thẳng vào database gốc gây cạn kiệt connection pool và sập hệ thống. Khắc phục bằng Mutex Lock (chỉ 1 tiến trình được phép tải lại DB) hoặc Probabilistic Early Expiration (XFetch).

### Transactional Outbox Pattern

- **Tiếng Việt:** Mô hình Hộp thư gửi đi trong Giao dịch

- **Định nghĩa:** Đảm bảo tính nhất quán cuối cùng giữa Database và Message Queue/Event Bus. Bản ghi nghiệp vụ và sự kiện gửi đi được lưu chung trong một Database Transaction duy nhất vào bảng 'outbox_events'. Một tiến trình relay riêng đọc bảng này và bắn vào Kafka/RabbitMQ.

- **Đánh đổi (Trade-offs):** Tránh triệt để lỗi ghi DB thành công nhưng publish message thất bại, nhưng làm tăng độ trễ gửi tin một vài mili-giây.

### Multi-tenant Row-Level Security (RLS)

- **Tiếng Việt:** Bảo mật phân lập dữ liệu đa tổ chức ở cấp độ dòng

- **Định nghĩa:** Tính năng của PostgreSQL cho phép áp đặt chính sách bảo mật tự động: mọi câu lệnh SELECT/UPDATE/DELETE đều tự động bị giới hạn WHERE organization_id = current_setting('app.current_org_id'), giúp cách ly dữ liệu giữa các tổ chức khi policy, vai trò kết nối và tenant context được thiết lập đúng. Superuser, vai trò BYPASSRLS và chủ bảng trong một số cấu hình có thể bỏ qua RLS; không coi RLS là thay thế cho kiểm tra quyền ở ứng dụng.

### Strangler Fig Pattern

- **Tiếng Việt:** Mô hình Cây đa bóp cổ trong Tái cấu trúc Hệ thống

- **Định nghĩa:** Chiến lược thay thế từng phần một hệ thống cũ (Monolith) bằng hệ thống mới (Modular/Microservices) thông qua một Reverse Proxy/API Gateway định tuyến từng endpoint, thay vì đập đi xây lại toàn bộ (Big Bang Rewrite).

## Design System

### OKLCH vs HSL Color Space

- **Tiếng Việt:** Không gian màu đồng nhất tri giác OKLCH và HSL

- **Định nghĩa:** HSL không đồng nhất về độ sáng cảm nhận (vàng trông sáng chói hơn xanh ở cùng Lightness 50%). OKLCH (Lightness, Chroma, Hue) đồng nhất tri giác người nhìn, cho phép tính toán độ tương phản và xây dựng theme Light/Dark với độ sáng cảm nhận nhất quán hơn. Vẫn cần đo tỷ lệ tương phản của từng cặp màu và kiểm tra gamut; chỉ dùng OKLCH không tự bảo đảm WCAG.

**Code mẫu:**

*Khai báo biến màu hiện đại bằng OKLCH*

```css
:root {
  /* OKLCH: Độ sáng cảm nhận (L 0-1), Độ rực (C), Góc sắc thái (H 0-360) */
  --brand-primary: oklch(0.65 0.24 250);
  --brand-surface: oklch(0.98 0.01 250);
  --brand-text: oklch(0.2 0.02 250);
}
```

### WCAG 2.2 Color Contrast Ratios

- **Tiếng Việt:** Tỷ lệ tương phản màu sắc theo chuẩn tiếp cận quốc tế

- **Định nghĩa:** Tỷ lệ chênh lệch độ sáng tương đối giữa màu chữ và màu nền. Chuẩn WCAG 2.2 AA quy định tối thiểu 4.5:1 cho văn bản thông thường và 3:1 cho văn bản kích thước lớn (>=18pt hoặc >=14pt bold) và các viền điều khiển tương tác (input border, focus ring).

### Modular Typography Scale & Line-height

- **Tiếng Việt:** Thang tỷ lệ chữ hình học và Chiều cao dòng chuẩn UX

- **Định nghĩa:** Tập hợp kích thước chữ tăng tiến theo một tỉ số nhân toán học cố định (như Major Second 1.125 hoặc Minor Third 1.2). Đi kèm quy tắc line-height: Tiêu đề dùng line-height ngắn (1.1 - 1.25) để không rời rạc, văn bản dài dùng line-height thoáng (1.5 - 1.6) để mắt không nhảy nhầm dòng.

### 4px / 8px Spacing Grid

- **Tiếng Việt:** Lưới khoảng cách chuẩn 4px và 8px

- **Định nghĩa:** Toàn bộ padding, margin, gap đều là bội số của 4 hoặc 8 (4, 8, 12, 16, 24, 32, 48px). Tạo nhịp điệu thị giác nhất quán trên toàn bộ ứng dụng và loại bỏ hoàn toàn các con số pixel lẻ ngẫu hứng.

### Primitive vs Semantic vs Component Tokens

- **Tiếng Việt:** Kiến trúc 3 tầng Design Token

- **Định nghĩa:** 1. Primitive Tokens: Màu vật lý cơ sở (blue.500, gray.100). 2. Semantic Tokens: Ý nghĩa ngữ nghĩa trong giao diện (color.action.primary, surface.muted). 3. Component Tokens: Áp dụng riêng cho thành phần cụ thể (button.primary.bg). Quy tắc: Không hardcode màu vật lý trực tiếp trong component!

**Code mẫu:**

*Luồng phân giải Design Token nhiều tầng*

```css
/* Primitive -> Semantic -> Component */
:root {
  --color-teal-600: #0d9488; /* Primitive */
  --action-primary: var(--color-teal-600); /* Semantic */
  --button-bg-hover: var(--action-primary); /* Component */
}
```

### SSR Theme Hydration Mismatch & Flash

- **Tiếng Việt:** Lỗi xung đột theme khi đồng bộ giữa Server và Client

- **Định nghĩa:** Xảy ra khi Server render theme mặc định (Light) nhưng Client có localStorage lưu theme Tối (Dark), gây hiện tượng chớp nháy giao diện và lỗi Hydration Error của React. Khắc phục bằng inline script đồng bộ theme class trước khi tải HTML hoặc dùng next-themes.

### Atomic Design Methodology

- **Tiếng Việt:** Phương pháp phân cấp nguyên tử trong thiết kế giao diện

- **Định nghĩa:** Mô hình phân tầng UI theo 5 cấp độ: Atoms (Nút, Input, Icon) -> Molecules (Thanh tìm kiếm gồm Input + Nút) -> Organisms (Header, Sidebar) -> Templates (Khung trang) -> Pages (Trang hoàn chỉnh với dữ liệu thật).

### Headless UI & Polymorphism (asChild)

- **Tiếng Việt:** Thành phần không giao diện và Tính đa hình

- **Định nghĩa:** Headless UI (như Radix UI, Base UI) cung cấp 100% logic tương tác, trạng thái ARIA và bàn phím mà không ép buộc bất kỳ style CSS nào. Thuộc tính 'asChild' cho phép gán toàn bộ hành vi lên một thẻ HTML con tùy ý mà không tạo thêm thẻ div bao bọc thừa.

**Code mẫu:**

*Ủy quyền render phần tử con trong headless component*

```tsx
// Base UI render prop hoặc Radix asChild
<Dialog.Trigger render={<Button variant="outline">Mở</Button>} />
```

### WCAG 2.2 & WAI-ARIA Authoring Practices

- **Tiếng Việt:** Tiêu chuẩn khả năng tiếp cận và Quy chuẩn ARIA

- **Định nghĩa:** Bộ quy tắc giúp người khuyết tật dùng screen reader hoặc bàn phím có thể sử dụng web thuận tiện. Bao gồm: nhãn accessible name rõ ràng, vai trò role đúng nghĩa, thuộc tính aria-expanded/aria-controls, phím Tab/Arrow di chuyển và phím Escape đóng modal.

### Tree Shaking & SideEffects Flag

- **Tiếng Việt:** Kỹ thuật loại bỏ mã nguồn thừa khi đóng gói

- **Định nghĩa:** Cơ chế bundler dựa trên cấu trúc tĩnh của ES Modules (import/export) để loại bỏ các hàm, component không được sử dụng khỏi bundle cuối cùng. Named export lẫn default export đều có thể được tree shake nếu bundler phân tích được phụ thuộc tĩnh. Chỉ khai báo `sideEffects: false` khi các file thực sự không có side effect; cần giữ ngoại lệ cho CSS hoặc file đăng ký toàn cục để tránh bị loại nhầm.
