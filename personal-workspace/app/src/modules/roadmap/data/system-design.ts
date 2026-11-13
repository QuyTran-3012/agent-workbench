import type { RoadmapTrack } from "../types"

export const SYSTEM_DESIGN_TRACK: RoadmapTrack = {
  id: "system-design",
  title: "System Design cho Senior Full-stack",
  subtitle: "Thiết kế, giải thích và chịu trách nhiệm hệ thống từ trình duyệt tới database và hạ tầng",
  description:
    "Lộ trình 20 tuần xây dựng tư duy kiến trúc full-stack chuyên sâu: hợp đồng API, lưu trữ dữ liệu, bộ nhớ đệm, hàng đợi, bảo mật, khả năng mở rộng, vận hành và chi phí. Sử dụng chính Personal Workspace làm hệ thống thực tế đối chiếu.",
  duration: "20 tuần (11 phần + Capstone + 2 phụ lục)",
  level: "Senior Full-stack Developer",
  sourceFile: "system-design-study-plan.md",
  sections: [
    {
      id: "sd-section-1",
      trackId: "system-design",
      number: 1,
      title: "Phần 1: Web end-to-end",
      week: "Tuần 1–2",
      description: "Hiểu thấu đáo vòng đời của một request qua mạng Internet, các tầng giao thức, CDN và chiến lược kết xuất.",
      lessons: [
        {
          id: "sd-p1-theory",
          trackId: "system-design",
          sectionId: "sd-section-1",
          sectionTitle: "Phần 1: Web end-to-end",
          week: "Tuần 1–2",
          title: "Vòng đời Request, Tầng mạng & Chiến lược Render",
          type: "theory",
          estimatedDuration: "3–4 giờ",
          prerequisites: ["Kiến thức cơ bản về HTTP và React"],
          sourceReference: {
            file: "system-design-study-plan.md",
            heading: "## Phần 1: Web end-to-end (tuần 1–2)",
          },
          objectives: [
            "Hiểu tường tận quá trình từ lúc gõ URL đến khi màn hình hiển thị: DNS, TCP, TLS, HTTP, CDN, reverse proxy, app server, database.",
            "Nắm vững sự khác biệt và cơ chế nâng cấp HTTP/1.1 -> HTTP/2 (multiplexing) -> HTTP/3 (QUIC trên UDP).",
            "Phân biệt và chọn đúng chiến lược kết xuất: CSR, SSR, SSG, ISR, Streaming SSR và React Server Components (RSC).",
            "Làm chủ cơ chế HTTP Cache: Cache-Control, ETag, và stale-while-revalidate.",
          ],
          theoryOverview:
            "Một request bắt đầu từ việc phân giải tên miền (DNS) thành địa chỉ IP, sau đó thiết lập kết nối tin cậy qua bắt tay 3 bước TCP và mã hóa bảo mật với TLS 1.3 (chỉ mất 1 RTT). Request đến Edge/CDN để kiểm tra bộ nhớ đệm. Nếu cache miss, yêu cầu qua Reverse Proxy (Nginx/Cloudflare) cân bằng tải L7 tới App Server (Next.js). Tại server, React Server Component thực thi truy vấn trực tiếp vào PostgreSQL, sinh HTML stream gửi về trình duyệt kèm CSS/JS bundle để client hydrate.",
          diagram: {
            title: "Sơ đồ Luồng Vòng đời Request (Request Lifecycle)",
            subtitle: "Từ lúc gõ URL trình duyệt tới khi tải HTML và query Database",
            type: "flow",
            steps: [
              {
                step: 1,
                label: "Browser & DNS Lookup",
                detail: "Trình duyệt kiểm tra DNS cache, gửi UDP query (port 53) tới DNS Resolver để lấy IP máy chủ (A / AAAA record).",
                badge: "DNS (UDP 53)",
              },
              {
                step: 2,
                label: "TCP & TLS 1.3 Handshake",
                detail: "Bắt tay 3 bước TCP (SYN, SYN-ACK, ACK) + đàm phán mã hóa khóa TLS 1.3 chỉ mất đúng 1 RTT (Round Trip Time).",
                badge: "TCP / TLS 1.3",
              },
              {
                step: 3,
                label: "Edge / CDN Cache Check",
                detail: "Kiểm tra bộ nhớ đệm tại máy chủ biên (Cloudflare/CloudFront). Nếu cache hit -> trả về ngay < 20ms.",
                badge: "CDN Cache Hit/Miss",
              },
              {
                step: 4,
                label: "Reverse Proxy & L7 Load Balancer",
                detail: "Nếu cache miss, request đi vào Nginx/Envoy để kiểm tra SSL offloading, rate limiting và điều hướng tới App Server.",
                badge: "Nginx / Envoy",
              },
              {
                step: 5,
                label: "Next.js App Server (RSC)",
                detail: "Next.js thực thi React Server Component, chạy Better Auth xác thực session cookie HMAC và chuẩn bị stream HTML.",
                badge: "Node.js 22 / RSC",
              },
              {
                step: 6,
                label: "PostgreSQL Database Query",
                detail: "Server gửi SQL query qua Prisma Connection Pool, nhận dữ liệu, stream HTML chunks về trình duyệt và hydrate client.",
                badge: "Postgres (TCP 5432)",
              },
            ],
          },
          codeExamples: [
            {
              id: "code-perf-hooks",
              title: "Đo lường chi tiết các chặng mạng với Node.js",
              language: "typescript",
              caption: "Đo thời gian DNS lookup, TCP connect và TLS handshake qua socket events",
              explanation: "Đoạn code sử dụng socket events trong Node.js để bóc tách chính xác từng mili-giây độ trễ của DNS, TCP và TLS handshake.",
              code: `import https from "node:https"
import { performance } from "node:perf_hooks"

const start = performance.now()
const req = https.get("https://personal-workspace.local", (res) => {
  res.on("data", () => {})
  res.on("end", () => console.log(\`[End-to-End]: \${(performance.now() - start).toFixed(2)}ms\`))
})

req.on("socket", (socket) => {
  socket.on("lookup", () => console.log(\`1. DNS Lookup xong: \${(performance.now() - start).toFixed(2)}ms\`))
  socket.on("connect", () => console.log(\`2. TCP Handshake xong: \${(performance.now() - start).toFixed(2)}ms\`))
  socket.on("secureConnect", () => console.log(\`3. TLS 1.3 xong: \${(performance.now() - start).toFixed(2)}ms\`))
})`,
            },
            {
              id: "code-nginx-http3",
              title: "Cấu hình Nginx hỗ trợ HTTP/2 và HTTP/3 (QUIC)",
              language: "nginx",
              caption: "Cấu hình reverse proxy L7 hỗ trợ ghép kênh (multiplexing) và 0-RTT qua UDP",
              explanation: "Header Alt-Svc thông báo cho trình duyệt biết server hỗ trợ HTTP/3 trên cổng 443 UDP.",
              code: `server {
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
}`,
            },
            {
              id: "code-nextjs-rsc",
              title: "Next.js 16 Streaming SSR với React Suspense",
              language: "tsx",
              caption: "Cách Server Component stream HTML tức thì mà không bị chặn bởi database chậm",
              explanation: "Vùng Fallback hiển thị skeleton ngay lập tức (TTFB < 50ms), dữ liệu database nặng được stream về sau qua cùng HTTP connection.",
              code: `import { Suspense } from "react"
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
}`,
            },
          ],
          theoryChecklist: [
            { id: "sd-p1-c1", label: "Chuyện gì xảy ra khi gõ một URL: DNS, TCP, TLS, HTTP, CDN, server, database, render", type: "theory" },
            { id: "sd-p1-c2", label: "HTTP/1.1, HTTP/2, HTTP/3; keep-alive, multiplexing", type: "theory" },
            { id: "sd-p1-c3", label: "Chiến lược render: CSR, SSR, SSG, ISR, streaming, React Server Components; ảnh hưởng tới server và cache", type: "theory" },
            { id: "sd-p1-c4", label: "CDN và edge: cache tĩnh, cache động, edge function, khi nào không nên chạy ở edge", type: "theory" },
            { id: "sd-p1-c5", label: "Cache HTTP: Cache-Control, ETag, stale-while-revalidate", type: "theory" },
            { id: "sd-p1-c6", label: "Proxy, reverse proxy, load balancer tầng 4 và tầng 7", type: "theory" },
          ],
          personalWorkspaceExample: {
            title: "Đường đi của Request trong Personal Workspace",
            content:
              "Khi người dùng truy cập trang `/tasks` trong Personal Workspace: Trình duyệt gửi GET request kèm session cookie -> Reverse Proxy tiếp nhận -> Next.js 16 Server Component thực thi `requireUser()` kiểm tra session trong PostgreSQL qua Prisma -> Đọc danh sách tasks theo `ownerId` -> Stream HTML render về client. Các static assets (`_next/static`) được cache dài hạn tại trình duyệt với `Cache-Control: public, max-age=31536000, immutable`.",
            codeSnippet: {
              filename: "src/server/auth.ts (Trích xuất từ Personal Workspace)",
              language: "typescript",
              code: `// Xác thực session người dùng ở tầng Server Component (Zero client bundle JS)
export async function requireUser() {
  const session = await auth.api.getSession({
    headers: await headers() // Đọc cookie better-auth.session_token
  })
  if (!session?.user) {
    redirect("/sign-in")
  }
  return session.user
}`,
            },
          },
          keyTakeaways: [
            "DNS và TLS handshake là hai điểm nghẽn độ trễ lớn nhất ở lượt request đầu tiên (cold request).",
            "HTTP/2 multiplexing giải quyết triệt để Head-of-Line blocking tầng ứng dụng của HTTP/1.1.",
            "RSC cho phép fetch dữ liệu gần database nhất mà không làm phình bundle JavaScript tải xuống client.",
          ],
          commonPitfallsOrTradeoffs: [
            "Lạm dụng SSR cho toàn bộ trang cá nhân hóa dẫn đến TTFB cao và nghẽn tài nguyên CPU server.",
            "Cache CDN trang có chứa thông tin nhạy cảm của người dùng (thiếu `private` trong Cache-Control).",
          ],
          exercisesOrSelfCheck: [
            "Mở tab Network của trình duyệt khi tải trang Personal Workspace, phân tích Timing: Queueing, DNS Lookup, Initial Connection (TCP/TLS), TTFB và Content Download.",
            "Khi nào nên dùng SSG thay vì SSR? Khi nào SSR là bắt buộc?",
          ],
          relatedTerms: ["dns", "tcp-tls", "http2-http3", "rendering-strategies", "cdn-edge", "http-cache"],
        },
        {
          id: "sd-p1-practice",
          trackId: "system-design",
          sectionId: "sd-section-1",
          sectionTitle: "Phần 1: Web end-to-end",
          week: "Tuần 1–2",
          title: "Thực hành: Đo lường & Lập sơ đồ Request Personal Workspace",
          type: "practice",
          estimatedDuration: "2–3 giờ",
          sourceReference: {
            file: "system-design-study-plan.md",
            heading: "## Phần 1: Web end-to-end (tuần 1–2) - Thực hành",
          },
          objectives: [
            "Vẽ chính xác đường đi từ client tới PostgreSQL trong kiến trúc Next.js + Better Auth của Personal Workspace.",
            "Đo lường TTFB và các pha của request trên môi trường thực tế.",
          ],
          theoryOverview:
            "Thực hành phân tích kiến trúc dựa trên tài liệu `personal-workspace/design-architecture.md`. Xác định rõ ranh giới tin cậy (trust boundary), vị trí Reverse Proxy, ứng dụng Next.js, worker video tách rời và kho lưu trữ local S3-compatible.",
          practiceChecklist: [
            { id: "sd-p1-pr1", label: "Vẽ đường đi của một request trong personal-workspace/ từ trình duyệt tới PostgreSQL, ghi rõ từng thành phần", type: "practice" },
            { id: "sd-p1-pr2", label: "Đo một trang bằng tab Network: thời gian DNS, TLS, TTFB, tải tài nguyên", type: "practice" },
          ],
          keyTakeaways: [
            "Đo lường thực tế luôn là bước đầu tiên trước khi đưa ra bất kỳ giả thuyết tối ưu hóa nào.",
          ],
          commonPitfallsOrTradeoffs: [
            "Đo lường trên localhost có độ trễ mạng gần bằng 0 (loopback), cần giả lập network throttling (Fast 3G/Slow 4G) để thấy rõ tác động của TLS và tài nguyên nặng.",
          ],
          exercisesOrSelfCheck: [
            "Tại sao TTFB của trang có Server Component kết nối database luôn cao hơn TTFB của file tĩnh trên CDN?",
          ],
        },
        {
          id: "sd-p1-problems",
          trackId: "system-design",
          sectionId: "sd-section-1",
          sectionTitle: "Phần 1: Web end-to-end",
          week: "Tuần 1–2",
          title: "Bài toán thực tế: SSR Chậm, CDN Stale & Cache Lộ Dữ Liệu",
          type: "real-world-problem",
          estimatedDuration: "2 giờ",
          sourceReference: {
            file: "system-design-study-plan.md",
            heading: "## Phần 1: Web end-to-end (tuần 1–2) - Bài toán thực tế",
          },
          objectives: [
            "Xử lý dứt điểm 3 sự cố kinh điển: Trang SSR chậm do waterfall truy vấn; CDN trả HTML cũ sau khi deploy; Trang cá nhân hóa bị cache công khai.",
          ],
          theoryOverview:
            "Phân tích nguyên nhân gốc rễ (Root Cause Analysis): 1. Waterfall queries trong server components do await tuần tự -> chuyển sang `Promise.all` hoặc Suspense streaming. 2. CDN stale -> sử dụng content hashing trong tên file và Purge Cache theo tag hoặc commit hash khi deploy. 3. Cache nhầm -> bắt buộc có `Cache-Control: private, no-store` cho các trang có auth cookie.",
          problemsChecklist: [
            { id: "sd-p1-pb1", label: "Trang SSR chậm vì chờ nhiều truy vấn tuần tự", type: "problem" },
            { id: "sd-p1-pb2", label: "CDN trả nội dung cũ sau khi deploy", type: "problem" },
            { id: "sd-p1-pb3", label: "Trang cá nhân hóa bị cache chung cho mọi người dùng", type: "problem" },
          ],
          keyTakeaways: [
            "Không bao giờ để CDN cache bất kỳ phản hồi nào mang header `Set-Cookie` hoặc nội dung cá nhân hóa.",
          ],
          commonPitfallsOrTradeoffs: [
            "Xóa toàn bộ cache CDN (Purge All) sau deploy có thể gây hiện tượng Thundering Herd ập thẳng vào server gốc làm sập backend.",
          ],
          exercisesOrSelfCheck: [
            "Làm thế nào để áp dụng `stale-while-revalidate` an toàn cho dữ liệu bán động?",
          ],
          relatedTerms: ["http-cache", "cdn-edge"],
        },
        {
          id: "sd-p1-deliverable",
          trackId: "system-design",
          sectionId: "sd-section-1",
          sectionTitle: "Phần 1: Web end-to-end",
          week: "Tuần 1–2",
          title: "Sản phẩm bàn giao: Bản thiết kế request-lifecycle.md",
          type: "deliverable",
          estimatedDuration: "2 giờ",
          sourceReference: {
            file: "system-design-study-plan.md",
            heading: "## Phần 1: Web end-to-end (tuần 1–2) - Việc cần xong",
          },
          objectives: [
            "Hoàn thành tài liệu `notes/request-lifecycle.md` phân tích toàn bộ vòng đời request của Personal Workspace.",
          ],
          theoryOverview:
            "Tài liệu bao gồm sơ đồ luồng (flowchart) các chặng của request từ Browser -> Nginx/Reverse Proxy -> Next.js (Better Auth middleware/session) -> PostgreSQL / File Storage, kèm bảng phân tích các điểm có thể áp dụng cache ở từng tầng.",
          deliverable: {
            title: "Ghi chú request-lifecycle.md",
            description: "Sơ đồ request của Personal Workspace và vị trí cache ở từng tầng kèm đánh đổi tương ứng.",
          },
          keyTakeaways: [
            "Một Senior Engineer phải vẽ được toàn vẹn bức tranh end-to-end và giải thích được chi phí thời gian ở từng nút.",
          ],
          commonPitfallsOrTradeoffs: [],
          exercisesOrSelfCheck: [
            "Kiểm tra lại xem sơ đồ đã thể hiện nhánh fallback khi database hoặc worker nền gặp sự cố chưa.",
          ],
        },
      ],
    },
    {
      id: "sd-section-2",
      trackId: "system-design",
      number: 2,
      title: "Phần 2: Yêu cầu, ước lượng và đánh đổi",
      week: "Tuần 3",
      description: "Tách bạch yêu cầu chức năng và phi chức năng, ước lượng tài nguyên back-of-the-envelope và định nghĩa SLA/SLO.",
      lessons: [
        {
          id: "sd-p2-theory",
          trackId: "system-design",
          sectionId: "sd-section-2",
          sectionTitle: "Phần 2: Yêu cầu, ước lượng và đánh đổi",
          week: "Tuần 3",
          title: "Yêu cầu Phi chức năng, Con số Độ trễ & SLO / SLA",
          type: "theory",
          estimatedDuration: "3 giờ",
          sourceReference: {
            file: "system-design-study-plan.md",
            heading: "## Phần 2: Yêu cầu, ước lượng và đánh đổi (tuần 3)",
          },
          objectives: [
            "Biết cách tách yêu cầu chức năng (FR) và phi chức năng (NFR) trước khi vẽ bất kỳ thành phần nào.",
            "Nằm lòng các con số độ trễ vật lý: L1 cache (0.5ns), RAM (100ns), SSD (100μs), Datacenter round-trip (0.5ms), Vòng quanh trái đất (150ms).",
            "Công thức tính QPS đọc/ghi, dung lượng lưu trữ 5 năm, băng thông mạng và chi phí sơ bộ.",
            "Hiểu sâu về SLA/SLO/SLI, Error Budget và phân bố độ trễ p50/p95/p99.",
          ],
          theoryOverview:
            "Không có hệ thống nào vừa 'siêu nhanh, luôn sẵn sàng tuyệt đối, dữ liệu nhất quán 100% mà chi phí lại rẻ'. Thiết kế hệ thống là nghệ thuật quản lý sự đánh đổi. Ta phải lượng hóa yêu cầu bằng con số: Đọc 10.000 QPS, Ghi 500 QPS, lưu trữ 2TB/năm. Từ đó tính ra cần bao nhiêu server, dung lượng RAM cho cache và băng thông mạng.",
          diagram: {
            title: "Sơ đồ Quy trình Ước lượng Back-of-the-Envelope",
            subtitle: "Từ quy mô người dùng (DAU/MAU) suy ra QPS, Băng thông, Dung lượng đĩa và RAM Cache",
            type: "architecture",
            steps: [
              {
                step: 1,
                label: "DAU & Tần suất sử dụng",
                detail: "Ví dụ: 10M MAU -> ~2M DAU. Mỗi người dùng thực hiện trung bình 20 lượt xem (đọc) và 5 thao tác tạo mới (ghi)/ngày.",
                badge: "Traffic Input",
              },
              {
                step: 2,
                label: "QPS Đọc & Ghi (Trung bình & Peak)",
                detail: "QPS đọc trung bình = (2M * 20)/86.400s ≈ 463 QPS. Peak QPS (hệ số x3) = ~1.390 QPS. QPS ghi trung bình ≈ 116 QPS.",
                badge: "QPS Calculator",
              },
              {
                step: 3,
                label: "Băng thông Mạng Ingress & Egress",
                detail: "Payload trung bình 2KB -> Băng thông Ingress = 463 * 2KB ≈ 926 KB/s (~1 MB/s). Egress tải ảnh/video tính riêng.",
                badge: "Network Bandwidth",
              },
              {
                step: 4,
                label: "Dung lượng Lưu trữ 5 năm",
                detail: "Ghi 116 req/s * 1KB * 86.400s ≈ 10 GB/ngày -> 5 năm = ~18.25 TB (thêm 20% cho index + replication x3 = ~65 TB).",
                badge: "Disk Storage",
              },
              {
                step: 5,
                label: "Dung lượng RAM cho Cache (Pareto)",
                detail: "Quy tắc 80/20: 20% dữ liệu nóng tạo ra 80% lưu lượng -> Cần lưu 20% lượng đọc ngày trong RAM Redis (khoảng 8–16 GB RAM).",
                badge: "Redis Memory",
              },
            ],
          },
          codeExamples: [
            {
              id: "code-estimation-calc",
              title: "Hàm tính toán nhanh tài nguyên hệ thống (TypeScript Back-of-Envelope)",
              language: "typescript",
              caption: "Công thức tự động hóa tính QPS, Băng thông và Dung lượng đĩa 5 năm",
              explanation: "Sử dụng hàm này để kiểm tra chéo các giả định trong các bài toán System Design quy mô lớn.",
              code: `export function estimateSystemScale(params: {
  dau: number
  readsPerDay: number
  writesPerDay: number
  readPayloadKb: number
  writePayloadKb: number
}) {
  const SECONDS_PER_DAY = 86400
  const avgReadQps = Math.round((params.dau * params.readsPerDay) / SECONDS_PER_DAY)
  const peakReadQps = avgReadQps * 3 // Hệ số cao điểm x3
  const avgWriteQps = Math.round((params.dau * params.writesPerDay) / SECONDS_PER_DAY)

  const ingressMbPerSec = (avgReadQps * params.readPayloadKb) / 1024
  const dailyStorageGb = (params.dau * params.writesPerDay * params.writePayloadKb) / (1024 * 1024)
  const fiveYearStorageTb = (dailyStorageGb * 365 * 5) / 1024

  return {
    avgReadQps,
    peakReadQps,
    avgWriteQps,
    ingressMbPerSec: ingressMbPerSec.toFixed(2) + " MB/s",
    dailyStorageGb: dailyStorageGb.toFixed(2) + " GB/ngày",
    fiveYearStorageTb: fiveYearStorageTb.toFixed(2) + " TB (chưa tính replication)",
    recommendedRedisRamGb: (dailyStorageGb * 0.2).toFixed(1) + " GB",
  }
}

// Chạy thử với 2 triệu active users mỗi ngày
console.log(estimateSystemScale({
  dau: 2_000_000,
  readsPerDay: 20,
  writesPerDay: 5,
  readPayloadKb: 2,
  writePayloadKb: 1
}))`,
            },
          ],
          theoryChecklist: [
            { id: "sd-p2-c1", label: "Tách yêu cầu chức năng và phi chức năng trước khi vẽ", type: "theory" },
            { id: "sd-p2-c2", label: "Các con số độ trễ cần nhớ (RAM, SSD, mạng trong datacenter, giữa các vùng); ghi nguồn khi chép", type: "theory" },
            { id: "sd-p2-c3", label: "Ước lượng QPS đọc/ghi, dung lượng lưu trữ, băng thông từ số người dùng", type: "theory" },
            { id: "sd-p2-c4", label: "Availability (số 9), SLA/SLO/SLI, error budget; latency p50/p95/p99", type: "theory" },
            { id: "sd-p2-c5", label: "Ước lượng chi phí hạ tầng ở mức thô", type: "theory" },
            { id: "sd-p2-c6", label: "Cách trình bày đánh đổi: phương án, tiêu chí, lựa chọn, cái giá phải trả", type: "theory" },
          ],
          personalWorkspaceExample: {
            title: "SLO trong Personal Workspace",
            content:
              "Với Personal Workspace: Luồng đăng nhập yêu cầu SLO availability 99.9%, p95 latency < 300ms. Luồng mở danh sách Tasks yêu cầu availability 99.95%, p95 latency < 150ms. Khi database bị khóa hoặc query chậm vượt quá p95, Error Budget bị hao hụt và cảnh báo phải kích hoạt.",
          },
          keyTakeaways: [
            "Độ trễ trung bình (p50) che giấu trải nghiệm tồi tệ của khách hàng; Senior Engineer luôn nhìn vào p95 và p99.",
            "Sai số 1 bậc (order of magnitude) trong ước lượng dung lượng sẽ dẫn đến chọn sai kiến trúc (ví dụ: dùng Redis lưu dữ liệu 50TB thay vì S3).",
          ],
          commonPitfallsOrTradeoffs: [
            "Cố gắng đạt 99.999% availability cho một hệ thống nội bộ chỉ phục vụ giờ hành chính, gây lãng phí ngân sách khổng lồ.",
          ],
          exercisesOrSelfCheck: [
            "Hệ thống có 10 triệu người dùng hoạt động hàng tháng (MAU), trung bình mỗi người tạo 5 thao tác/ngày. Hãy tính QPS trung bình và Peak QPS (hệ số x3).",
          ],
          relatedTerms: ["sla-slo-sli"],
        },
        {
          id: "sd-p2-practice-deliverable",
          trackId: "system-design",
          sectionId: "sd-section-2",
          sectionTitle: "Phần 2: Yêu cầu, ước lượng và đánh đổi",
          week: "Tuần 3",
          title: "Thực hành & Bàn giao: Bảng ước lượng 10M MAU & SLO Personal Workspace",
          type: "deliverable",
          estimatedDuration: "3 giờ",
          sourceReference: {
            file: "system-design-study-plan.md",
            heading: "## Phần 2: Yêu cầu, ước lượng và đánh đổi (tuần 3) - Việc cần xong",
          },
          objectives: [
            "Xây dựng bảng ước lượng tài nguyên chi tiết cho ứng dụng quy mô 10 triệu active users.",
            "Viết tài liệu SLO chuẩn cho 2 luồng cốt lõi của Personal Workspace.",
          ],
          theoryOverview:
            "Lập bảng tính chi tiết: QPS đọc, QPS ghi, Băng thông Ingress/Egress, Dung lượng lưu trữ 5 năm (kèm hệ số dự phòng 20% index + replication x3) và chi phí cloud ước tính.",
          deliverable: {
            title: "Bảng ước lượng tài nguyên và tài liệu SLO",
            description: "Bảng tính chi tiết có trích dẫn nguồn số liệu hoặc đánh dấu rõ ràng các giả định ước tính.",
          },
          keyTakeaways: [
            "Mọi con số trong bài phỏng vấn System Design phải được tính toán từ các giả định rõ ràng, không được đoán mò ngẫu hứng.",
          ],
          commonPitfallsOrTradeoffs: [],
          exercisesOrSelfCheck: [
            "Nếu người dùng tải lên ảnh trung bình 2MB, băng thông mạng hàng tháng là bao nhiêu GB?",
          ],
        },
      ],
    },
    {
      id: "sd-section-3",
      trackId: "system-design",
      number: 3,
      title: "Phần 3: API và hợp đồng frontend–backend",
      week: "Tuần 4–5",
      description: "Thiết kế hợp đồng giao tiếp chuẩn xác, idempotency key, concurrency control và đồng bộ realtime.",
      lessons: [
        {
          id: "sd-p3-theory",
          trackId: "system-design",
          sectionId: "sd-section-3",
          sectionTitle: "Phần 3: API và hợp đồng frontend–backend",
          week: "Tuần 4–5",
          title: "Thiết kế API: REST, GraphQL, gRPC, Idempotency & Concurrency",
          type: "theory",
          estimatedDuration: "4 giờ",
          sourceReference: {
            file: "system-design-study-plan.md",
            heading: "## Phần 3: API và hợp đồng frontend–backend (tuần 4–5)",
          },
          objectives: [
            "So sánh và chọn lựa chính xác giữa REST, GraphQL, gRPC và tRPC theo bối cảnh bài toán.",
            "Thiết kế tài nguyên, phân trang Cursor-based vs Offset-based.",
            "Cơ chế Idempotency Key bảo vệ các thao tác ghi khỏi bị thực thi lặp lại.",
            "Optimistic Concurrency Control bằng Version/ETag chống xung đột ghi đè dữ liệu (Lost Update).",
            "Contract-first development: OpenAPI specification, tự động sinh type cho client.",
            "Giao thức Realtime: WebSocket, Server-Sent Events (SSE), Long Polling.",
          ],
          theoryOverview:
            "Hợp đồng API là ranh giới bất biến giữa các hệ thống. Trong kiến trúc phân tán, mạng không bao giờ đáng tin cậy: client có thể gửi lại request nhiều lần do timeout. Nếu API không idempotent, người dùng sẽ bị trừ tiền hai lần hoặc tạo task trùng. Phân trang bằng offset sẽ bị sót hoặc lặp bản ghi khi có dữ liệu mới chèn vào; Cursor-based pagination giải quyết triệt để vấn đề này.",
          diagram: {
            title: "Sơ đồ Luồng Xử lý Idempotency & Optimistic Concurrency Control (OCC)",
            subtitle: "Chống duplicate request khi mạng retry và chống ghi đè dữ liệu (Lost Update)",
            type: "flow",
            steps: [
              {
                step: 1,
                label: "Client gửi Request có Key & Version",
                detail: "Request kèm header Idempotency-Key: uuid-v4 và payload chứa current version = 3.",
                badge: "HTTP Headers",
              },
              {
                step: 2,
                label: "Redis Distributed Lock",
                detail: "Server gọi Redis SETNX với key 'idemp:{uuid}'. Nếu đang xử lý -> Trả 409 Conflict. Nếu đã hoàn thành -> Replay kết quả cũ.",
                badge: "Redis SETNX",
              },
              {
                step: 3,
                label: "Database Version Check (OCC)",
                detail: "Thực thi UPDATE tasks SET status='running', version = version + 1 WHERE id=123 AND version=3.",
                badge: "Optimistic Lock",
              },
              {
                step: 4,
                label: "Xác thực Số hàng Cập nhật",
                detail: "Nếu rows_affected == 1 -> Thành công! Nếu rows_affected == 0 -> Có người đã sửa trước đó, rollback và trả 412 Precondition Failed.",
                badge: "Atomic Check",
              },
              {
                step: 5,
                label: "Lưu Cache Response & Hoàn tất",
                detail: "Commit dữ liệu vào Postgres, cache response vào Redis trong 24h và trả kết quả cho client an toàn.",
                badge: "200 OK",
              },
            ],
          },
          codeExamples: [
            {
              id: "code-idempotency",
              title: "Middleware xử lý Idempotency Key an toàn với Redis",
              language: "typescript",
              caption: "Pattern Idempotency chuẩn công nghiệp bảo vệ thao tác thanh toán / tạo dữ liệu",
              explanation: "Sử dụng Redis SETNX (Set if Not Exists) với thời gian khóa (Lock TTL 120s) và lưu kết quả Replay (24h).",
              code: `import { NextResponse } from "next/server"

export async function withIdempotency(req: Request, handler: () => Promise<Response>) {
  const key = req.headers.get("Idempotency-Key")
  if (!key) return NextResponse.json({ error: "Missing Idempotency-Key" }, { status: 400 })

  const lockKey = \`idemp:lock:\${key}\`
  const resultKey = \`idemp:res:\${key}\`

  // 1. Kiểm tra xem request này đã từng thành công chưa (Replay)
  const cached = await redis.get(resultKey)
  if (cached) {
    return NextResponse.json(JSON.parse(cached), { headers: { "X-Cache-Replay": "true" } })
  }

  // 2. Thử chiếm khóa phân tán (Distributed Lock) để chống concurrent request
  const acquired = await redis.set(lockKey, "1", "NX", "EX", 60)
  if (!acquired) {
    return NextResponse.json({ error: "Yêu cầu đang được xử lý, vui lòng không nhấn nhiều lần" }, { status: 409 })
  }

  try {
    const res = await handler()
    const data = await res.json()
    // 3. Lưu kết quả trong 24h để client retry an toàn
    await redis.set(resultKey, JSON.stringify(data), "EX", 86400)
    return NextResponse.json(data)
  } finally {
    await redis.del(lockKey)
  }
}`,
            },
            {
              id: "code-occ-sql",
              title: "Optimistic Concurrency Control (OCC) với Prisma / SQL",
              language: "typescript",
              caption: "Chống mất dữ liệu (Lost Update) khi 2 người cùng sửa một bản ghi",
              explanation: "Thực hiện update có điều kiện phiên bản (WHERE version = expectedVersion). Nếu không khớp chứng tỏ bản ghi đã bị thay đổi.",
              code: `export async function claimTaskWithOCC(taskId: string, expectedVersion: number, workerId: string) {
  // Update nguyên tử: chỉ cập nhật nếu version trong database vẫn khớp với client
  const updated = await prisma.task.updateMany({
    where: {
      id: taskId,
      version: expectedVersion, // Điều kiện khóa lạc quan
    },
    data: {
      status: "in_progress",
      claimedBy: workerId,
      version: { increment: 1 }, // Tự động tăng version
    },
  })

  if (updated.count === 0) {
    throw new Error("Xung đột phiên bản: Task đã được người khác nhận hoặc chỉnh sửa!")
  }

  return { success: true }
}`,
            },
          ],
          theoryChecklist: [
            { id: "sd-p3-c1", label: "REST, GraphQL, gRPC, tRPC: ưu nhược, khi nào chọn cái nào", type: "theory" },
            { id: "sd-p3-c2", label: "Thiết kế tài nguyên, phân trang (offset, cursor), lọc, sắp xếp", type: "theory" },
            { id: "sd-p3-c3", label: "Định dạng lỗi thống nhất, mã HTTP đúng nghĩa", type: "theory" },
            { id: "sd-p3-c4", label: "Idempotency key, retry an toàn, optimistic concurrency (version, ETag)", type: "theory" },
            { id: "sd-p3-c5", label: "Versioning API và tương thích ngược", type: "theory" },
            { id: "sd-p3-c6", label: "Contract-first: OpenAPI/schema, sinh type cho client, validate ở ranh giới tin cậy", type: "theory" },
            { id: "sd-p3-c7", label: "Backend for Frontend (BFF), API gateway", type: "theory" },
            { id: "sd-p3-c8", label: "Realtime: WebSocket, SSE, long polling; khi nào dùng cái nào", type: "theory" },
          ],
          personalWorkspaceExample: {
            title: "Claim Task có Kiểm tra Version trong Personal Workspace",
            content:
              "Trong API Tasks của Personal Workspace (`src/modules/tasks/`): Khi một agent (Antigravity, Codex) claim một task, câu lệnh cập nhật kiểm tra `version = expectedVersion`. Nếu hai agent cùng claim một task, transaction của người thứ hai sẽ thất bại do version đã tăng lên, bảo đảm không bao giờ có 2 agent cùng thực thi một ticket.",
          },
          keyTakeaways: [
            "Offset pagination `OFFSET 1000000` khiến database phải quét qua 1 triệu dòng trước khi lấy dữ liệu; Cursor pagination dùng index nhảy thẳng tới vị trí cần đọc.",
            "Luôn phân biệt lỗi tạm thời (503, 429 -> có thể retry có backoff) và lỗi vĩnh viễn (400, 403, 422 -> tuyệt đối không retry).",
          ],
          commonPitfallsOrTradeoffs: [
            "GraphQL giải quyết over-fetching cho mobile nhưng khiến việc cache ở CDN tầng HTTP trở nên cực kỳ khó khăn do toàn bộ dùng POST.",
          ],
          exercisesOrSelfCheck: [
            "Hãy viết cấu trúc một bảng `idempotency_keys` trong PostgreSQL: gồm các cột nào, lưu trạng thái gì và TTL bao lâu?",
          ],
          relatedTerms: ["idempotency", "optimistic-concurrency"],
        },
        {
          id: "sd-p3-practice-deliverable",
          trackId: "system-design",
          sectionId: "sd-section-3",
          sectionTitle: "Phần 3: API và hợp đồng frontend–backend",
          week: "Tuần 4–5",
          title: "Thực hành & Bàn giao: OpenAPI Contract & Test Chống Ghi Đè Trùng",
          type: "deliverable",
          estimatedDuration: "3 giờ",
          sourceReference: {
            file: "system-design-study-plan.md",
            heading: "## Phần 3: API và hợp đồng frontend–backend (tuần 4–5) - Việc cần xong",
          },
          objectives: [
            "Viết bản hợp đồng OpenAPI 3.1 hoàn chỉnh cho một module nghiệp vụ.",
            "Viết test case tự động giả lập gửi trùng request và kiểm tra xử lý xung đột đồng thời.",
          ],
          theoryOverview:
            "Thực hiện theo tiêu chuẩn OpenAPI, sinh ra TypeScript interfaces cho frontend, tích hợp middleware kiểm tra Idempotency-Key và xử lý mã lỗi HTTP 409 Conflict.",
          deliverable: {
            title: "API có hợp đồng OpenAPI, type sinh tự động, idempotency và xử lý xung đột ghi",
            description: "Mã nguồn và test suite chứng minh chống duplicate request khi mạng chập chờn.",
          },
          keyTakeaways: [
            "Contract-first giúp frontend và backend có thể phát triển song song bằng mock server ngay từ ngày đầu tiên.",
          ],
          commonPitfallsOrTradeoffs: [],
          exercisesOrSelfCheck: [
            "Tại sao nên dùng UUIDv7 thay vì UUIDv4 làm khóa phân trang cursor?",
          ],
        },
      ],
    },
    {
      id: "sd-section-4",
      trackId: "system-design",
      number: 4,
      title: "Phần 4: Dữ liệu",
      week: "Tuần 6–8",
      description: "Mô hình hóa dữ liệu quan hệ và NoSQL, indexing, transaction isolation, replication, sharding và migration không downtime.",
      lessons: [
        {
          id: "sd-p4-theory",
          trackId: "system-design",
          sectionId: "sd-section-4",
          sectionTitle: "Phần 4: Dữ liệu",
          week: "Tuần 6–8",
          title: "Kỹ nghệ Dữ liệu: SQL vs NoSQL, Index, Sharding, CAP & Zero-Downtime Migration",
          type: "theory",
          estimatedDuration: "5 giờ",
          sourceReference: {
            file: "system-design-study-plan.md",
            heading: "## Phần 4: Dữ liệu (tuần 6–8)",
          },
          objectives: [
            "Hiểu sâu về B-Tree Index, Composite Index, Partial Index và cách đọc `EXPLAIN (ANALYZE, BUFFERS)`.",
            "Nắm vững các mức cô lập giao dịch (Read Committed, Repeatable Read, Serializable) và các hiện tượng Dirty Read, Non-repeatable Read, Phantom Read.",
            "Replication: Leader-Follower, Replication Lag và giải pháp Read-Your-Writes.",
            "Sharding: Sharding theo Range, Hash và Consistent Hashing.",
            "Định lý CAP và PACELC trong hệ thống lưu trữ phân tán.",
            "Kế hoạch Migration Expand & Contract không dừng dịch vụ.",
          ],
          theoryOverview:
            "Database là trái tim của hệ thống và là thành phần khó mở rộng ngang nhất (stateful). Một index sai có thể biến một truy vấn vài mili-giây thành Full Table Scan làm nghẽn toàn bộ I/O ổ đĩa. Khi hệ thống lớn, ta tách đọc ra các Read Replicas, nhưng phải đối mặt với Replication Lag (người dùng vừa cập nhật xong nhưng F5 lại thấy dữ liệu cũ). Khi một bảng đạt hàng chục triệu bản ghi, ta phải partition hoặc shard theo khóa phân tán.",
          theoryChecklist: [
            { id: "sd-p4-c1", label: "Mô hình hóa dữ liệu SQL: chuẩn hóa, khi nào phi chuẩn hóa", type: "theory" },
            { id: "sd-p4-c2", label: "Index, đọc EXPLAIN, transaction, mức cô lập, khóa", type: "theory" },
            { id: "sd-p4-c3", label: "NoSQL: key-value, document, wide-column, graph; khi nào chọn thay cho SQL", type: "theory" },
            { id: "sd-p4-c4", label: "Replication: leader-follower, multi-leader, độ trễ replication, read-your-writes", type: "theory" },
            { id: "sd-p4-c5", label: "Partitioning/sharding: theo khóa, theo hash, consistent hashing, điểm nóng", type: "theory" },
            { id: "sd-p4-c6", label: "CAP, PACELC, các mức nhất quán (strong, eventual, causal)", type: "theory" },
            { id: "sd-p4-c7", label: "Migration schema không downtime: expand/contract, backfill", type: "theory" },
            { id: "sd-p4-c8", label: "Object storage cho file, ảnh, video; URL ký sẵn", type: "theory" },
            { id: "sd-p4-c9", label: "Tìm kiếm full-text: trong PostgreSQL hay tách công cụ riêng", type: "theory" },
          ],
          personalWorkspaceExample: {
            title: "Transaction & Khóa Advisory trong Personal Workspace",
            content:
              "Trong YouTube Studio của Personal Workspace (`src/modules/studio/video-lock.ts`): Khi gửi job tạo clip hoặc render sang Muse AI, hệ thống sử dụng khóa transaction cấp ứng dụng `pg_advisory_xact_lock(hashtext(videoId))` trong PostgreSQL để đảm bảo không bao giờ có 2 worker xử lý trùng lặp trên cùng một video.",
          },
          keyTakeaways: [
            "Thêm Index làm tăng tốc độ đọc nhưng làm chậm tốc độ ghi (INSERT/UPDATE/DELETE) do phải bảo trì cây B-Tree.",
            "Để giải quyết Replication Lag cho người vừa thao tác, hãy định tuyến đọc từ Primary DB trong vòng 5-10 giây sau khi có thao tác ghi (Read-Your-Writes consistency).",
          ],
          commonPitfallsOrTradeoffs: [
            "Chạy `ALTER TABLE ADD COLUMN ... DEFAULT 'val'` trên bảng hàng triệu dòng ở các bản PostgreSQL cũ gây khóa toàn bảng (AccessExclusiveLock) dẫn đến downtime hệ thống.",
          ],
          exercisesOrSelfCheck: [
            "Phân biệt `Index Scan` và `Index Only Scan`. Điều kiện nào giúp một câu query đạt được Index Only Scan?",
          ],
          relatedTerms: ["zero-downtime-migration"],
        },
        {
          id: "sd-p4-practice-deliverable",
          trackId: "system-design",
          sectionId: "sd-section-4",
          sectionTitle: "Phần 4: Dữ liệu",
          week: "Tuần 6–8",
          title: "Thực hành & Bàn giao: Thiết kế Schema x100 Quy mô & Expand/Contract Plan",
          type: "deliverable",
          estimatedDuration: "4 giờ",
          sourceReference: {
            file: "system-design-study-plan.md",
            heading: "## Phần 4: Dữ liệu (tuần 6–8) - Việc cần xong",
          },
          objectives: [
            "Tìm và tối ưu một câu query N+1 bằng EXPLAIN ANALYZE.",
            "Lập kế hoạch migration Expand/Contract chi tiết cho bảng lưu trữ lớn nhất.",
          ],
          theoryOverview:
            "Thiết kế schema cho trường hợp dữ liệu tăng gấp 100 lần: thiết kế lại index, phân vùng partition bảng theo thời gian (`created_at`) hoặc theo tổ chức (`tenant_id`), và viết kịch bản migration không gián đoạn.",
          deliverable: {
            title: "Bản thiết kế schema quy mô x100 và kế hoạch Expand/Contract",
            description: "Tài liệu kỹ thuật bao gồm cấu trúc bảng mới, phân vùng partition, chỉ mục index và mã migration an toàn.",
          },
          keyTakeaways: [
            "Không bao giờ đổi tên cột trực tiếp trong production; luôn áp dụng Expand & Contract.",
          ],
          commonPitfallsOrTradeoffs: [],
          exercisesOrSelfCheck: [
            "Khi backfill 10 triệu dòng, tại sao phải chia theo lô (batch of 1000) kèm sleep ngắn thay vì chạy 1 câu UPDATE duy nhất?",
          ],
        },
      ],
    },
    {
      id: "sd-section-5",
      trackId: "system-design",
      number: 5,
      title: "Phần 5: Cache, hàng đợi và sự kiện",
      week: "Tuần 9–10",
      description: "Chiến lược caching đa tầng, message queue, kiến trúc hướng sự kiện, chống stampede và xử lý tác vụ nền.",
      lessons: [
        {
          id: "sd-p5-theory",
          trackId: "system-design",
          sectionId: "sd-section-5",
          sectionTitle: "Phần 5: Cache, hàng đợi và sự kiện",
          week: "Tuần 9–10",
          title: "Cache Đa Tầng, Message Queue & Transactional Outbox",
          type: "theory",
          estimatedDuration: "4 giờ",
          sourceReference: {
            file: "system-design-study-plan.md",
            heading: "## Phần 5: Cache, hàng đợi và sự kiện (tuần 9–10)",
          },
          objectives: [
            "Chiến lược lưu đệm: Cache-Aside, Write-Through, Write-Back; các thuật toán eviction: LRU, LFU.",
            "Xử lý các thảm họa cache: Cache Invalidation, Cache Stampede (Thundering Herd), Cache Penetration, Cache Breakdown.",
            "Message Broker vs Streaming Log: RabbitMQ (AMQP, routing linh hoạt) vs Apache Kafka (Distributed commit log, thông lượng triệu msg/s).",
            "Đảm bảo gửi tin cậy: At-least-once delivery, Idempotent Consumer, Dead-Letter Queue (DLQ).",
            "Mô hình Transactional Outbox và Saga Pattern cho phân tán.",
          ],
          theoryOverview:
            "Cache là con dao hai lưỡi: nó tăng tốc độ phản hồi gấp hàng trăm lần nhưng có thể dẫn đến hiển thị dữ liệu sai lệch. 'Có hai thứ khó nhất trong khoa học máy tính: Đặt tên biến và Hủy bộ nhớ đệm (Cache Invalidation)'. Message Queue giúp tách rời các dịch vụ: server web nhận việc và trả về ngay 202 Accepted, đẩy tác vụ nặng (render video, gửi email, gọi AI) cho worker nền xử lý bất đồng bộ.",
          theoryChecklist: [
            { id: "sd-p5-c1", label: "Cache ở các tầng: trình duyệt, CDN, ứng dụng, database", type: "theory" },
            { id: "sd-p5-c2", label: "Chiến lược cache: cache-aside, write-through, write-back; TTL, invalidation, cache stampede", type: "theory" },
            { id: "sd-p5-c3", label: "Cache dữ liệu phía client: TanStack Query/SWR, optimistic update, đồng bộ sau khi ghi", type: "theory" },
            { id: "sd-p5-c4", label: "Redis: cache, rate limit, lock, pub/sub", type: "theory" },
            { id: "sd-p5-c5", label: "Message queue và log (RabbitMQ, Kafka): at-least-once, idempotency, thứ tự, dead-letter queue", type: "theory" },
            { id: "sd-p5-c6", label: "Job nền, cron, retry có backoff", type: "theory" },
            { id: "sd-p5-c7", label: "Outbox pattern, saga, event-driven và cái giá của nó", type: "theory" },
          ],
          personalWorkspaceExample: {
            title: "Hàng đợi Worker Hai Làn trong Personal Workspace",
            content:
              "Trong Personal Workspace (`app/worker/main.ts`): Tiến trình worker được chia 2 làn độc lập (`main` cho việc viết kịch bản AI, tạo clip; `login` cho việc tự động hóa đăng nhập). Bảng `studio_jobs` đóng vai trò hàng đợi tác vụ, có cơ chế heartbeat thu hồi các job bị mồ côi (orphaned jobs) khi máy chủ bị khởi động lại đột ngột.",
          },
          keyTakeaways: [
            "Hầu hết các Message Queue chỉ đảm bảo `At-least-once` (ít nhất một lần), không phải `Exactly-once`. Do đó mọi Consumer bắt buộc phải được thiết kế Idempotent.",
            "Chống Cache Stampede bằng cách thêm độ trễ ngẫu nhiên vào TTL (Jitter) hoặc dùng Distributed Mutex Lock (Redlock).",
          ],
          commonPitfallsOrTradeoffs: [
            "Gửi message sang Kafka trước khi commit transaction database: nếu transaction rollback, consumer vẫn đọc được message và xử lý dữ liệu ma (Phantom Event).",
          ],
          exercisesOrSelfCheck: [
            "Giải thích cơ chế hoạt động của Dead-Letter Queue (DLQ). Khi nào một message được đưa vào DLQ?",
          ],
          relatedTerms: ["cache-aside", "cache-stampede", "outbox-pattern"],
        },
        {
          id: "sd-p5-practice-deliverable",
          trackId: "system-design",
          sectionId: "sd-section-5",
          sectionTitle: "Phần 5: Cache, hàng đợi và sự kiện",
          week: "Tuần 9–10",
          title: "Thực hành & Bàn giao: Thiết kế Hàng Đợi Tác Vụ Dài Hạn",
          type: "deliverable",
          estimatedDuration: "3 giờ",
          sourceReference: {
            file: "system-design-study-plan.md",
            heading: "## Phần 5: Cache, hàng đợi và sự kiện (tuần 9–10) - Việc cần xong",
          },
          objectives: [
            "Thiết kế kiến trúc hàng đợi xử lý tác vụ dài (render video YouTube hoặc crawl prompt đa nguồn).",
            "Cơ chế báo tiến độ theo thời gian thực về giao diện (SSE/WebSocket/Polling).",
          ],
          theoryOverview:
            "Bản thiết kế hoàn chỉnh: Client gửi yêu cầu -> API lưu bảng Jobs & Outbox -> Worker nhận job, cập nhật heartbeat mỗi 10s, có cơ chế tự động thử lại (Retry with Exponential Backoff + Jitter) tối đa 3 lần trước khi đánh dấu Failed và gửi thông báo cho người dùng.",
          deliverable: {
            title: "Bản thiết kế hàng đợi tác vụ dài có outbox và progress reporting",
            description: "Sơ đồ kiến trúc xử lý background job, cấu trúc bảng dữ liệu và luồng cập nhật tiến độ UI.",
          },
          keyTakeaways: [
            "Không bao giờ giữ kết nối HTTP chờ xử lý một tác vụ kéo dài quá 10 giây.",
          ],
          commonPitfallsOrTradeoffs: [],
          exercisesOrSelfCheck: [
            "Nếu worker đang render video giữa chừng thì bị OOM (Out of Memory) crash, làm sao hệ thống phát hiện để khôi phục?",
          ],
        },
      ],
    },
    {
      id: "sd-section-6",
      trackId: "system-design",
      number: 6,
      title: "Phần 6: Xác thực, phân quyền và bảo mật",
      week: "Tuần 11",
      description: "Session vs JWT, OAuth2/OIDC, RBAC/ABAC, Multi-tenant RLS, OWASP Top 10 và quản lý bí mật.",
      lessons: [
        {
          id: "sd-p6-theory",
          trackId: "system-design",
          sectionId: "sd-section-6",
          sectionTitle: "Phần 6: Xác thực, phân quyền và bảo mật",
          week: "Tuần 11",
          title: "Bảo mật Toàn diện: Session vs JWT, RBAC, Multi-tenant & OWASP Top 10",
          type: "theory",
          estimatedDuration: "4 giờ",
          sourceReference: {
            file: "system-design-study-plan.md",
            heading: "## Phần 6: Xác thực, phân quyền và bảo mật (tuần 11)",
          },
          objectives: [
            "So sánh Session (Stateful, dễ thu hồi lập tức) vs JWT (Stateless, khó thu hồi nhưng giảm tải DB).",
            "OAuth2 và OpenID Connect (OIDC) luồng Authorization Code Flow với PKCE.",
            "Kiểm tra phân quyền nghiêm ngặt tại Server: RBAC vs ABAC.",
            "Cách ly dữ liệu Multi-tenant bằng Row-Level Security (RLS).",
            "Phòng thủ OWASP Top 10: XSS (CSP, HttpOnly cookie), CSRF (SameSite, Anti-CSRF token), SSRF, SQL Injection.",
            "Mã hóa dữ liệu tại chỗ (At-Rest với AES-256-GCM) và trên đường truyền (In-Transit với TLS 1.3).",
          ],
          theoryOverview:
            "Bảo mật không phải là tính năng gắn thêm vào sau, mà là tư duy nền tảng. Nguyên tắc cốt lõi: 'Không bao giờ tin tưởng client' (Zero Trust). Mọi kiểm tra quyền ẩn/hiện trên giao diện chỉ mang tính tiện ích cho người dùng (UX); server bắt buộc phải xác thực lại danh tính và quyền hạn trước mọi hành động đọc/ghi dữ liệu.",
          theoryChecklist: [
            { id: "sd-p6-c1", label: "Session, cookie, JWT, refresh token; đánh đổi giữa chúng", type: "theory" },
            { id: "sd-p6-c2", label: "OAuth2/OIDC, SSO (đối chiếu Better Auth trong personal-workspace/)", type: "theory" },
            { id: "sd-p6-c3", label: "Phân quyền: RBAC, ABAC, kiểm tra quyền ở server", type: "theory" },
            { id: "sd-p6-c4", label: "Multi-tenant: tách dữ liệu theo tenant, row-level security", type: "theory" },
            { id: "sd-p6-c5", label: "OWASP Top 10: XSS, CSRF, SSRF, injection; CORS, CSP", type: "theory" },
            { id: "sd-p6-c6", label: "Quản lý secret, mã hóa khi lưu và khi truyền, nguyên tắc quyền tối thiểu", type: "theory" },
            { id: "sd-p6-c7", label: "Rate limiting và chống lạm dụng", type: "theory" },
          ],
          personalWorkspaceExample: {
            title: "Mô hình Phân quyền & Mã hóa Bí mật trong Personal Workspace",
            content:
              "Trong Personal Workspace: Ứng dụng dùng Better Auth với session lưu trong PostgreSQL (`Session.token`). Quyền được kiểm tra chặt chẽ tại server action bằng `canAccess({ role, modules }, slug)`. Các API key AI của YouTube Studio được mã hóa AES-256-GCM trong file `secret.ts`, key mã hóa lấy từ biến môi trường ngoài code.",
          },
          keyTakeaways: [
            "JWT không thể thu hồi lập tức nếu không có Blacklist lưu trong Redis (lúc đó JWT mất đi ưu điểm stateless).",
            "ID dạng số tuần tự (1, 2, 3) tạo lỗ hổng IDOR (Insecure Direct Object Reference); luôn dùng UUIDv4/v7 hoặc NanoID cho public URLs.",
          ],
          commonPitfallsOrTradeoffs: [
            "Lưu JWT trong `localStorage` mở toang cửa cho các cuộc tấn công XSS đánh cắp toàn bộ phiên đăng nhập; luôn lưu token trong cookie `HttpOnly, Secure, SameSite=Lax/Strict`.",
          ],
          exercisesOrSelfCheck: [
            "Threat Model tính năng chia sẻ API Token cho các agent AI: rủi ro lớn nhất là gì và giải pháp cô lập phạm vi quyền hạn ra sao?",
          ],
          relatedTerms: ["multi-tenant-rls"],
        },
        {
          id: "sd-p6-practice-deliverable",
          trackId: "system-design",
          sectionId: "sd-section-6",
          sectionTitle: "Phần 6: Xác thực, phân quyền và bảo mật",
          week: "Tuần 11",
          title: "Thực hành & Bàn giao: Báo cáo Threat Model & Rà Soát Lỗ Hổng",
          type: "deliverable",
          estimatedDuration: "3 giờ",
          sourceReference: {
            file: "system-design-study-plan.md",
            heading: "## Phần 6: Xác thực, phân quyền và bảo mật (tuần 11) - Việc cần xong",
          },
          objectives: [
            "Thực hiện rà soát bảo mật toàn diện trên một module ứng dụng.",
            "Lập bảng phân tích mô hình đe dọa (Threat Model) theo mô hình STRIDE.",
          ],
          theoryOverview:
            "Áp dụng khung STRIDE (Spoofing, Tampering, Repudiation, Information Disclosure, Denial of Service, Elevation of Privilege) để phân tích các điểm yếu tiềm tàng và đề xuất biện pháp khắc phục theo thứ tự ưu tiên.",
          deliverable: {
            title: "Báo cáo Threat Model và danh mục lỗ hổng xếp hạng theo mức độ nghiêm trọng",
            description: "Tài liệu kiểm toán bảo mật chi tiết kèm kịch bản thử nghiệm và giải pháp vá lỗi.",
          },
          keyTakeaways: [
            "Nguyên tắc Quyền Tối Thiểu (Principle of Least Privilege): Chỉ cấp đúng quyền cần thiết để thực hiện công việc.",
          ],
          commonPitfallsOrTradeoffs: [],
          exercisesOrSelfCheck: [
            "Nếu một token API của agent bị lộ, làm thế nào để thu hồi ngay lập tức mà không làm ảnh hưởng đến các session đăng nhập của người dùng?",
          ],
        },
      ],
    },
    {
      id: "sd-section-7",
      trackId: "system-design",
      number: 7,
      title: "Phần 7: Mở rộng, tin cậy và vận hành",
      week: "Tuần 12–14",
      description: "Scale dọc/ngang, Monolith vs Microservices, Circuit Breaker, Chiến lược Deploy, Observability và SRE Runbook.",
      lessons: [
        {
          id: "sd-p7-theory",
          trackId: "system-design",
          sectionId: "sd-section-7",
          sectionTitle: "Phần 7: Mở rộng, tin cậy và vận hành",
          week: "Tuần 12–14",
          title: "Độ tin cậy & Vận hành: Scale, Circuit Breaker, Canary & SRE Runbook",
          type: "theory",
          estimatedDuration: "4 giờ",
          sourceReference: {
            file: "system-design-study-plan.md",
            heading: "## Phần 7: Mở rộng, tin cậy và vận hành (tuần 12–14)",
          },
          objectives: [
            "Hiểu bản chất Scale Up (Dọc) vs Scale Out (Ngang), thiết kế dịch vụ không trạng thái (Stateless Services).",
            "Khi nào nên tách Microservices và cái giá khổng lồ của sự phân tán dữ liệu.",
            "Các mẫu thiết kế chống chịu lỗi: Timeout, Retry with Exponential Backoff + Jitter, Circuit Breaker, Bulkhead, Backpressure.",
            "Chiến lược triển khai: Rolling Update, Blue-Green Deployment, Canary Release kết hợp Feature Flags.",
            "Ba trụ cột của Observability: Structured Logs, Metrics (Prometheus), Distributed Tracing (OpenTelemetry).",
            "Quy trình xử lý sự cố (Incident Management), On-call và văn hóa Postmortem không đổ lỗi (Blameless Postmortem).",
          ],
          theoryOverview:
            "Hệ thống phân tán chắc chắn sẽ gặp sự cố (Anything that can fail, will fail). Mục tiêu không phải là ngăn chặn 100% sự cố mà là khoanh vùng sự cố để không làm sập toàn bộ hệ thống (Cascading Failure). Circuit Breaker hoạt động như cầu dao điện: khi một dịch vụ bên ngoài bị chậm hoặc lỗi liên tục, cầu dao sẽ 'Open' để trả về lỗi ngay tức thì, giải phóng luồng xử lý và bảo vệ ứng dụng.",
          theoryChecklist: [
            { id: "sd-p7-c1", label: "Scale dọc, scale ngang, dịch vụ stateless", type: "theory" },
            { id: "sd-p7-c2", label: "Monolith, modular monolith, microservices: khi nào tách và cái giá phải trả", type: "theory" },
            { id: "sd-p7-c3", label: "Timeout, retry, circuit breaker, bulkhead, backpressure", type: "theory" },
            { id: "sd-p7-c4", label: "Container, Docker, orchestration ở mức khái niệm; serverless và giới hạn của nó", type: "theory" },
            { id: "sd-p7-c5", label: "CI/CD; chiến lược deploy: rolling, blue-green, canary; feature flag", type: "theory" },
            { id: "sd-p7-c6", label: "Infrastructure as Code ở mức khái niệm", type: "theory" },
            { id: "sd-p7-c7", label: "Observability: log có cấu trúc, metric, trace; cảnh báo theo SLO; RUM phía trình duyệt", type: "theory" },
            { id: "sd-p7-c8", label: "Sự cố: on-call, runbook, postmortem không đổ lỗi", type: "theory" },
            { id: "sd-p7-c9", label: "Backup, khôi phục, nhiều vùng, RPO/RTO", type: "theory" },
          ],
          personalWorkspaceExample: {
            title: "Thiết kế Single Point of Failure (SPOF) trong Personal Workspace",
            content:
              "Hiện tại Personal Workspace chạy trên một máy chủ đơn lẻ (Single VPS) chạy Docker Compose. Điểm lỗi đơn lẻ (SPOF) lớn nhất là PostgreSQL chạy local. Kế hoạch mở rộng: Tách database sang Managed PostgreSQL (AWS RDS / Neon) có Multi-AZ replication, file media chuyển sang Cloudflare R2 để web app trở thành hoàn toàn stateless.",
          },
          keyTakeaways: [
            "Bắt đầu với Modular Monolith; chỉ tách Microservices khi nhóm phát triển vượt quá 30-50 kỹ sư hoặc các module có đặc tính chịu tải hoàn toàn trái ngược nhau.",
            "Một postmortem xuất sắc tập trung vào lỗ hổng quy trình và hệ thống, không bao giờ nhắm vào cá nhân lập trình viên.",
          ],
          commonPitfallsOrTradeoffs: [
            "Cấu hình retry không có Backoff và Jitter: khi một dịch vụ đang phục hồi, hàng nghìn client cùng retry đồng thanh sẽ ngay lập tức dìm chết dịch vụ đó lần nữa (Retry Storm).",
          ],
          exercisesOrSelfCheck: [
            "Vẽ trạng thái của Circuit Breaker: Closed -> Open -> Half-Open. Điều kiện nào giúp nó chuyển từ Half-Open về Closed?",
          ],
          relatedTerms: ["strangler-fig"],
        },
        {
          id: "sd-p7-practice-deliverable",
          trackId: "system-design",
          sectionId: "sd-section-7",
          sectionTitle: "Phần 7: Mở rộng, tin cậy và vận hành",
          week: "Tuần 12–14",
          title: "Thực hành & Bàn giao: Danh mục SPOF & Kế hoạch Rollback",
          type: "deliverable",
          estimatedDuration: "3 giờ",
          sourceReference: {
            file: "system-design-study-plan.md",
            heading: "## Phần 7: Mở rộng, tin cậy và vận hành (tuần 12–14) - Việc cần xong",
          },
          objectives: [
            "Liệt kê toàn bộ các Single Point of Failure của hệ thống và giải pháp khử trừ.",
            "Viết tài liệu Runbook ứng cứu sự cố và chiến lược Rollback khẩn cấp dưới 5 phút.",
          ],
          theoryOverview:
            "Lập danh sách chi tiết: Thành phần SPOF, Xác suất xảy ra, Mức độ ảnh hưởng (RTO/RPO), Giải pháp dự phòng và Kịch bản Rollback tự động qua CI/CD khi kiểm tra health check thất bại.",
          deliverable: {
            title: "Danh sách điểm lỗi đơn lẻ (SPOF) và Chiến lược Deploy / Rollback",
            description: "Tài liệu vận hành hệ thống chuẩn SRE kèm kịch bản ứng phó sự cố cạn kiệt tài nguyên.",
          },
          keyTakeaways: [
            "Khả năng Rollback nhanh quan trọng hơn tốc độ triển khai tính năng mới.",
          ],
          commonPitfallsOrTradeoffs: [],
          exercisesOrSelfCheck: [
            "Phân biệt RTO (Recovery Time Objective) và RPO (Recovery Point Objective). Cho ví dụ thực tế.",
          ],
        },
      ],
    },
    {
      id: "sd-section-8",
      trackId: "system-design",
      number: 8,
      title: "Phần 8: Performance end-to-end",
      week: "Tuần 15",
      description: "Core Web Vitals gắn với TTFB, Connection Pooling, Request Waterfall, Load Testing với k6 và Profiling.",
      lessons: [
        {
          id: "sd-p8-theory",
          trackId: "system-design",
          sectionId: "sd-section-8",
          sectionTitle: "Phần 8: Performance end-to-end",
          week: "Tuần 15",
          title: "Tối ưu Hiệu năng Full-stack: Web Vitals, N+1, Connection Pool & Load Test",
          type: "theory",
          estimatedDuration: "4 giờ",
          sourceReference: {
            file: "system-design-study-plan.md",
            heading: "## Phần 8: Performance end-to-end (tuần 15)",
          },
          objectives: [
            "Mối quan hệ mật thiết giữa TTFB (Time to First Byte) ở backend với Core Web Vitals (LCP, INP, CLS) ở frontend.",
            "Triệt tiêu hoàn toàn lỗi N+1 Query và tối ưu Connection Pooling (PgBouncer).",
            "Xóa bỏ Waterfall dữ liệu ở cả client và server thông qua Prefetching và Streaming.",
            "Quy trình Load Testing thực tế bằng k6: kịch bản ramp-up, tìm điểm gãy (breaking point) và nút thắt cổ chai.",
            "Công cụ đo lường chuyên sâu: React Profiler, Chrome Performance Tab, Node.js Clinic.js, và PostgreSQL pg_stat_statements.",
          ],
          theoryOverview:
            "Tối ưu hiệu năng là công việc mang tính khoa học: 'Không phỏng đoán, hãy đo lường'. Một trang web có JavaScript siêu nhẹ vẫn có thể đạt điểm LCP tồi tệ nếu TTFB của server mất 2 giây để hoàn thành truy vấn database. Khi chạy serverless hoặc scale nhiều instances, nếu không có Connection Pooler (như PgBouncer), mỗi instance sẽ mở một kết nối vật lý mới đến PostgreSQL, nhanh chóng làm cạn kiệt max_connections của database.",
          theoryChecklist: [
            { id: "sd-p8-c1", label: "Core Web Vitals (LCP, INP, CLS) và liên hệ với backend (TTFB)", type: "theory" },
            { id: "sd-p8-c2", label: "N+1 query, connection pooling, truy vấn song song", type: "theory" },
            { id: "sd-p8-c3", label: "Waterfall dữ liệu ở client và server; prefetch, streaming", type: "theory" },
            { id: "sd-p8-c4", label: "Load test (k6 hoặc tương đương): đọc kết quả, tìm nút thắt", type: "theory" },
            { id: "sd-p8-c5", label: "Profile cả hai phía: React Profiler, tab Performance, profiler của Node, EXPLAIN", type: "theory" },
          ],
          personalWorkspaceExample: {
            title: "Khắc phục Trì hoãn Kết nối Database trong Personal Workspace",
            content:
              "Trong Personal Workspace: Prisma Client được tái sử dụng qua biến toàn cục `globalThis.prisma` trong môi trường dev để tránh tạo hàng chục instance mới khi Hot Module Replacement (HMR) chạy lại. Khi truy vấn danh sách người dùng kèm modules, hệ thống dùng một câu lệnh `findMany` kèm `in` thay vì lặp từng user để tránh N+1.",
          },
          keyTakeaways: [
            "Tối ưu index và cấu trúc truy vấn database luôn mang lại ROI (hiệu quả trên chi phí) cao nhất trong toàn bộ chuỗi tối ưu.",
            "Streaming SSR cho phép trình duyệt nhận ngay phần đầu trang (Header, Shell) và bắt đầu tải trước font/css trong lúc backend vẫn đang chờ truy vấn database phức tạp.",
          ],
          commonPitfallsOrTradeoffs: [
            "Tối ưu hóa sớm (Premature Optimization): bọc mọi hàm trong `useMemo` hoặc áp dụng micro-optimization vô nghĩa trước khi dùng profiler xác định nút thắt thật sự.",
          ],
          exercisesOrSelfCheck: [
            "Viết một script kiểm thử tải đơn giản bằng k6 mô phỏng 100 người dùng ảo (VUs) gửi request liên tục trong 1 phút.",
          ],
        },
        {
          id: "sd-p8-practice-deliverable",
          trackId: "system-design",
          sectionId: "sd-section-8",
          sectionTitle: "Phần 8: Performance end-to-end",
          week: "Tuần 15",
          title: "Thực hành & Bàn giao: Báo cáo Tối ưu Full-stack Trước / Sau",
          type: "deliverable",
          estimatedDuration: "3 giờ",
          sourceReference: {
            file: "system-design-study-plan.md",
            heading: "## Phần 8: Performance end-to-end (tuần 15) - Việc cần xong",
          },
          objectives: [
            "Thực hiện đo lường tải và profiling một luồng chính.",
            "Tạo báo cáo chi tiết có biểu đồ số đo trước và sau khi tối ưu.",
          ],
          theoryOverview:
            "Ghi nhận số đo cụ thể: p95 latency, RPS tối đa, LCP, INP, TTFB, dung lượng bộ nhớ heap và CPU trước và sau khi bổ sung index / tối ưu truy vấn.",
          deliverable: {
            title: "Báo cáo tối ưu hóa hiệu năng trước/sau kèm số liệu chứng minh",
            description: "Báo cáo so sánh định lượng có biểu đồ k6 và Lighthouse audit trước và sau khi tinh chỉnh.",
          },
          keyTakeaways: [
            "Một kỹ sư Senior luôn giao tiếp bằng dữ liệu định lượng, không bao giờ nói chung chung 'trang đã nhanh hơn'.",
          ],
          commonPitfallsOrTradeoffs: [],
          exercisesOrSelfCheck: [
            "Làm thế nào để phát hiện Memory Leak trong tiến trình Node.js trên production?",
          ],
        },
      ],
    },
    {
      id: "sd-section-9",
      trackId: "system-design",
      number: 9,
      title: "Phần 9: System design cho ứng dụng AI",
      week: "Tuần 16–17",
      description: "Kiến trúc RAG, LLM at scale, streaming responses, quản trị chi phí tokens, AI Agents và vòng lặp eval.",
      lessons: [
        {
          id: "sd-p9-theory",
          trackId: "system-design",
          sectionId: "sd-section-9",
          sectionTitle: "Phần 9: System design cho ứng dụng AI",
          week: "Tuần 16–17",
          title: "Kiến trúc Hệ thống AI: RAG Pipeline, LLM Streaming & Chi phí Token",
          type: "theory",
          estimatedDuration: "4 giờ",
          sourceReference: {
            file: "system-design-study-plan.md",
            heading: "## Phần 9: System design cho ứng dụng AI (tuần 16–17)",
          },
          objectives: [
            "Kiến trúc Retrieval-Augmented Generation (RAG): Ingestion, Chunking strategies, Embedding models, Vector Databases (pgvector, Pinecone), Reranking, và Semantic Cache.",
            "Triển khai LLM ở quy mô lớn: Server-Sent Events (SSE) streaming tới UI, Timeout, Retry, Fallback model chain.",
            "Tối ưu hóa chi phí và độ trễ: Prompt Caching (Anthropic/OpenAI), Batch processing, Model routing (chọn model rẻ cho việc đơn giản).",
            "Kiến trúc AI Agent: Tool calling loop, Task queue, Guardrails, State persistence, Step limit.",
            "Hệ thống đánh giá chất lượng (Eval Framework): LLM-as-a-judge, Ground truth dataset, Tracking chất lượng tự động.",
          ],
          theoryOverview:
            "Tích hợp AI vào sản phẩm thật đòi hỏi tư duy hệ thống nghiêm ngặt hơn nhiều so với việc gọi một API đơn giản. Các thách thức cốt lõi: 1. Độ trễ cao (vài giây): Bắt buộc dùng Streaming SSE để người dùng thấy token đầu tiên sau vài trăm mili-giây. 2. Chi phí biến đổi: Prompt caching và semantic caching giúp tiết kiệm tới 80% chi phí gọi model. 3. Độ bất định (Non-deterministic): Agent có thể rơi vào vòng lặp vô tận nếu không có step limit và circuit breaker chặt chẽ.",
          theoryChecklist: [
            { id: "sd-p9-c1", label: "Kiến trúc RAG: ingest, chunk, embedding, vector store, rerank, cache câu trả lời", type: "theory" },
            { id: "sd-p9-c2", label: "Gọi LLM ở quy mô lớn: streaming tới giao diện, timeout, retry, rate limit của nhà cung cấp, fallback model", type: "theory" },
            { id: "sd-p9-c3", label: "Chi phí và độ trễ: prompt caching, batch, chọn model theo việc", type: "theory" },
            { id: "sd-p9-c4", label: "Agent: vòng lặp tool, hàng đợi việc, giới hạn bước, lưu trạng thái", type: "theory" },
            { id: "sd-p9-c5", label: "Đánh giá và giám sát: bộ eval, log prompt/kết quả, phát hiện lỗi chất lượng", type: "theory" },
          ],
          personalWorkspaceExample: {
            title: "Pipeline Sinh Kịch bản AI trong YouTube Studio",
            content:
              "Trong YouTube Studio của Personal Workspace (`src/modules/studio/script-job.ts`): Hệ thống gửi yêu cầu viết kịch bản kèm nhân vật và bối cảnh từ Library. Sử dụng JSON Schema Mode để bắt buộc AI trả về cấu trúc phân cảnh JSON hợp lệ. Nếu model trả JSON hỏng hoặc bị rate limit (429), worker kích hoạt fallback retry và ghi nhận log lỗi chi tiết.",
          },
          keyTakeaways: [
            "Prompt Caching là bước nhảy vọt về mặt chi phí và tốc độ đối với các ứng dụng RAG có context tài liệu lớn.",
            "AI Agent phải chạy trong môi trường cô lập (Sandbox), không bao giờ cấp quyền truy cập trực tiếp vào database production hoặc hạ tầng máy chủ.",
          ],
          commonPitfallsOrTradeoffs: [
            "Để người dùng spam request tạo prompt dài không có rate limit hoặc budget limit dẫn đến hóa đơn API nhảy vọt hàng nghìn USD chỉ sau một đêm.",
          ],
          exercisesOrSelfCheck: [
            "Vẽ sơ đồ luồng dữ liệu của một RAG Pipeline hoàn chỉnh: từ lúc người dùng đặt câu hỏi đến khi nhận được câu trả lời có trích dẫn nguồn.",
          ],
        },
        {
          id: "sd-p9-practice-deliverable",
          trackId: "system-design",
          sectionId: "sd-section-9",
          sectionTitle: "Phần 9: System design cho ứng dụng AI",
          week: "Tuần 16–17",
          title: "Thực hành & Bàn giao: Thiết kế Sản Phẩm AI & Dự Toán Chi Phí",
          type: "deliverable",
          estimatedDuration: "4 giờ",
          sourceReference: {
            file: "system-design-study-plan.md",
            heading: "## Phần 9: System design cho ứng dụng AI (tuần 16–17) - Việc cần xong",
          },
          objectives: [
            "Thiết kế kiến trúc hệ thống cho sản phẩm AI của dự án (AI Engineer study lab hoặc English Agent).",
            "Lập bảng dự toán chi phí Token chi tiết theo các kịch bản sử dụng (p50, p95).",
          ],
          theoryOverview:
            "Bản thiết kế gồm sơ đồ luồng streaming, cơ chế xử lý lỗi khi provider bị quá tải, giải pháp semantic cache cho câu hỏi trùng và bảng tính chi phí dự kiến hàng tháng theo số lượng active users.",
          deliverable: {
            title: "Bản thiết kế sản phẩm AI kèm bảng dự toán chi phí vận hành hàng tháng",
            description: "Kiến trúc hệ thống RAG / Agent AI hoàn chỉnh có giải pháp bảo vệ ngân sách và độ trễ.",
          },
          keyTakeaways: [
            "Thiết kế AI phải đi kèm ngân sách và cơ chế kiểm soát chi phí tự động.",
          ],
          commonPitfallsOrTradeoffs: [],
          exercisesOrSelfCheck: [
            "Khi nhà cung cấp LLM chính (OpenAI) bị sự cố sập toàn cầu, cơ chế Fallback sang nhà cung cấp phụ (Anthropic/Google) cần xử lý chuyển đổi prompt định dạng ra sao?",
          ],
        },
      ],
    },
    {
      id: "sd-section-10",
      trackId: "system-design",
      number: 10,
      title: "Phần 10: Senior: ra quyết định và dẫn dắt",
      week: "Tuần 18–19",
      description: "Viết ADR/RFC, giải quyết nợ kỹ thuật, kiến trúc di chuyển Strangler Fig, FinOps và dẫn dắt kỹ thuật.",
      lessons: [
        {
          id: "sd-p10-theory",
          trackId: "system-design",
          sectionId: "sd-section-10",
          sectionTitle: "Phần 10: Senior: ra quyết định và dẫn dắt",
          week: "Tuần 18–19",
          title: "Kỹ năng Dẫn dắt Kỹ thuật: ADR, RFC, Build vs Buy, Nợ Kỹ thuật & Strangler Fig",
          type: "theory",
          estimatedDuration: "4 giờ",
          sourceReference: {
            file: "system-design-study-plan.md",
            heading: "## Phần 10: Senior: ra quyết định và dẫn dắt (tuần 18–19)",
          },
          objectives: [
            "Kỹ năng soạn thảo ADR (Architecture Decision Record) và RFC (Request for Comments) chuẩn mực.",
            "Ma trận quyết định Build vs Buy: Đánh giá chi phí sở hữu lâu dài (Total Cost of Ownership - TCO).",
            "Đo lường, phân loại và thuyết phục ban lãnh đạo đầu tư trả nợ kỹ thuật (Technical Debt).",
            "Mẫu thiết kế di chuyển hệ thống lớn Strangler Fig: Dual Write, Phân tích Shadow Traffic, Rollback.",
            "Kiến thức FinOps: Tối ưu chi phí đám mây, loại bỏ tài nguyên lãng phí.",
            "Văn hóa review thiết kế hệ thống, hướng dẫn và giao việc hiệu quả cho các thành viên trong team.",
          ],
          theoryOverview:
            "Sự khác biệt lớn nhất giữa một Middle Developer giỏi và một Senior / Staff Engineer không nằm ở tốc độ gõ code, mà nằm ở năng lực ra quyết định, khả năng giao tiếp và dẫn dắt team. Một quyết định kiến trúc sai lầm có thể khiến toàn bộ công ty trả giá bằng hàng tháng trời đập đi xây lại. Mọi quyết định kỹ thuật lớn đều phải được ghi lại bằng ADR: nêu rõ bối cảnh, các phương án đã xem xét, lý do chọn phương án này và cái giá phải đánh đổi.",
          theoryChecklist: [
            { id: "sd-p10-c1", label: "ADR và RFC: khi nào cần, viết thế nào cho người khác review được", type: "theory" },
            { id: "sd-p10-c2", label: "Build vs buy, chọn công nghệ, chi phí sở hữu lâu dài", type: "theory" },
            { id: "sd-p10-c3", label: "Nợ kỹ thuật: đo, ưu tiên, thuyết phục để trả nợ", type: "theory" },
            { id: "sd-p10-c4", label: "Migration hệ thống lớn: strangler fig, chạy song song, dual write, rollback", type: "theory" },
            { id: "sd-p10-c5", label: "Chi phí đám mây (FinOps) ở mức cơ bản", type: "theory" },
            { id: "sd-p10-c6", label: "Review thiết kế của người khác, hướng dẫn và giao việc trong team", type: "theory" },
            { id: "sd-p10-c7", label: "Làm việc với product, design, các team khác: thống nhất phạm vi và đánh đổi", type: "theory" },
          ],
          personalWorkspaceExample: {
            title: "ADR Chọn Better Auth & Prisma trong Personal Workspace",
            content:
              "Trong Personal Workspace: Quyết định sử dụng Better Auth và Prisma ORM được lưu trong `design-architecture.md`. ADR nêu rõ: Chọn Better Auth vì hỗ trợ email/password native, session quản lý an toàn trong PostgreSQL, adapter Prisma chính thức và kiểm tra quyền tập trung; đánh đổi là phải pin Prisma 7.10.1 do Better Auth chưa hỗ trợ Prisma 8.",
          },
          keyTakeaways: [
            "Nếu bạn không thể thuyết phục ban lãnh đạo trả nợ kỹ thuật bằng ngôn ngữ kinh doanh (rủi ro downtime, tốc độ ra mắt tính năng mới, chi phí vận hành), bạn sẽ không bao giờ được cấp thời gian để refactor.",
            "Strangler Fig luôn an toàn hơn Big Bang Rewrite gấp nhiều lần.",
          ],
          commonPitfallsOrTradeoffs: [
            "Hội chứng 'Not Invented Here' (NIH): Cố gắng tự code lại thư viện auth hoặc message broker thay vì dùng các giải pháp mã nguồn mở đã được kiểm chứng qua hàng triệu người dùng.",
          ],
          exercisesOrSelfCheck: [
            "Soạn một mẫu ADR ngắn gồm 5 phần: Title, Status, Context, Decision, Consequences.",
          ],
          relatedTerms: ["strangler-fig"],
        },
        {
          id: "sd-p10-practice-deliverable",
          trackId: "system-design",
          sectionId: "sd-section-10",
          sectionTitle: "Phần 10: Senior: ra quyết định và dẫn dắt",
          week: "Tuần 18–19",
          title: "Thực hành & Bàn giao: 2 ADR, 1 RFC Lớn & Kế hoạch Strangler Fig",
          type: "deliverable",
          estimatedDuration: "4 giờ",
          sourceReference: {
            file: "system-design-study-plan.md",
            heading: "## Phần 10: Senior: ra quyết định và dẫn dắt (tuần 18–19) - Việc cần xong",
          },
          objectives: [
            "Viết 2 ADR cho các quyết định kiến trúc đã thực thi trong Personal Workspace.",
            "Viết 1 RFC cho một thay đổi kiến trúc lớn, gửi cho một người hoặc AI phản biện.",
            "Lập kế hoạch di chuyển Strangler Fig từng bước chi tiết.",
          ],
          theoryOverview:
            "Bộ tài liệu mẫu mực thể hiện năng lực lãnh đạo kỹ thuật của Senior Engineer: Lập luận chặt chẽ, số liệu rõ ràng, kế hoạch phân kỳ từng đợt và cơ chế kiểm soát rủi ro.",
          deliverable: {
            title: "Bộ tài liệu gồm 2 ADR, 1 RFC đã qua review và 1 Migration Plan",
            description: "Minh chứng kỹ năng giao tiếp kiến trúc và ra quyết định kỹ thuật chuẩn Senior.",
          },
          keyTakeaways: [
            "Tài liệu kỹ thuật tốt giúp tiết kiệm hàng trăm giờ họp tranh luận vô bổ.",
          ],
          commonPitfallsOrTradeoffs: [],
          exercisesOrSelfCheck: [
            "Làm thế nào để xử lý khi hai team kỹ thuật có nhu cầu thiết kế kiến trúc hoàn toàn trái ngược nhau?",
          ],
        },
      ],
    },
    {
      id: "sd-section-11",
      trackId: "system-design",
      number: 11,
      title: "Phần 11: Luyện phỏng vấn",
      week: "Tuần 20",
      description: "Khung phỏng vấn System Design 45–60 phút, kỹ năng Think-Out-Loud, Mock Interview và 3 câu chuyện STAR.",
      lessons: [
        {
          id: "sd-p11-practice",
          trackId: "system-design",
          sectionId: "sd-section-11",
          sectionTitle: "Phần 11: Luyện phỏng vấn",
          week: "Tuần 20",
          title: "Quy trình Phỏng vấn 45–60 Phút & Phương pháp STAR",
          type: "interview-question",
          estimatedDuration: "4 giờ",
          sourceReference: {
            file: "system-design-study-plan.md",
            heading: "## Phần 11: Luyện phỏng vấn (tuần 20)",
          },
          objectives: [
            "Làm chủ cấu trúc 4 bước của buổi phỏng vấn System Design: 1. Đặt câu hỏi làm rõ (5p) -> 2. Ước lượng tài nguyên (5p) -> 3. Thiết kế tổng thể High-Level (15p) -> 4. Đi sâu vào chi tiết & Đánh đổi (20p).",
            "Kỹ năng Think-out-loud: Vừa vẽ sơ đồ vừa giải thích tư duy mạch lạc.",
            "Chuẩn bị 3 câu chuyện kỹ thuật theo mô hình STAR (Situation, Task, Action, Result) về: 1. Một quyết định kiến trúc khó khăn; 2. Một sự cố production nghiêm trọng; 3. Dẫn dắt team kỹ thuật vượt qua xung đột.",
          ],
          theoryOverview:
            "Phỏng vấn System Design không phải là một bài kiểm tra trắc nghiệm tìm ra đáp án đúng duy nhất, mà là một cuộc trao đổi kỹ thuật mô phỏng cách hai kỹ sư cùng hợp tác giải quyết một bài toán phức tạp. Người phỏng vấn muốn thấy: Khả năng làm rõ yêu cầu mập mờ, tư duy có cấu trúc, cách bảo vệ quan điểm có cơ sở và thái độ cầu thị khi nhận phản hồi.",
          theoryChecklist: [
            { id: "sd-p11-c1", label: "Quy trình 45–60 phút: hỏi làm rõ, ước lượng, thiết kế tổng thể, đi sâu, tổng kết", type: "theory" },
            { id: "sd-p11-c2", label: "Nói to khi vẽ; luyện bằng ghi âm hoặc nhờ AI đóng vai người phỏng vấn", type: "theory" },
            { id: "sd-p11-c3", label: "3 buổi mock interview, ghi lại phần bị hỏi vặn và phần trả lời yếu", type: "theory" },
            { id: "sd-p11-c4", label: "Chuẩn bị 3 câu chuyện thật (STAR) về quyết định kỹ thuật, sự cố và dẫn dắt team", type: "theory" },
            { id: "sd-p11-c5", label: "Viết 1 bài hoặc làm 1 video giải thích một bài thiết kế (nối với youtube-channel/)", type: "theory" },
          ],
          personalWorkspaceExample: {
            title: "Câu chuyện STAR từ Personal Workspace",
            content:
              "Ví dụ câu chuyện STAR: Sự cố rò rỉ bộ nhớ khi render clip Remotion trên worker máy chủ cá nhân -> Hành động: Cách ly tiến trình con, gắn memory limit và timeout cho ffmpeg -> Kết quả: Hệ thống chạy liên tục 30 ngày không crash, giảm 60% thời gian xử lý video.",
          },
          keyTakeaways: [
            "Tuyệt đối không lao vào vẽ chi tiết ngay ở phút đầu tiên; luôn dành ít nhất 5 phút để làm rõ phạm vi và yêu cầu.",
          ],
          commonPitfallsOrTradeoffs: [
            "Bảo thủ, cố chấp bảo vệ thiết kế của mình khi người phỏng vấn đã đưa ra gợi ý gợi mở hoặc chỉ ra lỗ hổng hiển nhiên.",
          ],
          exercisesOrSelfCheck: [
            "Thực hiện 3 buổi Mock Interview ghi âm lại: nghe lại để đánh giá ngữ điệu, từ ngữ chuyên ngành và cách phân bổ thời gian.",
          ],
        },
      ],
    },
    {
      id: "sd-capstone",
      trackId: "system-design",
      number: "capstone",
      title: "Capstone: Personal Workspace ở Quy mô SaaS (100k Users)",
      week: "Capstone",
      description: "Bản thiết kế toàn diện nâng cấp Personal Workspace thành nền tảng SaaS Multi-tenant cho 100.000 người dùng.",
      lessons: [
        {
          id: "sd-capstone-spec",
          trackId: "system-design",
          sectionId: "sd-capstone",
          sectionTitle: "Capstone: Personal Workspace ở Quy mô SaaS",
          week: "Capstone",
          title: "Đề bài Capstone: Thiết kế SaaS Multi-tenant 100k Users",
          type: "capstone",
          estimatedDuration: "6–8 giờ",
          sourceReference: {
            file: "system-design-study-plan.md",
            heading: "## Capstone: design doc cho Personal Workspace ở quy mô SaaS",
          },
          objectives: [
            "Vận dụng toàn bộ kiến thức của 11 phần để thiết kế một hệ thống SaaS hoàn chỉnh cho Personal Workspace.",
            "Quy mô: 100.000 người dùng thuộc nhiều tổ chức (Multi-tenant), có module Tasks, YouTube Studio (render video dài) và AI Agent.",
            "Trình bày design doc trong 45 phút đóng vai Staff Engineer và trả lời các câu hỏi phản biện sâu sắc.",
          ],
          theoryOverview:
            "Bản thiết kế Capstone là minh chứng tối thượng cho năng lực Senior Full-stack: 1. Yêu cầu FR, NFR và cam kết SLO (99.9% uptime, p95 < 200ms). 2. Bảng ước lượng tài nguyên: 2000 QPS Peak, 5TB storage/năm. 3. Hợp đồng API REST/gRPC. 4. Data Model multi-tenant với PostgreSQL RLS. 5. Sơ đồ kiến trúc tổng thể kèm Redis Cache, RabbitMQ/Kafka, và worker pool. 6. Threat Model và RBAC. 7. Kế hoạch Deploy Canary, Observability và Disaster Recovery.",
          theoryChecklist: [
            { id: "sd-cap-c1", label: "Yêu cầu chức năng, phi chức năng và SLO", type: "theory" },
            { id: "sd-cap-c2", label: "Ước lượng QPS, dung lượng, chi phí mỗi tháng", type: "theory" },
            { id: "sd-cap-c3", label: "Hợp đồng API cho các module chính", type: "theory" },
            { id: "sd-cap-c4", label: "Mô hình dữ liệu multi-tenant và cách tách dữ liệu", type: "theory" },
            { id: "sd-cap-c5", label: "Sơ đồ kiến trúc tổng thể, chỗ cache, hàng đợi, job nền", type: "theory" },
            { id: "sd-cap-c6", label: "Xác thực, phân quyền và threat model", type: "theory" },
            { id: "sd-cap-c7", label: "Chiến lược deploy, observability, backup và khôi phục", type: "theory" },
            { id: "sd-cap-c8", label: "Migration plan từ hệ thống hiện tại, theo từng đợt", type: "theory" },
            { id: "sd-cap-c9", label: "Các ADR cho quyết định chính và mục 'nếu tải gấp 10'", type: "theory" },
          ],
          keyTakeaways: [
            "Hệ thống xuất sắc là hệ thống đơn giản nhất có thể đáp ứng trọn vẹn yêu cầu và có lộ trình tiến hóa rõ ràng khi tải tăng gấp 10.",
          ],
          commonPitfallsOrTradeoffs: [
            "Đưa vào quá nhiều công nghệ phức tạp (Kubernetes, Kafka, Cassandra, Elasticsearch) khi bài toán chỉ cần PostgreSQL + Redis + Docker Swarm.",
          ],
          exercisesOrSelfCheck: [
            "Nếu người dùng tải video tăng đột biến gấp 10 lần trong 1 tuần (10x spike), thành phần nào sẽ bị nghẽn đầu tiên và bạn xử lý thế nào?",
          ],
        },
      ],
    },
    {
      id: "sd-appendix-a",
      trackId: "system-design",
      number: "appendix-a",
      title: "Phụ lục A: 10 Bài thiết kế kinh điển",
      week: "Phụ lục",
      description: "Thực hành thiết kế 10 bài toán kinh điển trong phỏng vấn System Design theo khung chuẩn Senior.",
      lessons: [
        {
          id: "sd-app-url-shortener",
          trackId: "system-design",
          sectionId: "sd-appendix-a",
          sectionTitle: "Phụ lục A: 10 Bài thiết kế kinh điển",
          week: "Phụ lục A",
          title: "Bài thiết kế 1: Thiết kế Dịch vụ Rút gọn URL (TinyURL / Bitly)",
          type: "practice",
          estimatedDuration: "2 giờ",
          sourceReference: {
            file: "system-design-study-plan.md",
            heading: "## Phụ lục A: bài thiết kế kinh điển - Rút gọn URL",
          },
          objectives: [
            "Thiết kế dịch vụ rút gọn URL có độ trễ đọc cực thấp (p99 < 20ms) và tỷ lệ đọc/ghi 100:1.",
            "Chọn thuật toán sinh mã: Base62 Encoding vs MD5/SHA-256 vs Range Key Generator Service (KGS).",
          ],
          theoryOverview:
            "Hệ thống gồm: API Gateway -> App Server -> Cache (Redis/Memcached) -> NoSQL Key-Value Store (DynamoDB / Cassandra) hoặc SQL có Partition. Sử dụng KGS sinh sẵn các chuỗi Base62 (7 ký tự = 3.5 nghìn tỷ URLs) để loại bỏ xung đột hash.",
          keyTakeaways: ["Tỷ lệ đọc áp đảo (100:1) khiến việc caching 20% URL hot nhất giải quyết được 80% lưu lượng truy cập."],
          commonPitfallsOrTradeoffs: ["Xung đột hash khi dùng MD5 rút gọn chuỗi."],
          exercisesOrSelfCheck: ["Tại sao nên dùng mã HTTP 302 thay vì 301 khi chuyển hướng URL nếu cần thu thập số liệu phân tích (analytics)?"],
        },
        {
          id: "sd-app-rate-limiter",
          trackId: "system-design",
          sectionId: "sd-appendix-a",
          sectionTitle: "Phụ lục A: 10 Bài thiết kế kinh điển",
          week: "Phụ lục A",
          title: "Bài thiết kế 2: Thiết kế Rate Limiter Phân tán",
          type: "practice",
          estimatedDuration: "2 giờ",
          sourceReference: {
            file: "system-design-study-plan.md",
            heading: "## Phụ lục A: bài thiết kế kinh điển - Rate limiter",
          },
          objectives: [
            "Thiết kế middleware giới hạn tốc độ truy cập API bảo vệ hệ thống khỏi DDOS và lạm dụng.",
            "So sánh các thuật toán: Token Bucket, Leaky Bucket, Fixed Window, Sliding Window Log, Sliding Window Counter.",
          ],
          theoryOverview:
            "Đặt Rate Limiter tại tầng Reverse Proxy / API Gateway. Lưu trữ bộ đếm trên Redis bằng cấu trúc Hash và Sorted Set (ZSET) với Redis Lua Script để đảm bảo tính nguyên tử (Atomic execution) chống Race Condition.",
          keyTakeaways: ["Token Bucket là thuật toán linh hoạt nhất vì cho phép một lượng truy cập đột biến (burst traffic) vừa phải."],
          commonPitfallsOrTradeoffs: ["Race condition giữa lúc đọc bộ đếm và tăng bộ đếm trong Redis nếu không dùng Lua script."],
          exercisesOrSelfCheck: ["Làm thế nào để đồng bộ Rate Limiter giữa nhiều cụm server phân tán đa vùng (Multi-region)?"],
        },
        {
          id: "sd-app-news-feed",
          trackId: "system-design",
          sectionId: "sd-appendix-a",
          sectionTitle: "Phụ lục A: 10 Bài thiết kế kinh điển",
          week: "Phụ lục A",
          title: "Bài thiết kế 3: Thiết kế Hệ thống News Feed (Facebook / Twitter)",
          type: "practice",
          estimatedDuration: "2 giờ",
          sourceReference: {
            file: "system-design-study-plan.md",
            heading: "## Phụ lục A: bài thiết kế kinh điển - News feed / timeline",
          },
          objectives: [
            "So sánh hai mô hình cốt lõi: Fan-out-on-write (Push Model) vs Fan-out-on-read (Pull Model).",
            "Xử lý bài toán Người nổi tiếng (Celebrity Problem): khi tài khoản có 100 triệu người theo dõi đăng bài.",
          ],
          theoryOverview:
            "Áp dụng kiến trúc lai (Hybrid Approach): Với người dùng thông thường, dùng Push Model (fan-out ghi sẵn vào timeline cache của bạn bè). Với Celebrity (nhiều followers), dùng Pull Model (chỉ nạp khi người theo dõi mở app), kết hợp trộn bài viết tại client.",
          keyTakeaways: ["Mô hình lai giải quyết trọn vẹn điểm nghẽn của cả Push và Pull."],
          commonPitfallsOrTradeoffs: ["Push model làm nghẽn hàng đợi khi tài khoản triệu follower đăng bài."],
          exercisesOrSelfCheck: ["Thiết kế bảng feed trong Redis: cấu trúc dữ liệu nào phù hợp nhất để phân trang feed theo thời gian?"],
        },
        {
          id: "sd-app-more-classics",
          trackId: "system-design",
          sectionId: "sd-appendix-a",
          sectionTitle: "Phụ lục A: 10 Bài thiết kế kinh điển",
          week: "Phụ lục A",
          title: "Bài thiết kế 4–10: Chat, Notification, Search, Video, Editor, Offline, Payment",
          type: "practice",
          estimatedDuration: "6 giờ",
          sourceReference: {
            file: "system-design-study-plan.md",
            heading: "## Phụ lục A: bài thiết kế kinh điển",
          },
          objectives: [
            "Chat Realtime: WebSocket Gateway, Redis Pub/Sub, Cassandra lưu lịch sử tin nhắn.",
            "Notification System: Hàng đợi ưu tiên, Push Notification Services (APNs, FCM), phòng chống spam.",
            "Search & Autocomplete: Cấu trúc Trie trong RAM kết hợp ElasticSearch / Inverted Index.",
            "Video Streaming: Transcoding pipeline (DASH/HLS), CDN phân phối video chunks adaptive bitrate.",
            "Collaborative Editor: CRDT (Conflict-free Replicated Data Types) vs OT (Operational Transformation).",
            "Offline-first Sync: Client SQLite/IndexedDB, Đồng bộ hai chiều và giải quyết xung đột.",
            "Payment & Booking: Two-Phase Commit, SAGA pattern, Distributed Lock chống overbooking vé.",
          ],
          theoryOverview:
            "Tập hợp 7 bài toán kinh điển hoàn thiện tư duy thiết kế hệ thống Senior. Mỗi bài toán đều tuân thủ khung chuẩn: Yêu cầu -> Ước lượng -> Hợp đồng API -> Mô hình dữ liệu -> Sơ đồ kiến trúc -> Đi sâu vào nút thắt -> Đánh đổi kỹ thuật -> Kế hoạch khi tải gấp 10.",
          keyTakeaways: [
            "Mọi hệ thống lớn đều được lắp ghép từ các khối nền tảng cơ bản: Cache, Queue, Database và Gateway.",
          ],
          commonPitfallsOrTradeoffs: [],
          exercisesOrSelfCheck: [
            "Chọn 2 bài bất kỳ trong số 7 bài trên, tự thiết kế hoàn chỉnh theo khung chuẩn và lưu vào exercises/.",
          ],
        },
      ],
    },
    {
      id: "sd-appendix-b",
      trackId: "system-design",
      number: "appendix-b",
      title: "Phụ lục B: 12 Câu hỏi phỏng vấn Senior Full-stack",
      week: "Phụ lục",
      description: "Bộ 12 câu hỏi phỏng vấn hóc búa nhất dành cho vị trí Senior Full-stack kèm hướng dẫn trả lời chuyên sâu.",
      lessons: [
        {
          id: "sd-qa-1-6",
          trackId: "system-design",
          sectionId: "sd-appendix-b",
          sectionTitle: "Phụ lục B: 12 Câu hỏi phỏng vấn Senior Full-stack",
          week: "Phụ lục B",
          title: "Bộ câu hỏi 1–6: Rendering, Idempotency, Concurrency, Microservices, Migration, Cache Invalidation",
          type: "interview-question",
          estimatedDuration: "3 giờ",
          sourceReference: {
            file: "system-design-study-plan.md",
            heading: "## Phụ lục B: câu hỏi phỏng vấn Senior Full-stack (câu 1–6)",
          },
          objectives: [
            "1. Chọn SSR, SSG hay CSR cho một trang thế nào? (Cân nhắc SEO, cá nhân hóa, TTFB và chi phí server).",
            "2. Thiết kế API để client retry an toàn thế nào? (Idempotency key, phân loại lỗi tạm/vĩnh viễn, jitter).",
            "3. Hai người cùng sửa một bản ghi thì xử lý sao? (OCC version/ETag vs CRDT/OT).",
            "4. Khi nào nên tách Microservice? (Ranh giới nghiệp vụ, team độc lập vs chi phí duy trì).",
            "5. Đổi schema bảng lớn mà không downtime thế nào? (Expand/Contract 4 bước).",
            "6. Cache Invalidation: làm sao để không trả dữ liệu cũ? (Event-driven purge, TTL, stampede lock).",
          ],
          theoryOverview:
            "Bộ câu hỏi kiểm tra chiều sâu kiến thức thực chiến. Trả lời xuất sắc là nêu được bản chất kỹ thuật, các giải pháp thay thế và nói rõ lý do chọn kèm ví dụ thực tế.",
          keyTakeaways: [
            "Không bao giờ đưa ra câu trả lời 'tuyệt đối'; luôn mở đầu bằng 'Tùy thuộc vào bối cảnh (It depends)...' và nêu rõ các biến số phụ thuộc.",
          ],
          commonPitfallsOrTradeoffs: [],
          exercisesOrSelfCheck: [
            "Tự trả lời câu 2: Thiết kế bảng Idempotency Key trong PostgreSQL và vẽ luồng kiểm tra của middleware.",
          ],
        },
        {
          id: "sd-qa-7-12",
          trackId: "system-design",
          sectionId: "sd-appendix-b",
          sectionTitle: "Phụ lục B: 12 Câu hỏi phỏng vấn Senior Full-stack",
          week: "Phụ lục B",
          title: "Bộ câu hỏi 7–12: Message Queue, Session vs JWT, Multi-tenant, Debug Latency, Rollback, Nợ Kỹ Thuật",
          type: "interview-question",
          estimatedDuration: "3 giờ",
          sourceReference: {
            file: "system-design-study-plan.md",
            heading: "## Phụ lục B: câu hỏi phỏng vấn Senior Full-stack (câu 7–12)",
          },
          objectives: [
            "7. Đảm bảo một message chỉ có tác dụng một lần thế nào? (At-least-once + Idempotent consumer).",
            "8. Session hay JWT? (Đánh đổi thu hồi phiên tức thì vs stateless mở rộng).",
            "9. Tách dữ liệu Multi-tenant thế nào? (Shared DB with RLS vs Separate Schema vs Separate DB).",
            "10. Trang chậm ở production thì điều tra thế nào? (RUM, APM trace, phân tách Network, Server, DB).",
            "11. Deploy làm hỏng production thì làm gì? (Rollback ngay lập tức -> Điều tra sau -> Postmortem).",
            "12. Thuyết phục team trả nợ kỹ thuật thế nào? (Gắn với số liệu kinh doanh, trích 20% mỗi sprint).",
          ],
          theoryOverview:
            "Tập trung vào khía cạnh vận hành, bảo mật và khả năng lãnh đạo kỹ thuật của ứng viên cấp Senior.",
          keyTakeaways: [
            "Senior Engineer chịu trách nhiệm trọn vẹn cho sản phẩm từ khâu ý tưởng đến khi vận hành ổn định trên production.",
          ],
          commonPitfallsOrTradeoffs: [],
          exercisesOrSelfCheck: [
            "Tự trả lời câu 10: Giả sử TTFB tăng từ 100ms lên 3000ms sau một đợt deploy, bạn sẽ dùng công cụ nào và kiểm tra các log/metric gì đầu tiên?",
          ],
        },
      ],
    },
  ],
}
