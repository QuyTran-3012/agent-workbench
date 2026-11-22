> **Nguồn:** Nội dung tổng hợp từ tài liệu 14 bài đã có. Chưa phải bản chép nguyên văn hay giáo trình được kiểm chứng toàn diện.

# BÀI 13. PRODUCTION & DEVOPS ENGINEERING

## 1. Lý thuyết cốt lõi

**Production engineering:** Reliability, security, performance, observability, recoverability và deployability. Một Docker container không tự tạo HA; single-server vẫn là single point of failure.

**Docker:** Image, container, Dockerfile, registry, volume, network, Compose. Multi-stage builds tách build dependencies khỏi runtime; `.dockerignore` ngăn rò rỉ local artifacts. Service-to-service networking dùng Compose DNS service name, không phải `localhost` của container khác. PostgreSQL cần persistent volume và tested backups.

**Reverse proxy:** Nginx xử lý TLS termination, routing và static assets. SSE cần `text/event-stream`, kiểm tra proxy buffering, read timeout, heartbeats và connection limits. HTTPS cần trust boundary phù hợp (đặc biệt khi có tunnel/proxy).

**CI/CD:** PR → lint/typecheck → unit/integration/contract/E2E → immutable build → scan → staging smoke → controlled production rollout → monitoring/rollback. Continuous Delivery khác Continuous Deployment. Pin dependencies, protect secrets, least privilege CI permissions.

**Deployment:** Recreate đơn giản nhưng có downtime; rolling cần readiness; blue-green dùng hai môi trường; canary tăng traffic theo đợt. **Database migration:** Expand → compatible app → backfill → switch readers → contract; app rollback không tự rollback schema/data.

**Health checks:** Liveness = process còn sống; readiness = có thể nhận traffic. **Graceful shutdown:** ngừng nhận requests/jobs, drain connections, hoàn thành/bàn giao công việc trong timeout; idempotency vẫn cần cho retry. **Secrets:** Không đặt API key trong `VITE_*` hoặc frontend bundle.

**Observability:** Structured logs, metrics, traces, correlation IDs. **SLI** là phép đo, **SLO** là mục tiêu, **SLA** là cam kết. **RPO** là mức mất dữ liệu chấp nhận, **RTO** là thời gian phục hồi mục tiêu. Backups phải được restore thử. **Security hardening:** TLS, CSP, backend authorization, non-root/minimal images, dependency scanning, firewall, incident response.

## 2. Code & cấu hình thực hành

```dockerfile
FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginx:alpine
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
```

```yaml
# CI mẫu: scripts phải tồn tại trong project
name: Frontend CI
on: [pull_request]
jobs:
  test:
    runs-on: ubuntu-latest
    permissions:
      contents: read
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
      - run: npm ci
      - run: npm run lint
      - run: npx tsc --noEmit
      - run: npx vitest run
      - run: npm run build
```

```nginx
# Trích đoạn SSE route; production cần TLS, auth và proxy network đúng.
location /events {
    proxy_pass http://api:3000;
    proxy_http_version 1.1;
    proxy_set_header Connection "";
    proxy_buffering off;
    proxy_read_timeout 1h;
}
```

## 3. 15 Production Cases

| # | Sự cố | Nguyên nhân | Giải pháp |
|---|---|---|---|
| 1 | API không kết nối PostgreSQL | Sai Docker hostname | Compose service DNS |
| 2 | SSE delay trên production | Proxy buffering | Streaming config |
| 3 | CI fail nhưng local pass | Khác dependencies/env | `npm ci`, lockfile, pin runtime |
| 4 | Release tăng HTTP 500 | Regression | Monitor + rollback |
| 5 | Rollback code không chạy | Breaking DB migration | Expand-and-contract |
| 6 | Worker tạo kết quả trùng | Restart/retry | Graceful shutdown + idempotency |
| 7 | API key lộ | Secret trong bundle | Server-side proxy + rotate |
| 8 | PostgreSQL hết disk | Không capacity alert | Monitoring/retention |
| 9 | Backup không restore được | Không restore drill | Test recovery |
| 10 | User gọi API trái quyền | UI-only permission | Backend authorization |
| 11 | Website 502 | Upstream không healthy | Logs/readiness |
| 12 | Container OOMKilled | Memory/resource exhaustion | Profiling/limits |
| 13 | JS chunk 404 sau deploy | Xóa assets cũ | Hashed assets retention |
| 14 | SSE connection leak | Không cleanup | Lifecycle management |
| 15 | Uploads mất sau recreate | Ephemeral filesystem | Persistent volume/object storage |

**Case chuyên sâu — schema migration:** Thay `tasks.status` bằng `execution_status` theo expand-and-contract. Giữ code cũ chạy được trong rollout; backfill; chuyển consumers; chỉ xóa field cũ khi an toàn.

**Case chuyên sâu — recovery:** Backup `pg_dump` hữu ích cho logical backups, nhưng mục tiêu RPO thấp có thể cần physical backup + WAL archiving/PITR. Kiểm tra restore với roles/extensions và đo RTO thật.

## 4. Từ vựng liên quan lý thuyết (IPA Mỹ)

| Từ | IPA Mỹ | Nghĩa / ngữ cảnh |
|---|---|---|
| Deployment | /dɪˈplɔɪ.mənt/ | Triển khai |
| Infrastructure | /ˈɪn.frəˌstrʌk.tʃɚ/ | Hạ tầng |
| Reliability | /rɪˌlaɪ.əˈbɪl.ə.ti/ | Độ tin cậy |
| Availability | /əˌveɪ.ləˈbɪl.ə.ti/ | Tính sẵn sàng |
| Rollback | /ˈroʊl.bæk/ | Quay về phiên bản trước |
| Downtime | /ˈdaʊn.taɪm/ | Thời gian gián đoạn |
| Monitoring | /ˈmɑː.nə.tɚ.ɪŋ/ | Giám sát |
| Incident | /ˈɪn.sə.dənt/ | Sự cố |
| Recovery | /rɪˈkʌv.ɚ.i/ | Khôi phục |
| Redundancy | /rɪˈdʌn.dən.si/ | Dự phòng |
| Failover | /ˈfeɪlˌoʊ.vɚ/ | Chuyển sang hệ thống dự phòng |
| Migration | /maɪˈɡreɪ.ʃən/ | Di chuyển/chuyển schema |
| Container | /kənˈteɪ.nɚ/ | Container |
| Orchestration | /ˌɔːr.kəˈstreɪ.ʃən/ | Điều phối |
| Vulnerability | /ˌvʌl.nɚ.əˈbɪl.ə.ti/ | Lỗ hổng |
| Configuration | /kənˌfɪɡ.jəˈreɪ.ʃən/ | Cấu hình |
| Credential | /krəˈden.ʃəl/ | Thông tin xác thực |
| Readiness | /ˈred.i.nəs/ | Trạng thái sẵn sàng |
| Idempotency | /ˌaɪ.demˈpoʊ.tən.si/ | Tính an toàn khi lặp |
| Bottleneck | /ˈbɑː.təl.nek/ | Điểm nghẽn |

## 5. Cấu trúc câu tiếng Anh

- **Present Simple:** `The reverse proxy routes requests to the API.`
- **Passive:** `The application is deployed after tests pass.`
- **Present Perfect:** `We have deployed the new version to staging.`
- **Conditional:** `If the health check fails, the deployment will be stopped.`
- **Modal:** `We must protect production secrets.`
- **Cause:** `The service failed because the database ran out of disk space.`
- **Comparative:** `Blue-green deployment requires more resources than recreate deployment.`

## 6. Tự kiểm tra

1. Vì sao `localhost` trong API container không trỏ tới PostgreSQL container?
2. Vì sao SSE có thể bị delay sau Nginx?
3. Blue-green/canary khác recreate thế nào?
4. Vì sao code rollback không đủ khi migration phá backward compatibility?
5. RPO, RTO, SLI, SLO, SLA khác nhau ra sao?

---

<a id="bài-14"></a>


---

## Chuyên đề bổ sung — Production debugging lab

> 10 tình huống dưới đây là **kịch bản thực hành giả lập**, không phải sự cố đã được xác minh. Mỗi case có điểm kiểm tra và hướng xử lý để người học tự tái hiện.

### Lab case 01 — Container cannot reach DB
- **Tín hiệu:** Container cannot reach DB.
- **Giả thuyết nguyên nhân:** localhost used inside container.
- **Cách điều tra:** Docker logs/network; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Use service DNS.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 02 — SSE delayed
- **Tín hiệu:** SSE delayed.
- **Giả thuyết nguyên nhân:** Reverse proxy buffering.
- **Cách điều tra:** curl -N; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Disable buffering.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 03 — Release breaks old clients
- **Tín hiệu:** Release breaks old clients.
- **Giả thuyết nguyên nhân:** Schema incompatibility.
- **Cách điều tra:** Canary errors; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Expand-contract migrations.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 04 — Worker duplicate job
- **Tín hiệu:** Worker duplicate job.
- **Giả thuyết nguyên nhân:** At-least-once retry.
- **Cách điều tra:** Job audit; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Idempotency.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 05 — Secret in frontend bundle
- **Tín hiệu:** Secret in frontend bundle.
- **Giả thuyết nguyên nhân:** VITE env exposed.
- **Cách điều tra:** Inspect assets; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Server-only secrets.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 06 — Disk full
- **Tín hiệu:** Disk full.
- **Giả thuyết nguyên nhân:** Logs/backups unbounded.
- **Cách điều tra:** df/du; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Retention and alert.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 07 — Restore fails
- **Tín hiệu:** Restore fails.
- **Giả thuyết nguyên nhân:** Backups never tested.
- **Cách điều tra:** Restore drill; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Scheduled verification.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 08 — OOMKilled
- **Tín hiệu:** OOMKilled.
- **Giả thuyết nguyên nhân:** Memory limit exceeded.
- **Cách điều tra:** Container metrics; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Profile and right-size.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 09 — 502 after deploy
- **Tín hiệu:** 502 after deploy.
- **Giả thuyết nguyên nhân:** Readiness mismatch.
- **Cách điều tra:** Proxy logs; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Health checks.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

### Lab case 10 — Uploads lost
- **Tín hiệu:** Uploads lost.
- **Giả thuyết nguyên nhân:** Ephemeral container storage.
- **Cách điều tra:** Volume inspect; lưu bằng chứng trước khi sửa.
- **Hướng xử lý:** Durable object storage.
- **Xác nhận:** Tạo test tái hiện, kiểm tra hành vi trước/sau, đo regression và ghi lại trade-off.

## Bài thực hành tổng hợp
1. Chọn hai case trong Bài 13; viết một minimal reproduction và lưu bước tái hiện.
2. Thu thập logs, metrics hoặc profiler trace phù hợp; ghi giả thuyết và bằng chứng.
3. Đưa ra hai phương án sửa, giải thích vì sao chọn một phương án.
4. Viết regression test và production checklist cho lỗi đã chọn.

## Kiểm tra tự đánh giá
1. Giải thích cơ chế nền tảng bằng sơ đồ hoặc ví dụ.
2. Nêu ba dấu hiệu cho thấy vấn đề là bug logic, không phải vấn đề hạ tầng.
3. Mô tả quy trình tái hiện → quan sát → giả thuyết → thử nghiệm → xác nhận.
4. Trình bày một trade-off bằng tiếng Anh sử dụng “Although ... , ...”.
5. Trình bày root cause bằng tiếng Anh sử dụng “The issue occurred because ...”.

**Lưu ý chất lượng:** Đây là bản mở rộng thực hành của nội dung tổng hợp đã có. Những lab cases là kịch bản hướng dẫn; chưa có đủ 10 bài phân tích dài với code riêng cho từng case, và phần quiz cần tiếp tục phát triển.
