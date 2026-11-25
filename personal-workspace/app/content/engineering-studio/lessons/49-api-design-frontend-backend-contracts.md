# Phần 3: API và hợp đồng frontend–backend

Thiết kế hợp đồng giao tiếp chuẩn xác, idempotency key, concurrency control và đồng bộ realtime.

> **Thời gian:** Tuần 4–5

## Mục tiêu

- So sánh và chọn lựa chính xác giữa REST, GraphQL, gRPC và tRPC theo bối cảnh bài toán.
- Thiết kế tài nguyên, phân trang Cursor-based vs Offset-based.
- Cơ chế Idempotency Key bảo vệ các thao tác ghi khỏi bị thực thi lặp lại.
- Optimistic Concurrency Control bằng Version/ETag chống xung đột ghi đè dữ liệu (Lost Update).
- Contract-first development: OpenAPI specification, tự động sinh type cho client.
- Giao thức Realtime: WebSocket, Server-Sent Events (SSE), Long Polling.
- Viết bản hợp đồng OpenAPI 3.1 hoàn chỉnh cho một module nghiệp vụ.
- Viết test case tự động giả lập gửi trùng request và kiểm tra xử lý xung đột đồng thời.

## Thiết kế API: REST, GraphQL, gRPC, Idempotency & Concurrency

> **Thời lượng:** 4 giờ

Hợp đồng API xác định ranh giới giao tiếp giữa các hệ thống và cần được tiến hóa theo chính sách tương thích ngược. Trong kiến trúc phân tán, mạng không bao giờ đáng tin cậy: client có thể gửi lại request nhiều lần do timeout. Nếu API không idempotent, người dùng sẽ bị trừ tiền hai lần hoặc tạo task trùng. Phân trang bằng offset sẽ bị sót hoặc lặp bản ghi khi có dữ liệu mới chèn vào; Cursor-based pagination với thứ tự ổn định và khóa phân xử duy nhất giúp tránh dịch chuyển vị trí do insert trước cursor; vẫn phải xác định hành vi khi khóa sắp xếp thay đổi hoặc cần snapshot nhất quán.

### Sơ đồ Luồng Xử lý Idempotency & Optimistic Concurrency Control (OCC)

*Chống duplicate request khi mạng retry và chống ghi đè dữ liệu (Lost Update)*

```mermaid
flowchart LR
  step1["Client gửi Request có Key & Version (HTTP Headers)"]
  step2["Redis Distributed Lock (Redis SETNX)"]
  step3["Database Version Check (OCC) (Optimistic Lock)"]
  step4["Xác thực Số hàng Cập nhật (Atomic Check)"]
  step5["Lưu Cache Response & Hoàn tất (200 OK)"]
  step1 --> step2 --> step3 --> step4 --> step5
```

**Chi tiết các bước:**
- **Bước 1: Client gửi Request có Key & Version** (HTTP Headers): Request kèm header Idempotency-Key: uuid-v4 và payload chứa current version = 3.
- **Bước 2: Redis Distributed Lock** (Redis SETNX): Server gọi Redis SETNX với key 'idemp:{uuid}'. Nếu đang xử lý -> Trả 409 Conflict. Nếu đã hoàn thành -> Replay kết quả cũ.
- **Bước 3: Database Version Check (OCC)** (Optimistic Lock): Thực thi UPDATE tasks SET status='running', version = version + 1 WHERE id=123 AND version=3.
- **Bước 4: Xác thực Số hàng Cập nhật** (Atomic Check): Nếu rows_affected == 1 -> Thành công! Nếu rows_affected == 0 -> Có người đã sửa trước đó, rollback và trả 412 Precondition Failed.
- **Bước 5: Lưu Cache Response & Hoàn tất** (200 OK): Commit dữ liệu vào Postgres, cache response vào Redis trong 24h và trả kết quả cho client an toàn.

### Danh mục trọng tâm
- [ ] REST, GraphQL, gRPC, tRPC: ưu nhược, khi nào chọn cái nào
- [ ] Thiết kế tài nguyên, phân trang (offset, cursor), lọc, sắp xếp
- [ ] Định dạng lỗi thống nhất, mã HTTP đúng nghĩa
- [ ] Idempotency key, retry an toàn, optimistic concurrency (version, ETag)
- [ ] Versioning API và tương thích ngược
- [ ] Contract-first: OpenAPI/schema, sinh type cho client, validate ở ranh giới tin cậy
- [ ] Backend for Frontend (BFF), API gateway
- [ ] Realtime: WebSocket, SSE, long polling; khi nào dùng cái nào

### Ví dụ thực tế: Claim Task có Kiểm tra Version trong Personal Workspace

Trong API Tasks của Personal Workspace (`src/modules/tasks/`): Khi một agent (Antigravity, Codex) claim một task, câu lệnh cập nhật kiểm tra `version = expectedVersion`. Nếu hai agent cùng claim một task, transaction của người thứ hai sẽ thất bại do version đã tăng lên, bảo đảm không bao giờ có 2 agent cùng thực thi một ticket.

### Điểm cốt lõi
- Offset pagination `OFFSET 1000000` khiến database phải quét qua 1 triệu dòng trước khi lấy dữ liệu; Cursor pagination dùng index nhảy thẳng tới vị trí cần đọc.
- Luôn phân biệt lỗi tạm thời (503, 429 -> có thể retry có backoff) và lỗi vĩnh viễn (400, 403, 422 -> không retry nguyên request nếu chưa thay đổi điều kiện gây lỗi).

### Cạm bẫy & Đánh đổi
- GraphQL giải quyết over-fetching cho mobile nhưng khiến việc cache ở CDN tầng HTTP trở nên cực kỳ khó khăn nếu triển khai mọi query bằng POST. GraphQL cũng có thể dùng GET cho query và persisted queries để hỗ trợ cache, kèm cache key và kiểm tra quyền phù hợp.

## OpenAPI Contract & Test Chống Ghi Đè Trùng

> **Thời lượng:** 3 giờ

Thực hiện theo tiêu chuẩn OpenAPI, sinh ra TypeScript interfaces cho frontend, tích hợp middleware kiểm tra Idempotency-Key và xử lý mã lỗi HTTP 409 Conflict.

### Điểm cốt lõi
- Contract-first giúp frontend và backend có thể phát triển song song bằng mock server ngay từ ngày đầu tiên.

## Từ vựng kỹ thuật

| Thuật ngữ | Tiếng Việt | Định nghĩa |
|---|---|---|
| **Idempotency (Tính bất biến khi thực thi lặp lại)** | Tính lũy đẳng bảo vệ dữ liệu chống thực thi trùng lặp | Đặc tính cho phép một yêu cầu mạng được gửi nhiều lần mà không làm thay đổi trạng thái hệ thống sau lần thành công đầu tiên. Rất quan trọng khi xử lý thanh toán, trừ tiền hoặc tạo bản ghi khi mạng chập chờn. |
| **Optimistic Concurrency Control (OCC)** | Kiểm soát đồng thời lạc quan dựa trên phiên bản | Thay vì khóa hàng trong database (Pessimistic Locking), hệ thống gán một số version hoặc ETag cho mỗi bản ghi. Khi ghi đè, câu lệnh SQL kiểm tra WHERE version = expectedVersion. Nếu version đã bị người khác tăng lên, server từ chối và yêu cầu client nạp lại dữ liệu. |

## Code mẫu

### Middleware minh họa xử lý Idempotency Key với Redis

*Ví dụ cơ chế khóa và replay; chưa đủ để bảo vệ thanh toán trong production*

```typescript
import { NextResponse } from "next/server"

export async function withIdempotency(req: Request, handler: () => Promise<Response>) {
  const key = req.headers.get("Idempotency-Key")
  if (!key) return NextResponse.json({ error: "Missing Idempotency-Key" }, { status: 400 })

  const lockKey = `idemp:lock:${key}`
  const resultKey = `idemp:res:${key}`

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
}
```

Ví dụ dùng Redis SET NX (Set if Not Exists), Lock TTL 60 giây và lưu kết quả replay 24 giờ. `redis` là adapter giả định cần được cung cấp khi tích hợp. Khóa phải có token sở hữu và được xóa bằng compare-and-delete; nếu khóa hết hạn giữa chừng, `del` trong `finally` có thể xóa khóa của request khác. Cần ràng buộc key với người dùng/tenant, endpoint và hash payload; lưu cả status, headers cần thiết và trạng thái xử lý. Khoảng trống giữa commit DB và lưu Redis vẫn có thể tạo tác dụng lặp sau crash. Với thao tác quan trọng, lưu bản ghi idempotency bền vững cùng transaction nghiệp vụ hoặc dùng cơ chế tương đương; replay cache đơn thuần không bảo đảm exactly-once.

### Optimistic Concurrency Control (OCC) với Prisma / SQL

*Chống mất dữ liệu (Lost Update) khi 2 người cùng sửa một bản ghi*

```typescript
export async function claimTaskWithOCC(taskId: string, expectedVersion: number, workerId: string) {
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
}
```

Thực hiện update có điều kiện phiên bản (WHERE version = expectedVersion). Nếu không khớp chứng tỏ bản ghi đã bị thay đổi.

## Thực hành

### Sản phẩm bàn giao: API có hợp đồng OpenAPI, type sinh tự động, idempotency và xử lý xung đột ghi
Mã nguồn và test suite chứng minh chống duplicate request khi mạng chập chờn.

## Kiểm tra tự đánh giá

1. Hãy viết cấu trúc một bảng `idempotency_keys` trong PostgreSQL: gồm các cột nào, lưu trạng thái gì và TTL bao lâu?
2. UUIDv7 sắp xếp gần theo thời gian có lợi gì so với UUIDv4 khi làm khóa cursor? Khi nào cần cursor ghép `(createdAt, id)`, và vì sao UUIDv7 không thay thế quy tắc ORDER BY ổn định?

## Tài liệu tham khảo
- Nguồn: system-design-study-plan.md (## Phần 3: API và hợp đồng frontend–backend (tuần 4–5))
- Nguồn: system-design-study-plan.md (## Phần 3: API và hợp đồng frontend–backend (tuần 4–5) - Việc cần xong)

## Liên quan

- [Bài 09: API Integration & State Management](/engineering-studio/lessons/09)
- [Bài 14: Senior Frontend System Design](/engineering-studio/lessons/14)
- [Bài 21: Distributed Systems Fundamentals](/engineering-studio/lessons/21)
- [Bài 39: Advanced API Design](/engineering-studio/lessons/39)
