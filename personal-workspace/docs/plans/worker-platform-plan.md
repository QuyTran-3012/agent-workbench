# Kế hoạch chuẩn hóa worker với pg-boss

Ngày chốt: 2026-11-14. Trạng thái: đã chốt hướng kiến trúc và phạm vi; nền pg-boss `12.38.2` đã được thêm ở T1 (`ee5a18f`), các worker Studio và lớp realtime job chưa chuyển đổi.

Nguồn kiến trúc: [design-architecture.md](../../design-architecture.md), mục 7. Kế hoạch này chia việc triển khai và tiêu chí nghiệm thu, không thay nguồn kiến trúc.

## 1. Mục tiêu và phạm vi

Chuẩn hóa bộ máy hàng đợi bằng pg-boss trên PostgreSQL để bổ sung nhiều loại worker về sau. Chuyển Studio theo từng luồng, bắt đầu từ AI. Crawler tiếp tục chạy độc lập bằng cơ chế hiện có trong đợt đầu; sửa đầy đủ lỗi đã phát hiện trước khi đánh giá một đợt chuyển crawler riêng.

| Luồng | Queue dự kiến | Job đồng thời toàn hệ thống | Tiến trình |
|---|---|---:|---|
| Muse login / kiểm tra phiên | `studio-muse-session` | 1 | Riêng |
| Muse tạo clip | `studio-muse-clips` | 3 | Riêng |
| Render video | `studio-render` | 2 | Riêng |
| AI sinh / kiểm tra kịch bản | `studio-ai` | 3 | Riêng |
| Crawler | Giữ hàng đợi PostgreSQL hiện tại | Mặc định 2 source run, tối đa 4 | Riêng |

Tổng giới hạn Studio là 9 job. Ba job clip tương ứng tối đa ba video, mỗi video vẫn xử lý cảnh tuần tự. Các giá trị được cấu hình tập trung; tăng số tiến trình không được làm tăng giới hạn toàn hệ thống.

## 2. Bảng việc cần làm

| Mã | Công việc | Điều kiện hoàn thành |
|---|---|---|
| W01 | Chọn và ghim phiên bản pg-boss tương thích Node 22/PostgreSQL 17; xác minh API và migration của đúng phiên bản | Có ghi nhận phiên bản, cơ chế concurrency toàn hệ thống và phương án quản lý schema; không dựa vào API của nhánh master chưa phát hành |
| W02 | Thiết kế lớp queue dùng chung và registry các queue | Module mới đăng ký queue/handler theo hợp đồng chung; payload chỉ chứa ID/tham số cần thiết, không chứa credential |
| W03 | Tích hợp schema pg-boss và cách tạo job nhất quán với dữ liệu nghiệp vụ | Tạo trong cùng transaction nếu adapter tương thích, hoặc transactional outbox có đối soát; không để khoảng trống ghi DB thành công nhưng mất job |
| W04 | Chạy thử luồng AI với giới hạn toàn hệ thống 3 job | Nhiều tiến trình cạnh tranh vẫn không vượt 3; enqueue, thành công, lỗi, retry, hủy và phục hồi có kiểm thử |
| W05 | Chuyển các luồng Studio còn lại và tách bốn tiến trình | Login/check=1, clips=3, render=2, AI=3; mỗi luồng hoạt động khi luồng khác bị dừng hoặc crash |
| W06 | Sửa lỗi cao: quyền sở hữu mỗi lần chạy Studio | Mọi ghi kết quả nghiệp vụ kiểm tra token/thế hệ lần chạy; worker mất quyền không thể ghi đè kết quả lần chạy mới. pg-boss không thay thế bảo vệ ghi dữ liệu nghiệp vụ |
| W07 | Điều phối tài khoản Muse và chống job trùng video | Một tài khoản chỉ được một job login/check/clip dùng; thiếu tài nguyên thì chờ có backoff, không chiếm slot lâu hoặc thất bại ngay vì bận. Chống tạo clip/render trùng trên cùng video |
| W08 | Kiểm soát render và dừng tiến trình con | Giới hạn song song Remotion bên trong từng job; đo CPU/RAM khi hai render chạy. Hủy/shutdown dừng đúng Python, Chrome, Remotion và giải phóng khóa |
| W09 | Chuyển job cũ, retry và rollback | Có mapping ID, lịch sử/log và kết quả; mỗi job chỉ do một cơ chế nhận. Job đang chạy được drain trước cutover; retry lỗi tạm thời có giới hạn, không tự tạo trùng clip hay tác dụng phụ |
| W10 | Sửa lỗi cao: lease media item trong crawler | Không claim lô lớn rồi để item hết lease trước khi xử lý; kiểm tra kết quả cập nhật trước khi tăng bộ đếm hoặc công bố thành công |
| W11 | Sửa lỗi vừa: batch kẹt sau reaper và crawler thoát vì lỗi DB tạm thời | Tổng hợp batch sau thu hồi lease; vòng poll retry có backoff; tiến trình lỗi được supervisor khởi động lại |
| W12 | Sửa lỗi vừa: slot cron và test scheduler | Dùng slot thực tính từ cron; kiểm thử nhiều lần/ngày và lịch đối soát. Điều tra test tích hợp đang lỗi, không mặc định coi là lỗi sản phẩm hoặc bỏ test |
| W13 | Sửa lỗi vừa: giám sát worker | Heartbeat riêng từng tiến trình kể cả lúc rảnh; phân biệt idle/running/offline; quan sát queue, attempts, lỗi và job chờ tài nguyên; bảo vệ quyền truy cập trang quản trị |
| W14 | Cập nhật script vận hành và kiểm chứng tổng thể | Chạy/dừng/restart riêng từng luồng; dừng Studio không dừng crawler. Test cạnh tranh, crash, mất lease, hủy, retry và rollback trên DB test riêng; typecheck/lint/toàn bộ test/build đạt; cập nhật Graphify sau sửa code |
| W15 | Chốt mô hình sự kiện nghiệp vụ cho Studio và mapping ba loại ID | Phân biệt `studio_jobs.id`, ID job pg-boss và ID node/bước trên flow; quyết định stream theo job/video và bảng event riêng sau khi đối chiếu schema hiện có; không tạo lại bảng crawl hoặc bảng nội bộ pg-boss |
| W16 | Ghi trạng thái và event bền vững | Mỗi thay đổi trạng thái, progress hoặc attempt ghi cùng transaction với snapshot nghiệp vụ và `pg_notify` chỉ mang ID/cursor; có fencing thế hệ, idempotency và giới hạn tần suất progress |
| W17 | Snapshot, replay và đối soát queue | API đọc snapshot và event theo cursor có phân quyền; mất NOTIFY, worker crash, retry hoặc mất kết nối đều khôi phục được; chỉ báo hoàn tất khi trạng thái pg-boss cuối cùng đã được xác nhận |
| W18 | Gắn SSE và React Flow vào trạng thái thật | Tái sử dụng LISTEN/SSE hiện có sau khi SSE T2 được review; UI phân biệt overview queue/worker và chi tiết job/video, chỉ animate cạnh có ý nghĩa nghiệp vụ, không mở rộng đồ thị crawl vô hạn |
| W19 | Kiểm chứng realtime nhiều tiến trình và vận hành | Test commit/rollback, cursor, reconnect, hai backend, nhiều người xem, quyền truy cập, event trùng/đến trễ, retention và tải DB/SSE; đo số connection, queue lag và độ trễ event tới UI |

## 3. Quy tắc triển khai

- Giữ các bảng nghiệp vụ Studio và crawler làm nguồn của dữ liệu sản phẩm; pg-boss quản lý phân phối/lần chạy. Ghi rõ mapping, chủ sở hữu từng trạng thái và cơ chế đối soát, tránh hai nguồn trạng thái mâu thuẫn.
- Xác minh giới hạn concurrency của đúng bản pg-boss đã ghim. Concurrency cục bộ không đủ cho yêu cầu nhiều tiến trình; cơ chế nhóm hoặc slot toàn cục phải được chứng minh bằng test.
- Khóa tài khoản Muse dùng chung giữa hai queue session và clips; giới hạn nhóm riêng từng queue chưa đủ để bảo vệ chéo hai queue.
- Thiết kế theo khả năng thực thi lại: queue không bảo đảm tác dụng phụ bên ngoài chỉ xảy ra một lần. Có execution token và idempotency phù hợp cho từng handler.
- Không giữ transaction/khóa hàng trong suốt quá trình gọi AI, trình duyệt hoặc render. Cân đối connection pool cho web, bốn worker Studio, crawler và pg-boss; giới hạn tổng kết nối.
- Retry do lỗi tạm thời khác với người dùng bấm thử lại. Không retry tự động lỗi cấu hình/quyền hoặc đăng nhập cần tương tác nếu chưa có chính sách rõ ràng.
- Bốn tiến trình tách biệt cách ly crash của từng tiến trình; CPU/RAM/đĩa/PostgreSQL vẫn là tài nguyên chung. Chỉ cam kết mức cách ly tài nguyên đã cấu hình và kiểm chứng thực tế.
- Không di chuyển toàn bộ crawler sang pg-boss trong đợt này. Giữ lease, checkpoint, resume và scheduler hiện có; không chạy hai scheduler tạo cùng một lịch.
- Không đưa dashboard pg-boss ra mạng công khai theo mặc định. Không mở rộng quyền worker sang sandbox chạy code không tin cậy.

## 4. Thứ tự và nghiệm thu

- [ ] W01–W03: chốt tích hợp, transaction/outbox và cơ chế concurrency/fencing.
- [ ] W04: kiểm chứng luồng AI trước khi chuyển các luồng khác.
- [ ] W05–W09: chuyển Studio, xử lý tài nguyên và cutover/rollback.
- [ ] W10–W13: sửa crawler/scheduler và giám sát.
- [ ] W14: kiểm chứng tất cả luồng chạy đồng thời, cập nhật tài liệu vận hành.
- [ ] W15–W19: bổ sung realtime job theo mục 5; chỉ tích hợp với worker sau khi từng luồng nghiệp vụ được chuyển và phần SSE liên quan được review.

Kết quả audit ban đầu: 100/101 test liên quan đạt; một test tích hợp scheduler chưa xác định nguyên nhân. Đây là baseline ngày 2026-11-14, không phải kết quả nghiệm thu triển khai.

Tài liệu tham khảo cần đối chiếu với bản phát hành đã ghim: [pg-boss](https://github.com/timgit/pg-boss), [Workers](https://github.com/timgit/pg-boss/blob/master/docs/api/workers.md).

## 5. Kế hoạch realtime Batch Job trên nền hiện có

Đánh giá tài liệu “Quy trình Realtime Batch Job: pg-boss + PostgreSQL LISTEN/NOTIFY + SSE + React Flow” ngày 2026-11-14: bộ công nghệ **đủ**, không cần Redis chỉ để hiển thị tiến độ. Project đã ghim `pg-boss@12.38.2`, `pg@8.23.1`, `@xyflow/react@12.12.1`; realtime hiện có PostgreSQL LISTEN/NOTIFY, SSE snapshot + fallback poll 5 giây và React Flow cho màn AI Office. Đây là các thành phần đã có, **chưa phải** luồng realtime Studio hoàn chỉnh: SSE hiện chỉ gửi snapshot `init/update/complete`, không có event ID hay replay, còn flow crawl đang map từ snapshot. pg-boss chỉ điều phối job, không tự sinh tiến độ nghiệp vụ cho UI.

### Điều chỉnh tài liệu mẫu theo project

- Giữ `studio_jobs` làm nguồn trạng thái Studio; giữ `crawl_batches`, `crawl_source_runs`, `crawl_events` cho crawler. Không tạo bản sao chung `batch_runs`/`batch_job_runs` trước khi có một batch nghiệp vụ Studio thực sự. Thêm mapping ID pg-boss và event Studio bằng migration riêng, không sửa schema nội bộ `pgboss`. Phân biệt job nghiệp vụ, job queue, lần thử, video/batch và node UI.
- Thiết kế event log Studio dạng append-only với khóa ngoại/index theo stream và thứ tự, trạng thái, attempt, progress, timestamp và payload đã lọc dữ liệu nhạy cảm. Cursor phải có thứ tự **commit an toàn trong từng stream**: cấp sequence/version dưới khóa bản ghi stream cùng transaction, hoặc chứng minh cơ chế khác bằng test cạnh tranh. Không dùng đơn lẻ `BIGSERIAL` toàn cục với `WHERE id > cursor` làm cam kết không mất event giữa hai transaction commit ngược thứ tự. Snapshot trả watermark nhất quán với dữ liệu.
- Worker cập nhật snapshot nghiệp vụ + event trong transaction ngắn, gọi `pg_notify` cùng transaction với payload nhỏ chứa định danh stream/sequence. PostgreSQL chỉ giao NOTIFY sau commit; listener đọc event đã lưu. Không gọi dispatch trong RAM trước commit. Giữ fallback poll/reconciliation để NOTIFY mất không làm mất trạng thái. Tín hiệu của pg-boss để đánh thức **worker** là cơ chế khác với event nghiệp vụ cho **UI**.
- `processing_finished` chỉ nói handler đã xong. `completed`/`failed` cuối cùng phải được xác nhận từ trạng thái queue sau pg-boss ghi kết quả; xác minh API của bản 12.38.2 (`getJobById` hiện có) và thiết kế reconciler có giới hạn. Retry/attempt thất bại, hủy và job hết hạn là các trạng thái riêng. Event đến trễ không được ghi đè trạng thái thế hệ mới.
- SSE chỉ trả dữ liệu sau kiểm tra session và quyền sở hữu job/video. Dùng `id:`/cursor, replay sau snapshot và dedupe theo sequence; xử lý khoảng trống giữa subscribe và replay, cursor hết retention, reconnect, backpressure và giới hạn connection. Một listener `LISTEN` chuyên dụng trên mỗi backend instance là đủ; tính tổng pool của web + bốn Studio worker + crawler + listener.
- React Flow có hai mức: overview dùng số liệu tổng hợp queue/worker, chi tiết dùng bước nghiệp vụ của một video/job. Node thể hiện trạng thái/progress/attempt thật; edge chỉ animate khi phụ thuộc hoặc truyền dữ liệu đang thực thi theo workflow đã định nghĩa. Không dùng edge để minh họa đường mạng/DB nếu không có quan hệ nghiệp vụ.

### Thứ tự triển khai và ranh giới file

| Đợt | Phụ thuộc | Phần việc | Kiểm chứng bắt buộc |
|---|---|---|---|
| R1 — hợp đồng dữ liệu | T1 đã xong; review SSE T2 và khảo sát Studio T2–T4 | Chốt stream key, mapping ID, state machine, cursor/version, quyền truy cập và migration không phá dữ liệu | Có bảng mapping hiện tại → đề xuất, test thứ tự commit và rollback trên `personal_workspace_test` |
| R2 — event writer/observer | R1; worker AI T2 đã ổn định | Ghi snapshot + event + NOTIFY trong transaction; progress throttle; reconciler đối chiếu pg-boss sau handler, crash và retry | Rollback không phát event; hai worker không ghi lùi version; completed chỉ sau xác nhận queue |
| R3 — gateway | R2; SSE T2 đã review/merge | Mở rộng hạ tầng LISTEN/SSE hiện có cho Studio bằng endpoint snapshot + cursor/replay; không thay hợp đồng SSE crawl giữa chừng | Refresh, mất NOTIFY, reconnect, hai backend instance, phân quyền và cursor hết hạn |
| R4 — giao diện | R3; màn AI Office/crawl flow đang làm đã được review | Flow chi tiết Studio và overview queue/worker; map event vào node, progress, retry, lỗi, log; animation theo nghĩa cạnh | UI khớp DB sau reload, event trùng/đến trễ không đảo trạng thái, nhiều job không gây quá tải render |
| R5 — vận hành | R2–R4 và T7 cutover | Giới hạn event rate/retention, đo connection và độ trễ, chạy thử tải nhiều worker/SSE client, quan sát và rollback | Không mất trạng thái sau restart; DB/CPU/RAM trong ngưỡng đo thực tế; crawler và Studio vẫn độc lập |

R1/R2 có thể chuẩn bị ở module Studio riêng khi SSE T2 còn chờ review, nhưng mọi sửa `app/src/modules/realtime/`, API SSE crawl hoặc màn `ai-office-flow.tsx` phải đợi review/merge phần SSE hiện tại và giao một task có phạm vi file riêng. T5 crawler vẫn đang chạy; không dùng nó làm nền để sửa hợp đồng SSE crawl. W15–W19 là **kế hoạch bổ sung**, chưa được gán agent hay đánh dấu hoàn thành trong `.delegate/tasks/2026-11-14-worker-pg-boss/plan.md`.

## 6. Theo dõi

Người dùng điền bảng này khi theo dõi triển khai.

| Ngày | Hạng mục | Kết quả nghiệm thu | Vướng mắc / bước tiếp theo |
|---|---|---|---|
| | | | |
