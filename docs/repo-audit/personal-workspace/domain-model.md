# Mô hình nghiệp vụ (domain model)

[← Tổng quan repo](../README.md) · Nhãn bằng chứng: [chú giải](../README.md#nhãn-bằng-chứng)

## Hiện trạng ngắn

- App có bốn khu nghiệp vụ có trạng thái thật: **Tài khoản và quyền**, **Tasks**, **YouTube Studio**, **kho prompt (Resources)**. Roadmap là dữ liệu tĩnh trong code (`modules/roadmap/data/`), Today chỉ tổng hợp từ Tasks và Studio **[Code]**.
- Mỗi khu là một thư mục trong `src/modules/` với kiểu dữ liệu, kiểm quyền và truy vấn riêng. Chưa thấy tài liệu nào gọi đây là DDD (bounded context, aggregate…). Bản này chỉ mô tả cách code đang chia, không gán nhãn DDD **[Suy luận]**.
- Trạng thái lưu dạng chuỗi `text`. Tasks và crawl có CHECK ở DB; Studio và ApiProvider không có **[Code]** (migration). Danh sách trạng thái Studio nằm rải trong code, không có kiểu union chung cho video.

## Thuật ngữ

| Từ | Nghĩa |
|---|---|
| Entity | Một đối tượng có danh tính (id) sống qua nhiều lần sửa, ví dụ một Task. |
| Invariant | Điều luôn phải đúng, ví dụ "chỉ có một admin". Có thể giữ bằng ràng buộc DB hoặc bằng code. |
| State machine | Tập trạng thái và các bước chuyển hợp lệ giữa chúng. |
| Owner | Người dùng sở hữu bản ghi; phần lớn bảng có `userId` hoặc `ownerId`. |
| Optimistic concurrency | Gửi kèm `expectedVersion`; nếu bản ghi đã đổi version thì từ chối (CONFLICT) thay vì ghi đè. |
| Lease | Quyền tạm thời của một worker trên một run, có `leaseToken` và `leaseExpiresAt`; hết hạn thì worker khác được nhận. |
| Snapshot | Bản chụp bất biến của video (`StudioVideoSnapshot`) để render demo đúng nội dung tại thời điểm bấm. |

## Bảng thuật ngữ nghiệp vụ

| Thuật ngữ | Thực thể/symbol | Ghi chú |
|---|---|---|
| Người dùng, vai trò | `User.role` (`admin`/`user`), `banned` | `users_role_check`, `users_single_admin` **[Code]** |
| Module được cấp | `UserModule` (userId, slug) | Slug bật được: roadmap, tasks, youtube, resources (`modules/access/modules.ts`) |
| Ticket | `Task`, `ticketKey` dạng `TASK-001` | CHECK `^TASK-[0-9]{3,}$` |
| Agent được giao | `Task.assignedAgent` | antigravity, codex, claude hoặc tên tùy chọn (CHECK regex) |
| Video | `StudioVideo` (`index` theo user) | Ý tưởng, style, tỉ lệ 16:9/9:16, ngôn ngữ vi/en |
| Cảnh | `StudioScene`, `selectedClipId` | Thời lượng 5/10/15 s theo giới hạn Muse (`personal-workspace/memory.md`) **[Tài liệu]** |
| Clip | `StudioClip` (sceneId, version) | Bản dựng của cảnh qua Muse |
| Tài khoản Muse | `StudioMuseAccount` | Một tài khoản mặc định mỗi user (partial unique) |
| Job | `StudioJob` (type, lane, status) | Hàng đợi việc nền Studio |
| Demo render | `StudioDemoRender` + `StudioVideoSnapshot` | Render Remotion từ snapshot |
| Nguồn prompt | `PromptSource.key` | meigen, prompthero, prompts-chat, youmind (CHECK) |
| Prompt | `PromptEntry` (sourceId, sourceIdentity) | Có `PromptRevision` theo version |
| Đợt crawl | `CrawlBatch` → `CrawlSourceRun` → `CrawlWorkItem`, `CrawlEvent` | Có idempotencyKey, lease |
| Nhà cung cấp API | `ApiProvider`, `ApiProviderModel` | Key mã hóa AES-GCM (`modules/api-keys/secret.ts`) |

## Các thực thể chính theo khu

```mermaid
flowchart TB
  subgraph Access[Tài khoản và quyền]
    U[User] --> UM[UserModule]
    U --> S[Session/Account]
  end
  subgraph Tasks
    T[Task] --> TC[TaskComment]
    T --> TH[TaskHistory]
    T --> TCL[TaskChecklistItem]
    T --> TL[TaskTicketLabel] --> L[TaskLabel]
  end
  subgraph Studio[YouTube Studio]
    V[StudioVideo] --> SC[StudioScene] --> CL[StudioClip]
    V --> J[StudioJob]
    V --> SN[StudioVideoSnapshot] --> DR[StudioDemoRender]
    MA[StudioMuseAccount] --> V
  end
  subgraph Prompts[Kho prompt]
    PS[PromptSource] --> PE[PromptEntry] --> PR[PromptRevision]
    PE --> PM[PromptMedia] --> MED[MediaAsset]
    CB[CrawlBatch] --> CR[CrawlSourceRun] --> CW[CrawlWorkItem]
    CB --> CE[CrawlEvent]
  end
  U --> T
  U --> V
  U --> AP[ApiProvider] --> APM[ApiProviderModel]
```

Sơ đồ rút gọn từ `prisma/schema.prisma`; quan hệ đầy đủ ở [data-architecture.md](data-architecture.md#erd).

## Trạng thái

### Task

Sơ đồ HTML (archify): [vòng đời Task](diagrams/lifecycle-task.html).

`backlog → to_do → in_progress → in_review → done`, CHECK `tasks_status_check` **[Code]**.

- Claim (`claimTaskForUser`, `service.ts:604`) chuyển sang `in_progress`, kèm `expectedVersion` **[Code]**.
- Review: reviewer nhận task `in_review` thì `assignedAgent` chuyển sang reviewer, history giữ executor ở `oldValue`. Reject trả task về `to_do` cho executor; thiếu history thì báo `EXECUTOR_NOT_DETERMINED` **[Tài liệu]** (`memory.md` gốc mục 2026-11-13) và **[Code]** (`approveTaskReviewForUser`, `rejectTaskReviewForUser` trong `service.ts`).

### StudioVideo

Sơ đồ HTML (archify): [vòng đời StudioVideo](diagrams/lifecycle-studio-video.html). Bản HTML lần theo nơi gán trạng thái trong code, không có cạnh `awaiting_review → editing` trực tiếp như sơ đồ dưới.

Các giá trị gán trong code: `draft`, `writing_script`, `awaiting_review`, `editing`, `generating_clips` **[Code]** (grep `studioVideo.update` trong `modules/studio/`). Không có CHECK ở DB, không có kiểu union chung.

```mermaid
stateDiagram-v2
  [*] --> draft
  draft --> writing_script: createVideoAction / sinh lại
  writing_script --> awaiting_review: ai_script xong
  writing_script --> draft: lỗi job
  awaiting_review --> generating_clips: tạo clip Muse
  generating_clips --> editing: clip xong
  awaiting_review --> editing
  editing --> awaiting_review
```

Các mũi tên là **[Suy luận]** từ nơi gán trạng thái và các điều kiện như `clip-actions.ts:78` (chỉ cho tạo clip khi `awaiting_review` hoặc `editing`) và `scene-actions.ts:94-96`. Chưa có test nào kiểm cả máy trạng thái.

### StudioJob

Sơ đồ HTML (archify): [vòng đời StudioJob](diagrams/lifecycle-studio-job.html).

`queued → running → succeeded | failed | cancelled` **[Code]** (`jobs.ts`). `requeueStale` (`jobs.ts:252`) đưa job `running` quá 120 s không heartbeat về `queued`, nếu `attempts < 3`; job `muse_login` hoặc đã đủ 3 lần thì đánh `failed` với `error='STALE'` (`jobs.ts` đang sửa, chưa commit). Demo render liên kết cũng bị đánh `failed` theo.

### Đợt crawl

- `CrawlSourceRun.status`: queued, running, succeeded, partial, failed, cancelled, cancelling, waiting_for_user. `phase`: discovery, extraction, normalization, media, reconciliation. `mode`: legacy_import, check_new, incremental_sync, reconcile_scan, retry_media **[Code]** (migration prompt-crawl, CHECK).
- `CrawlWorkItem.status`: queued, running, succeeded, retry_wait, failed, skipped, cancelled.
- Media: pending, downloading, ready, missing, failed, restricted, not_available.

## Invariant và nơi giữ chúng

| Invariant | Giữ ở đâu | Bằng chứng |
|---|---|---|
| Tối đa một admin | DB: partial unique `users_single_admin`; code: `admin:promote` từ chối khi đã có admin | migration auth, `scripts/promote-admin.ts` **[Code]** |
| Email chuẩn hóa chữ thường | DB CHECK `users_email_canonical_check`; hook `databaseHooks.user.create.before` | `auth.ts:59-70` **[Code]** |
| User mới luôn là `user`, không bị ban | hook tạo user ghi đè `role`, `banned` | `auth.ts` **[Code]** |
| Mỗi nguồn chỉ một run đang chạy | partial unique `crawl_source_runs_one_active_per_source_idx` | migration dòng 592 **[Code]** |
| Một tài khoản Muse mặc định mỗi user | partial unique `studio_muse_accounts_user_id_is_default_unique` | migration **[Code]** |
| Mỗi video chỉ một thao tác sửa tại một thời điểm | `withVideoLock` (`pg_advisory_xact_lock`) | `video-lock.ts` **[Code]** |
| Một job chỉ một worker nhận | `FOR UPDATE SKIP LOCKED` | `jobs.ts` `claimJob` **[Code]** |
| Sửa task không ghi đè bản người khác | `expectedVersion` + CHECK `version >= 1` | `tasks/validation.ts:108-145` **[Code]** |
| Người dùng chỉ thấy dữ liệu của mình | Lọc `userId`/`ownerId` trong từng truy vấn | ví dụ `video-actions.ts` `findFirst {id, userId}` **[Code]** |
| Studio chỉ tạo video khi có key AI | Kiểm cột `StudioAiSettings.apiKeyEnc` | `video-actions.ts:86-92`; xem lỗ hổng ở [software-design.md](software-design.md#lỗ-hổng-đã-thấy) **[Code]** |

## Luồng 1: tạo video và viết kịch bản

Sơ đồ HTML (archify): [sequence](diagrams/seq-create-video.html).

1. Người dùng gửi form ở `/youtube/new`, gọi server action `createVideoAction` (`modules/studio/video-actions.ts`).
2. Action gọi `getStudioUser()`, trả `FORBIDDEN` nếu không có quyền module `youtube`.
3. Kiểm từng trường: trim, `isValidVideoSource`, style ≤ 500 ký tự, tỉ lệ `16:9|9:16`, ngôn ngữ `vi|en`.
4. Tài khoản Muse (nếu chọn) phải thuộc user: `findFirst({ where: { id, userId } })`.
5. Kiểm key: `studioAiSettings.apiKeyEnc` rỗng thì trả `NO_AI_KEY`.
6. `createVideo` tạo bản ghi `draft`; action cập nhật `status = "writing_script"` (`video-actions.ts:107-110`), rồi `enqueueJob({ type: "ai_script" })`. Ba lệnh riêng, không chung transaction. Theo `LANE_OF`, job vào làn `main`.
7. `redirect` sang trang video (`createVideoAction` không gọi `revalidatePath`; dòng 129 thuộc `deleteVideoAction`).
8. `worker/main.ts` `runLane("main")` gọi `claimJob` (một câu `UPDATE … WHERE id = (SELECT … FOR UPDATE SKIP LOCKED LIMIT 1) RETURNING`), bật timer heartbeat, chạy `runScriptJob` (`script-job.ts:48`) gọi AI qua `ai-client.ts`, lưu cảnh, đặt video `awaiting_review`, `finishJob`.
9. Trang video (`components/studio/job-status.tsx:241-247`) gọi `router.refresh()` mỗi 2 s khi job đang chạy. Studio dùng polling, không dùng SSE.

Tất cả **[Code]**. Bước 8 tóm tắt từ tên hàm và cấu trúc vòng lặp, chưa chạy thử.

## Luồng 2: chạy một đợt crawl và xem log realtime

Sơ đồ HTML (archify): [sequence](diagrams/seq-crawl-sse.html).

1. Admin bấm chạy ở `/resources/crawling-data`, gọi server action trong `components/prompts/crawl/crawl-actions.ts`. Action gọi `modules/prompts/jobs/actions.ts` tạo `CrawlBatch` (có `idempotencyKey` nếu gửi kèm, `crawl-repo.ts:311`) và các `CrawlSourceRun` `queued`.
2. `worker/prompts-main.ts` nhận run, cấp lease. Work item được nhận bằng `FOR UPDATE SKIP LOCKED` (`jobs/queue.ts:26`). Mọi cập nhật run kiểm `leaseToken` qua `updateSourceRunWithFencing`; sai token thì dừng (`queue.ts:74-90`).
3. `runner.ts` gọi crawler Python, chuẩn hóa (`data/normalize.ts`), ghi `PromptEntry`/`PromptRevision`, tải media (`media/downloader.ts`).
4. `CrawlEvent` ghi trong transaction có fencing (`crawl-repo.ts:593`). `pg_notify` qua `realtime/postgres-notifier.ts` (giới hạn payload 8000 byte) chỉ gửi tín hiệu khi batch đổi trạng thái và progress tối đa 1 lần/giây (`runner.ts:151, 188, 610`), không gửi theo từng `CrawlEvent`; route SSE đọc lại DB để dựng snapshot.
5. Web giữ một client `LISTEN` riêng (`realtime/event-hub.ts:53-74`). Route `GET /api/resources/crawling-data/jobs/[id]/events` kiểm `authorizePromptsRead()` (401/403), rồi stream SSE (`sse-stream.ts`, heartbeat 15 s).
6. Client `usePipelineRealtime` mở `EventSource`, tự kết nối lại khi rớt.

Tất cả **[Code]**. Các file SSE đang sửa trong working tree, chưa commit.

## Khoảng trống và đề xuất

- Trạng thái video chỉ có trong code rải rác **[Code]**. **[Đề xuất]** gom thành một union `VideoStatus` và một hàm `canTransition`, rồi thêm CHECK ở DB khi đã ổn định.
- `PipelineRealtimeScope` khai báo `studio_job` và `ai_pipeline` nhưng chưa nơi nào phát sự kiện cho hai scope này **[Code]** (`realtime/contracts.ts:1`). Đó là chuẩn bị cho sau, chưa phải tính năng.
- Dữ liệu roadmap trong app (`modules/roadmap/data/system-design.ts:806`) ghi worker "chia 2 làn", code có 3 làn (`main`, `login`, `render`) **[Tài liệu]** **[Code]**. `context.md` cũng ghi hai làn.

## Bài học và câu hỏi tự kiểm tra

Bài học: invariant quan trọng nhất (một admin, một run đang chạy mỗi nguồn) được giữ ở DB bằng partial unique index, nên code lỗi cũng không phá được. Invariant của Studio thì chỉ code giữ, nên dễ lệch hơn.

1. Nếu hai tab cùng bấm "tạo clip" cho một video, cơ chế nào ngăn ghi chồng?
2. Vì sao làn `login` bị đánh `failed` thay vì xếp lại khi stale?
3. Một worker crawl bị treo rồi sống lại sau khi lease hết hạn. Điều gì chặn nó ghi đè kết quả của worker mới?
4. Muốn thêm trạng thái `archived` cho video, bạn phải sửa những chỗ nào?
