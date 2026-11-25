# Phần 1: Web end-to-end

Hiểu rõ vòng đời của một request qua mạng Internet, các tầng giao thức, CDN và chiến lược kết xuất.

> **Thời gian:** Tuần 1–2

## Mục tiêu

- Hiểu tường tận quá trình từ lúc gõ URL đến khi màn hình hiển thị: DNS, TCP, TLS, HTTP, CDN, reverse proxy, app server, database.
- Nắm được sự khác biệt và cơ chế nâng cấp HTTP/1.1 -> HTTP/2 (multiplexing) -> HTTP/3 (QUIC trên UDP).
- Phân biệt và chọn đúng chiến lược kết xuất: CSR, SSR, SSG, ISR, Streaming SSR và React Server Components (RSC).
- Áp dụng được cơ chế HTTP Cache: Cache-Control, ETag, và stale-while-revalidate.
- Vẽ chính xác đường đi từ client tới PostgreSQL trong kiến trúc Next.js + Better Auth của Personal Workspace.
- Đo lường TTFB và các pha của request trên môi trường thực tế.
- Phân tích và xử lý 3 sự cố kinh điển: Trang SSR chậm do waterfall truy vấn; CDN trả HTML cũ sau khi deploy; Trang cá nhân hóa bị cache công khai.
- Hoàn thành tài liệu `notes/request-lifecycle.md` phân tích toàn bộ vòng đời request của Personal Workspace.

## Vòng đời Request, Tầng mạng & Chiến lược Render

> **Thời lượng:** 3–4 giờ | **Yêu cầu:** Kiến thức cơ bản về HTTP và React

Một request bắt đầu từ việc phân giải tên miền (DNS) thành địa chỉ IP, sau đó thiết lập kết nối tin cậy qua bắt tay 3 bước TCP và mã hóa bảo mật với TLS 1.3 (thông thường 1 RTT cho bước TLS, chưa tính TCP). Request đến Edge/CDN để kiểm tra bộ nhớ đệm. Nếu cache miss, yêu cầu qua Reverse Proxy (Nginx/Cloudflare) cân bằng tải L7 tới App Server (Next.js). Tại server, React Server Component thực thi truy vấn trực tiếp vào PostgreSQL, sinh HTML stream gửi về trình duyệt kèm CSS/JS bundle để client hydrate.

### Sơ đồ Luồng Vòng đời Request (Request Lifecycle)

*Từ lúc gõ URL trình duyệt tới khi tải HTML và query Database*

```mermaid
flowchart LR
  step1["Browser & DNS Lookup (DNS (UDP 53))"]
  step2["TCP & TLS 1.3 Handshake (TCP / TLS 1.3)"]
  step3["Edge / CDN Cache Check (CDN Cache Hit/Miss)"]
  step4["Reverse Proxy & L7 Load Balancer (Nginx / Envoy)"]
  step5["Next.js App Server (RSC) (Node.js 22 / RSC)"]
  step6["PostgreSQL Database Query (Postgres (TCP 5432))"]
  step1 --> step2 --> step3 --> step4 --> step5 --> step6
```

**Chi tiết các bước:**
- **Bước 1: Browser & DNS Lookup** (DNS (UDP 53)): Trình duyệt kiểm tra DNS cache, gửi UDP query (port 53) tới DNS Resolver để lấy IP máy chủ (A / AAAA record).
- **Bước 2: TCP & TLS 1.3 Handshake** (TCP / TLS 1.3): Bắt tay TCP gồm SYN, SYN-ACK, ACK; sau đó handshake TLS 1.3 thông thường cần thêm 1 RTT (Round Trip Time). Việc tái sử dụng kết nối và session resumption có thể giảm chi phí này.
- **Bước 3: Edge / CDN Cache Check** (CDN Cache Hit/Miss): Kiểm tra bộ nhớ đệm tại máy chủ biên (Cloudflare/CloudFront). Nếu cache hit, trả kết quả từ edge; mức dưới 20ms là mục tiêu minh họa, phụ thuộc vị trí người dùng và mạng.
- **Bước 4: Reverse Proxy & L7 Load Balancer** (Nginx / Envoy): Nếu cache miss, request đi vào Nginx/Envoy để kiểm tra SSL offloading, rate limiting và điều hướng tới App Server.
- **Bước 5: Next.js App Server (RSC)** (Node.js 22 / RSC): Next.js thực thi React Server Component, chạy Better Auth để kiểm tra session cookie cùng phiên tương ứng, rồi chuẩn bị stream HTML.
- **Bước 6: PostgreSQL Database Query** (Postgres (TCP 5432)): Server gửi SQL query qua Prisma Connection Pool, nhận dữ liệu, stream HTML chunks về trình duyệt và hydrate client.

### Danh mục trọng tâm
- [ ] Chuyện gì xảy ra khi gõ một URL: DNS, TCP, TLS, HTTP, CDN, server, database, render
- [ ] HTTP/1.1, HTTP/2, HTTP/3; keep-alive, multiplexing
- [ ] Chiến lược render: CSR, SSR, SSG, ISR, streaming, React Server Components; ảnh hưởng tới server và cache
- [ ] CDN và edge: cache tĩnh, cache động, edge function, khi nào không nên chạy ở edge
- [ ] Cache HTTP: Cache-Control, ETag, stale-while-revalidate
- [ ] Proxy, reverse proxy, load balancer tầng 4 và tầng 7

### Ví dụ thực tế: Đường đi của Request trong Personal Workspace

Khi người dùng truy cập trang `/tasks` trong Personal Workspace: Trình duyệt gửi GET request kèm session cookie -> Reverse Proxy tiếp nhận -> Next.js 16 Server Component thực thi `requireUser()` kiểm tra session trong PostgreSQL qua Prisma -> Đọc danh sách tasks theo `ownerId` -> Stream HTML render về client. Các static assets (`_next/static`) được cache dài hạn tại trình duyệt với `Cache-Control: public, max-age=31536000, immutable`.

```typescript
// src/server/auth.ts (Trích xuất từ Personal Workspace)
// Xác thực session người dùng ở tầng Server Component (Zero client bundle JS)
export async function requireUser() {
  const session = await auth.api.getSession({
    headers: await headers() // Đọc cookie better-auth.session_token
  })
  if (!session?.user) {
    redirect("/sign-in")
  }
  return session.user
}
```

### Điểm cốt lõi
- DNS và TLS handshake có thể đóng góp đáng kể vào độ trễ ở lượt request đầu tiên (cold request); cần đo cùng thời gian mạng và xử lý server để xác định điểm nghẽn lớn nhất.
- HTTP/2 multiplexing cho phép ghép nhiều stream, giảm Head-of-Line blocking do xếp hàng request ở tầng HTTP/1.1; mất gói TCP vẫn có thể chặn nhiều stream.
- RSC cho phép fetch dữ liệu gần database nhất mà không làm phình bundle JavaScript tải xuống client.

### Cạm bẫy & Đánh đổi
- Lạm dụng SSR cho toàn bộ trang cá nhân hóa dẫn đến TTFB cao và nghẽn tài nguyên CPU server.
- Cache CDN trang có chứa thông tin nhạy cảm của người dùng (thiếu `private` trong Cache-Control).

## Đo lường & Lập sơ đồ Request Personal Workspace

> **Thời lượng:** 2–3 giờ

Thực hành phân tích kiến trúc dựa trên tài liệu `personal-workspace/design-architecture.md`. Xác định rõ ranh giới tin cậy (trust boundary), vị trí Reverse Proxy, ứng dụng Next.js, worker video tách rời và kho lưu trữ local S3-compatible.

### Điểm cốt lõi
- Đo lường thực tế luôn là bước đầu tiên trước khi đưa ra bất kỳ giả thuyết tối ưu hóa nào.

### Cạm bẫy & Đánh đổi
- Đo lường trên localhost có độ trễ mạng gần bằng 0 (loopback), cần giả lập network throttling (Fast 3G/Slow 4G) để thấy rõ tác động của TLS và tài nguyên nặng.

## SSR Chậm, CDN Stale & Cache Lộ Dữ Liệu

> **Thời lượng:** 2 giờ

Phân tích nguyên nhân gốc rễ (Root Cause Analysis): 1. Waterfall queries trong server components do await tuần tự -> chuyển sang `Promise.all` hoặc Suspense streaming. 2. CDN stale -> sử dụng content hashing trong tên file và Purge Cache theo tag hoặc commit hash khi deploy. 3. Cache nhầm -> bắt buộc có `Cache-Control: private, no-store` cho các trang có auth cookie.

### Điểm cốt lõi
- Không bao giờ để CDN cache bất kỳ phản hồi nào mang header `Set-Cookie` hoặc nội dung cá nhân hóa.

### Cạm bẫy & Đánh đổi
- Xóa toàn bộ cache CDN (Purge All) sau deploy có thể gây hiện tượng Thundering Herd ập thẳng vào server gốc làm sập backend.

## Bản thiết kế request-lifecycle.md

> **Thời lượng:** 2 giờ

Tài liệu bao gồm sơ đồ luồng (flowchart) các chặng của request từ Browser -> Nginx/Reverse Proxy -> Next.js (Better Auth middleware/session) -> PostgreSQL / File Storage, kèm bảng phân tích các điểm có thể áp dụng cache ở từng tầng.

### Điểm cốt lõi
- Một Senior Engineer phải vẽ được toàn vẹn bức tranh end-to-end và giải thích được chi phí thời gian ở từng nút.

## Từ vựng kỹ thuật

| Thuật ngữ | Tiếng Việt | Định nghĩa |
|---|---|---|
| **DNS - Domain Name System** | Hệ thống phân giải tên miền | Dịch tên miền có thể đọc được (như workspace.local) thành địa chỉ IP máy chủ vật lý (104.21.48.12). Bao gồm đệ quy DNS query qua Root, TLD, và Authoritative Name Servers, có cơ chế cache TTL ở OS và ISP. |
| **TCP 3-Way Handshake & TLS 1.3** | Bắt tay kết nối mạng và Mã hóa bảo mật tầng vận chuyển | TCP thiết lập kênh truyền tin cậy 3 bước (SYN, SYN-ACK, ACK). TLS 1.3 mã hóa dữ liệu đầu cuối qua 1-RTT handshake (hoặc 0-RTT resumption), trao đổi khóa bằng ECDH và xác thực chứng chỉ số X.509. |
| **HTTP/2 Multiplexing & HTTP/3 QUIC** | Ghép kênh truyền dữ liệu và Giao thức QUIC trên nền UDP | HTTP/2 cho phép truyền đồng thời hàng trăm request/response dạng frame nhị phân trên 1 kết nối TCP duy nhất (Multiplexing). HTTP/3 thay thế TCP bằng QUIC trên nền UDP, tránh nghẽn đầu hàng giữa các stream do mất gói ở tầng vận chuyển; stream bị mất dữ liệu vẫn phải chờ truyền lại. |
| **Rendering Strategies: CSR, SSR, SSG, ISR & RSC** | Chiến lược kết xuất giao diện | CSR kết xuất tại trình duyệt; SSR sinh HTML động theo từng request; SSG đóng gói HTML tĩnh khi build; ISR tái tạo trang tĩnh định kỳ ngầm dưới nền; React Server Components (RSC) cho phép thành phần chạy thuần trên server, gửi payload dữ liệu gọn nhẹ không kèm mã JS client. |
| **CDN & Edge Functions** | Mạng phân phối nội dung và Xử lý tính toán tại biên | CDN phân tán hàng trăm máy chủ PoP gần người dùng nhất để lưu bộ nhớ đệm tài nguyên tĩnh (ảnh, css, js). Edge Functions thực thi logic kiểm tra quyền, định tuyến địa lý hoặc A/B test ngay tại node biên; độ trễ dưới 20ms là mục tiêu minh họa, còn phụ thuộc mạng và thời gian xử lý. |
| **HTTP Cache-Control & Stale-While-Revalidate** | Tiêu chuẩn bộ nhớ đệm HTTP và cơ chế dữ liệu ngầm | Header Cache-Control điều phối cách trình duyệt và CDN lưu đệm. Chỉ thị 'stale-while-revalidate' cho phép trả ngay phiên bản đệm cũ cho client để giao diện phản hồi tức thì, đồng thời ngầm gửi request lên máy chủ gốc để cập nhật bản đệm mới. |

## Code mẫu

### Đo lường chi tiết các chặng mạng với Node.js

*Đo thời gian DNS lookup, TCP connect và TLS handshake qua socket events*

```typescript
import https from "node:https"
import { performance } from "node:perf_hooks"

const start = performance.now()
const req = https.get("https://personal-workspace.local", (res) => {
  res.on("data", () => {})
  res.on("end", () => console.log(`[End-to-End]: ${(performance.now() - start).toFixed(2)}ms`))
})

req.on("socket", (socket) => {
  socket.on("lookup", () => console.log(`1. DNS Lookup xong: ${(performance.now() - start).toFixed(2)}ms`))
  socket.on("connect", () => console.log(`2. TCP Handshake xong: ${(performance.now() - start).toFixed(2)}ms`))
  socket.on("secureConnect", () => console.log(`3. TLS 1.3 xong: ${(performance.now() - start).toFixed(2)}ms`))
})
```

Đoạn code ghi mốc thời gian tích lũy từ lúc bắt đầu tới các socket event. Lấy hiệu giữa hai mốc để ước lượng thời gian từng pha; khi tái sử dụng socket, một số event có thể không phát lại.

### Cấu hình Nginx hỗ trợ HTTP/2 và HTTP/3 (QUIC)

*Cấu hình reverse proxy L7 hỗ trợ ghép kênh (multiplexing) và 0-RTT qua UDP*

```nginx
server {
    listen 443 ssl http2;         # Hỗ trợ HTTP/1.1 và HTTP/2 (TCP)
    listen 443 quic reuseport;    # Hỗ trợ HTTP/3 (QUIC qua UDP)

    ssl_certificate     /etc/ssl/certs/workspace.crt;
    ssl_certificate_key /etc/ssl/private/workspace.key;
    ssl_protocols       TLSv1.2 TLSv1.3;

    # Báo cho client chuyển sang HTTP/3 ở các request tiếp theo
    add_header Alt-Svc 'h3=":443"; ma=86400';

    location / {
        proxy_pass http://localhost:3010; # Reverse proxy về Next.js
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }
}
```

Header Alt-Svc thông báo cho trình duyệt biết server hỗ trợ HTTP/3 trên cổng 443 UDP.

### Next.js 16 Streaming SSR với React Suspense

*Cách Server Component stream HTML tức thì mà không bị chặn bởi database chậm*

```tsx
import { Suspense } from "react"
import { getTasksFromDatabase } from "@/server/db"

async function SlowTaskList() {
  // Query database nặng mất 400ms
  const tasks = await getTasksFromDatabase()
  return (
    <ul className="space-y-2">
      {tasks.map((t) => <li key={t.id}>{t.title}</li>)}
    </ul>
  )
}

export default function TasksPage() {
  return (
    <main className="p-6">
      <h1 className="text-xl font-bold">Danh sách Tasks</h1>
      
      {/* Streaming SSR: Header render ngay, TaskList stream sau */}
      <Suspense fallback={<div className="animate-pulse h-24 bg-muted rounded-lg" />}>
        <SlowTaskList />
      </Suspense>
    </main>
  )
}
```

Vùng fallback cho phép gửi skeleton trước khi truy vấn hoàn tất; dữ liệu database được stream về sau qua cùng kết nối HTTP. TTFB dưới 50ms là mục tiêu minh họa, không được Suspense bảo đảm.

## Thực hành

### Bài tập thực hành
- [ ] Vẽ đường đi của một request trong personal-workspace/ từ trình duyệt tới PostgreSQL, ghi rõ từng thành phần
- [ ] Đo một trang bằng tab Network: thời gian DNS, TLS, TTFB, tải tài nguyên

### Bài toán thực tế
- [ ] Trang SSR chậm vì chờ nhiều truy vấn tuần tự
- [ ] CDN trả nội dung cũ sau khi deploy
- [ ] Trang cá nhân hóa bị cache chung cho mọi người dùng

### Sản phẩm bàn giao: Ghi chú request-lifecycle.md
Sơ đồ request của Personal Workspace và vị trí cache ở từng tầng kèm đánh đổi tương ứng.

## Kiểm tra tự đánh giá

1. Mở tab Network của trình duyệt khi tải trang Personal Workspace, phân tích Timing: Queueing, DNS Lookup, Initial Connection (TCP/TLS), TTFB và Content Download.
2. Khi nào nên dùng SSG thay vì SSR? Khi nào SSR là bắt buộc?
3. Vì sao TTFB của trang có Server Component kết nối database thường cao hơn file tĩnh được cache tại CDN? Những yếu tố nào có thể khiến phép so sánh này thay đổi?
4. Làm thế nào để áp dụng `stale-while-revalidate` an toàn cho dữ liệu bán động?
5. Kiểm tra lại xem sơ đồ đã thể hiện nhánh fallback khi database hoặc worker nền gặp sự cố chưa.

## Tài liệu tham khảo
- Nguồn: system-design-study-plan.md (## Phần 1: Web end-to-end (tuần 1–2))
- Nguồn: system-design-study-plan.md (## Phần 1: Web end-to-end (tuần 1–2) - Thực hành)
- Nguồn: system-design-study-plan.md (## Phần 1: Web end-to-end (tuần 1–2) - Bài toán thực tế)
- Nguồn: system-design-study-plan.md (## Phần 1: Web end-to-end (tuần 1–2) - Việc cần xong)

## Liên quan

- [Bài 04: HTTP & Web Security](/engineering-studio/lessons/04)
- [Bài 13: Production & DevOps Engineering](/engineering-studio/lessons/13)
- [Bài 14: Senior Frontend System Design](/engineering-studio/lessons/14)
- [Bài 36: Computer Networking Deep Dive](/engineering-studio/lessons/36)
