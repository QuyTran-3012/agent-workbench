# Giao thức điều phối Python Adapter (`protocolVersion: "1.0.0"`)

Tài liệu này khóa giao thức truyền thông giữa TypeScript Worker và Python Crawler Adapters cho module quản lý prompt (`personal-workspace/app` + `personal-workspace/crawlers`), đồng bộ trực tiếp với schema tại [contracts.ts](file:///D:/Claude-storage/personal-workspace/app/src/modules/prompts/contracts.ts), kiểm toán 4 nguồn tại [audit.md](file:///D:/Claude-storage/personal-workspace/crawlers/audit.md), bộ vector `contentHash` tại [hash-vectors.json](file:///D:/Claude-storage/personal-workspace/crawlers/hash-vectors.json) và môi trường runtime tại [requirements.lock](file:///D:/Claude-storage/personal-workspace/crawlers/requirements.lock). *(Ghi chú: ở T1 chỉ có tài liệu giao thức, lockfile và test vector; package code Python `crawlers/` triển khai ở T3.)*

---

## 1. Kiến trúc ranh giới & Phân quyền (Boundaries)

Hệ thống tách làm hai tầng độc lập (cùng cấp `personal-workspace/app` và `personal-workspace/crawlers`; chưa tạo `personal-workspace/remotion` ở T1):

1. **TypeScript Control Plane & Worker** (`personal-workspace/app/src/modules/prompts/*`, Worker CLI):
   - Quản lý lịch trình (`06:00–06:45 Asia/Ho_Chi_Minh`), queue `CrawlBatch` / `CrawlSourceRun` / `CrawlWorkItem`, cơ chế thuê bao chạy (`leaseToken` + fencing), chuyển trạng thái run và ghi toàn bộ dữ liệu vào PostgreSQL thông qua Prisma.
   - Validate mọi frame JSONL từ Python bằng `AdapterOutputFrameSchema` trong [contracts.ts](file:///D:/Claude-storage/personal-workspace/app/src/modules/prompts/contracts.ts).
   - Chạy lại `redactLogMessage` / `redactUrl` trước khi cắt độ dài lưu log/DB (không tin cậy dữ liệu thô từ subprocess).
   - Chịu trách nhiệm cuối cùng khi **promote media** từ thư mục staging (`stagingDir`) sang thư mục lưu trữ chính (`PROMPT_MEDIA_ROOT`) bằng kiểm tra an toàn đường dẫn lexical + IO-layer (`lstat`/`realpath`/junction), đối chiếu SHA-256 và di chuyển nguyên tử.
2. **Python Crawler Adapter Runtime** (`PROMPT_PYTHON_EXECUTABLE` — venv Python 3.12 cô lập, mã nguồn đặt tại `personal-workspace/crawlers/` từ T3):
   - Đóng vai trò **stateless adapter**: chỉ nhận cấu hình 1 run qua `stdin`, thực hiện discovery / extraction / staged media download vào `stagingDir`, và phát từng sự kiện JSONL ra `stdout`.
   - **Cấm tuyệt đối**:
     - Không kết nối trực tiếp PostgreSQL hoặc đọc/ghi bảng app DB.
     - Không ghi thẳng file vào `PROMPT_MEDIA_ROOT` hay ghi đè ngược vào kho dữ liệu cũ (`PROMPT_LEGACY_ROOT`).
     - Không phụ thuộc Current Working Directory (`os.getcwd()`) — mọi đường dẫn làm việc bắt buộc lấy từ trường `stagingDir`, `legacyRoot`, `browserProfileDir` trong `AdapterRequest`.
     - Không import hoặc tái sử dụng trực tiếp các script legacy có side-effect (như `meigen-prompts/crawler.py` hay `prompthero-video/scripts/db.py`).

---

## 2. Môi trường Python & Quy tắc Gọi Subprocess (Allowlisted CLI Dispatch)

- **Cài đặt môi trường cô lập** (không cài vào global Python):
  - **Windows (chạy từ root repo `D:\Claude-storage`)**:
    ```powershell
    uv venv --python 3.12 D:\claude-storage-local\prompt-crawler\.venv
    uv pip install --python D:\claude-storage-local\prompt-crawler\.venv\Scripts\python.exe --require-hashes -r personal-workspace/crawlers/requirements.lock
    ```
    Trỏ `PROMPT_PYTHON_EXECUTABLE=D:/claude-storage-local/prompt-crawler/.venv/Scripts/python.exe`.
  - **Linux / Docker container (cho T7)**:
    ```bash
    uv venv --python 3.12 /opt/prompt-crawler-venv
    uv pip install --python /opt/prompt-crawler-venv/bin/python --require-hashes -r personal-workspace/crawlers/requirements.lock
    ```
    *(Lưu ý hạ tầng T7: [app/Dockerfile](file:///D:/Claude-storage/personal-workspace/app/Dockerfile) hiện build với context `personal-workspace/app/` (`COPY . .`), nên `../crawlers` nằm ngoài build context hiện tại. T7 cần nâng Docker build context lên `personal-workspace/` hoặc mount `crawlers/` `:ro` và cấu hình `PROMPT_CRAWLERS_ROOT`.)*
- **Cách TypeScript Worker resolve `personal-workspace/crawlers/` (cùng cấp `app/`, triển khai ở T5)**:
  - Không phụ thuộc `process.cwd()`.
  - Nếu có biến cấu hình máy chủ `PROMPT_CRAWLERS_ROOT` (tùy chọn cho container/deploy), bắt buộc phải là đường dẫn tuyệt đối (không nhận từ DB hay input người dùng). Mặc định khi chưa set: tính từ `fileURLToPath(import.meta.url)` đi lên `appRoot` (xác minh marker `package.json` `"name": "app"` + `src/modules/prompts/contracts.ts`), rồi suy ra `crawlersRoot = path.resolve(appRoot, "..", "crawlers")`.
  - Trước khi spawn, kiểm tra fail-closed bằng `lstat` + `realpath`: `crawlersRoot` phải là thư mục thật (`!isSymbolicLink()`, basename `"crawlers"`), chứa các marker bắt buộc (`protocol.md`, `requirements.lock`; và từ T3 có `main.py`, `__init__.py`, `adapters/`). Thiếu trả lỗi nội bộ ngay.
- **Thực thi từ Worker**:
  - Tuyệt đối dùng mảng tham số cố định với `shell: false`, không nội suy chuỗi shell.
  - Lệnh chuẩn:
    ```text
    <PROMPT_PYTHON_EXECUTABLE> -m crawlers.main --request -
    ```
  - Biến môi trường bắt buộc truyền cho subprocess (ghi đè môi trường thừa kế để cô lập `sys.path` và secret):
    - `PYTHONPATH=<path.dirname(realCrawlersRoot)>` (thư mục `personal-workspace/` đã được `realpath` xác minh)
    - `PYTHONSAFEPATH=1` (chặn tự chèn `cwd` vào `sys.path[0]`)
    - `PYTHONNOUSERSITE=1` (chặn gói ở user-site toàn cục)
    - `PYTHONUTF8=1`
    - `PYTHONIOENCODING=utf-8`
    - Loại bỏ toàn bộ biến nhạy cảm không cần thiết (`DATABASE_URL`, `DATABASE_URL_TEST`, `BETTER_AUTH_SECRET`, `STUDIO_SECRET_KEY`, khóa phiên nội bộ) trước khi spawn Python subprocess.
  - Nguồn hợp lệ (`PROMPT_SOURCE_KEYS`): chỉ chấp nhận `"meigen"`, `"prompthero"`, `"prompts-chat"`, `"youmind"`. Worker kiểm tra allowlist trước khi spawn; entrypoint `-m crawlers.main` dispatch nội bộ bằng bảng ánh xạ tĩnh (không import động theo chuỗi tự do).
- **Trình duyệt (Playwright Runtime)**:
  - Triển khai dùng chung tại `personal-workspace/automation/browser/` (`launch_browser_session`, `ProfileLock`, `NetworkPolicy`, `BrowserLifecycle`, `ChallengeDetector`).
  - Các nguồn cần trình duyệt (`prompthero` chạy ẩn với persistent profile; `youmind` headless Chrome khi intercept stream video) bắt buộc khởi tạo qua `launch_browser_session(...)` sử dụng Chrome hệ thống `channel="chrome"` và thư mục profile truyền qua `browserProfileDir` (`PROMPT_BROWSER_PROFILE_ROOT/<source>`). Chỉ thao tác đăng nhập thủ công mở cửa sổ Chrome.
  - Bắt buộc đặt file lock qua `ProfileLock` (realpath non-blocking lock) theo `browserProfileDir` trước khi khởi tạo Chrome context để tránh xung đột `Default/LOCK` giữa lịch chạy tự động và thao tác thủ công.
  - Entrypoint dispatch Python độc quyền tại `crawlers.main` (`python -m crawlers.main --request -`).

---

## 3. Contract Đầu vào: `AdapterRequest` (`stdin`)

TypeScript Worker gửi **đúng 1 JSON object UTF-8 kết thúc bằng EOF** vào `stdin` của tiến trình Python, tuân thủ `AdapterRequestSchema` ([contracts.ts#L335-L351](file:///D:/Claude-storage/personal-workspace/app/src/modules/prompts/contracts.ts#L335-L351)):

| Trường | Kiểu | Ràng buộc / Ý nghĩa |
|---|---|---|
| `protocolVersion` | `"1.0.0"` | Hằng số bắt buộc `PROMPT_PROTOCOL_VERSION`. Sai phiên bản phải từ chối chạy ngay (exit `2`). |
| `source` | enum | `"meigen" \| "prompthero" \| "prompts-chat" \| "youmind"`. |
| `mode` | enum | `"legacy_import" \| "check_new" \| "incremental_sync" \| "reconcile_scan" \| "retry_media"`. |
| `runId` | string | Khớp `SAFE_ID_REGEX` (`^[A-Za-z0-9_.-]+$`) và `isSafePathSegment` (không chứa `:`, `/`, `\`). |
| `batchId` | string | Khớp `SAFE_ID_REGEX` (`^[A-Za-z0-9_.-]+$`) và `isSafePathSegment`. |
| `leaseToken` | string | Chuỗi `8..128` ký tự dùng làm fencing token đối chiếu trong Worker trước mọi transaction DB. |
| `cursor` | object \| `null` | Checkpoint/watermark lần chạy trước của từng nguồn (vd `{ offset, lastSeenIds, page, updatedAfter }`). |
| `limits` | object | `{ maxPages?, maxItems?, overlapItems?, requestTimeoutSec?, downloadMedia? }`. |
| `targetUrls` | string[]? | Danh sách tối đa `500` URL cụ thể khi chạy `retry_media` hoặc kiểm tra cục bộ. Mọi URL phải qua host allowlist. |
| `legacyRoot` | string? | Đường dẫn đọc chỉ-đọc kho dữ liệu cũ (chỉ dùng cho T2/legacy import hoặc kiểm đối chiếu). |
| `stagingDir` | string | Thư mục staging dành riêng cho run (`<PROMPT_CRAWL_DATA_ROOT>/staging/<runId>`), adapter chỉ được phép ghi media tạm vào đây. |
| `browserProfileDir` | string? | Thư mục profile Chrome cô lập (vd cho `prompthero` hoặc `youmind`). |
| `timeoutSec` | int (`1..7200`) | Giới hạn tổng thời gian chạy của adapter trước khi Worker ra lệnh hủy. |

---

## 4. Contract Đầu ra: JSONL `stdout` & `stderr`

### 4.1. Phân luồng `stdout` vs `stderr` & Chính sách che thông tin nhạy cảm

- **`stdout`**: **chỉ chứa các dòng JSONL hợp lệ**, mỗi dòng một object theo `AdapterOutputFrameSchema` ([contracts.ts#L522-L529](file:///D:/Claude-storage/personal-workspace/app/src/modules/prompts/contracts.ts#L522-L529)), UTF-8 không BOM, flush ngay từng dòng (`flush=True`). Cấm in text debug hay thông báo print tự do ra `stdout`.
- **Phạm vi và quy tắc Redact bắt buộc** (`redactUrl` [contracts.ts#L1276-L1283](file:///D:/Claude-storage/personal-workspace/app/src/modules/prompts/contracts.ts#L1276-L1283) & `redactLogMessage` [contracts.ts#L1291-L1299](file:///D:/Claude-storage/personal-workspace/app/src/modules/prompts/contracts.ts#L1291-L1299)):
  - Adapter Python phải redact trước khi phát và TypeScript Worker bắt buộc redact lại **trước khi cắt độ dài** đối với: toàn bộ `stderr`, `error.message`, `error.targetUrl`, `progress.message`, `checkpoint.coverageNote` và `media[].error`.
  - Che **URL credentials (`userinfo@`)**: đổi `https://user:secret@host/path` thành `https://[REDACTED]@host/path` (không đánh nhầm `?email=a@b.com`).
  - Che **query, fragment & encoded callback tokens**: che giá trị mọi tham số nhạy cảm (`token`, `access_token`, `refresh_token`, `id_token`, `auth_token`, `session_token`, `session_id`, `session`, `api_key`, `apikey`, `api-key`, `secret`, `client_secret`, `secret_key`, `private_key`, `signature`, `sig`, `code`, `auth`, `password`, `passwd`, `jwt`, `csrf_token`, `xsrf_token`, `x-amz-signature`, `x-amz-security-token`, `x-amz-credential`) cả dạng `?k=...` / `&k=...` / `#k=...` / `#/route?k=...` lẫn dạng mã hóa `%3F`/`%26`/`%23` trong redirect URL; đồng thời giải mã tên tham số percent-encoded (như `access%5Ftoken`, `%61ccess_token`, `api%2Dkey`) nhất quán giữa `redactUrl` và `redactLogMessage` — kể cả nhiều URL trong một dòng log và URL sai định dạng mà không gây đệ quy hay crash — trong khi vẫn giữ nguyên host, path và tham số thường (`?page=2&sort=new`).
  - Che **đa cookie & toàn bộ dòng HTTP header tới `\r\n`**: không dừng tại dấu `;` hay `,` (`Cookie: a=S1; other=S2`, `Set-Cookie: sid=S1; Expires=Wed, 21 Oct ...; Path=/, csrf=S2; HttpOnly`, `Authorization`, `Proxy-Authorization`, `X-API-Key`, `X-Auth-Token`, `X-CSRF-Token`, `X-XSRF-Token`, `X-Session-Token`, `X-Access-Token`, `X-Amz-Security-Token`), đồng thời che cặp key-value trong JSON/Python dict (`"cookie": "..."`, `"set-cookie": [...]`, `'x-csrf-token': '...'`) mà vẫn giữ lại các khóa ngữ cảnh an toàn như `"host"`.
  - Che **`Bearer`** (gồm cả Base64/JWT có `+`, `/`, `=`), **`Basic`** base64 (`>= 8` ký tự, không làm hỏng cụm văn bản như `"basic check failed"`), và cookie/key rời (`cf_clearance`, `__cf_bm`, `_cfuvid`, `better-auth.session_token`, `__Secure-next-auth.session-token`, `connect.sid`, `session_id`, `sessionid`, `csrftoken`, ...).
  - Cấm tuyệt đối log nguyên từ khóa/dict HTTP headers, file cookie, đường dẫn file phiên bên trong `browserProfileDir`, hoặc toàn bộ `promptText`.

### 4.2. Các loại Frame (`type`)

Mọi frame đều mang trường chung: `protocolVersion: "1.0.0"`, `source`, `runId`, `emittedAt` (ISO-8601 UTC hợp lệ theo lịch thực Gregoria và offset `-14:00..+14:00`).

#### A. Frame `item` (`AdapterItemFrameSchema`)
Phát ngay khi 1 prompt hoàn tất trích xuất và (nếu `downloadMedia !== false`) đã kiểm định xong media vào `stagingDir`:
- **Định danh & URL (`computeSourceIdentity` — [contracts.ts#L923-L1047](file:///D:/Claude-storage/personal-workspace/app/src/modules/prompts/contracts.ts#L923-L1047))**:
  - `sourceIdentity`: khóa chuẩn hóa bền vững qua các lần sửa nội dung (chi tiết tại [audit.md](file:///D:/Claude-storage/personal-workspace/crawlers/audit.md)).
  - `legacyId`: ID cũ nếu có (vd `ym_000004`) chỉ để đối chiếu lịch sử hoặc neo 1-1 ban đầu cho mục chưa có DOM key.
  - `identityKind`: `"site_id" | "route_site_id" | "pack_child_key" | "legacy_fallback"` (loại bỏ hoàn toàn `"pack_child_hash"` — **cấm dùng `contentHash` hay vị trí `#prompt-N` làm khóa `sourceIdentity`**).
  - `identityReviewStatus`: `"ok" | "needs_review" | "ambiguous"`.
  - `canonicalUrl`, `sourceUrls[]`, `originalPostUrl`.
  - **Quy tắc riêng cho YouMind `prompts-pack`**:
    1. Nếu prompt con có link route chi tiết riêng (`/prompts/...-<id>` hoặc `/video-prompts/...-<id>`), ưu tiên dùng `route_site_id` + `"ok"` (`childKeySource: "child_route_id"`).
    2. Nếu là prompt con inline trong pack có khóa DOM/RSC bền vững do site cấp (`childKeySource: "site_dom_id"`) hoặc đã đối chiếu xác nhận ở manifest (`childKeySource: "manifest_verified"`), sinh `pack:<packSlug>:<childKey>`, `identityKind: "pack_child_key"`, `identityReviewStatus: "ok"`, `canonicalUrl: https://youmind.com/prompts-pack/<packSlug>#child=<childKey>`. Thay đổi `promptText`/`title` sau này chỉ tạo `PromptRevision`, giữ nguyên `sourceIdentity`.
    3. Nếu mới chỉ neo 1-1 qua legacy manifest (`childKeySource: "legacy_manifest"` kèm `legacyId`, như `ym_000001..3` khi chưa có HTML offline), sinh `pack:<packSlug>:legacy:<legacyId>`, `identityKind: "legacy_fallback"`, `identityReviewStatus: "needs_review"`: chỉ được seed lần đầu, mọi lần crawl lại chưa nâng cấp lên `childKey` bền vững đều phải đi qua hàng đợi review, **cấm tự động gộp** theo `contentHash` hay vị trí DOM.
    4. Khi mơ hồ (`ambiguous: true`, nhiều inline child chưa có key, trùng key trong pack, hoặc thiếu cả `childKey` lẫn `legacyId`), sinh khóa tạm tách biệt `pack:<packSlug>:ambiguous:<provisional>` kèm `identityReviewStatus: "ambiguous"` (tuyệt đối không dùng chung một chuỗi `missing-hash`) và **đưa vào quarantine/review queue — cấm Worker tự upsert hay tự gộp**.
- **Phân loại & Nội dung**:
  - `sourceType` (giá trị thô từ nguồn) & `normalizedType` (`"image" | "video" | "text" | "audio" | "website" | "skill" | "structured" | "taste" | "other"`).
  - `sourceModel`, `sourceModels[]`, `normalizedModel` (`string | null`, tra `MODEL_ALIAS_MAP`; không đoán bừa `"GPT Image"`/`"AI Video"` khi thiếu model).
  - `categories[]`, `tags[]`, `collection: { packSlug, title, url, childKey, childKeySource, childUrl } | null`.
  - `promptText` (giữ nguyên 100%, kể cả khoảng trắng đầu/cuối, indentation, placeholder `{{...}}`, `${...}` và delimiter `\u001fFILE:...\u001e` của `SKILL`), `description`, `language`, `author`.
  - `contentStatus`: `"valid" | "incomplete" | "needs_review"`, kèm `contentWarnings[]` và `contentHash` (`64` hex thường).
- **Thuật toán `contentHash` v1 nhất quán TS / Python** ([contracts.ts#L1306-L1475](file:///D:/Claude-storage/personal-workspace/app/src/modules/prompts/contracts.ts#L1306-L1475), vector kiểm chứng tại [hash-vectors.json](file:///D:/Claude-storage/personal-workspace/crawlers/hash-vectors.json)):
  1. **Thành phần đưa vào hash (`v: 1`)**: `{ v: 1, categories, description, language, normalizedModel, normalizedType, promptText, sourceModels, tags, title }`. Nếu `titleGenerated === true` thì **bắt buộc ép `title: null`**.
  2. **Thành phần loại trừ**: mọi timestamp (`scrapedAt*`, `sourceCreatedAt*`, `sourceUpdatedAt*`), định danh/URL (`legacyId`, `sourceIdentity`, `identityKind`, `identityReviewStatus`, `canonicalUrl`, `sourceUrls`, `originalPostUrl`, `slug`), cờ `titleGenerated`, `author`, `collection`, `media`, `contentStatus`, `contentWarnings`, `rawMetadata`.
  3. **Chuẩn hóa chuỗi**:
     - Từ chối lone UTF-16 surrogates (`isWellFormed` ở TS; `encode("utf-8", errors="strict")` ở Python).
     - Đổi `\r\n` và `\r` đơn lẻ -> `\n`, sau đó chuẩn hóa Unicode **`NFC`**.
     - `promptText`: **không trim**, không gộp khoảng trắng/tab/xuống dòng, giữ nguyên delimiter `SKILL`.
     - Các chuỗi metadata optional (`title` khi `!titleGenerated`, `description`, `normalizedModel`) và từng phần tử trong mảng: sau `CRLF/CR -> LF` + `NFC`, chỉ trim đúng **25 ký tự `ES_TRIM_CODEPOINTS`** (trong Python bắt buộc dùng `.strip(ES_TRIM_CHARS)`, **cấm** dùng `.strip()` mặc định vì Python xóa mất separator `0x1C..0x1F` và `0x85`). Chuỗi rỗng sau trim quy thành `null`.
     - `normalizedType` (bắt buộc khác rỗng) và `language`: chuẩn hóa như trên rồi chuyển chữ thường (`.toLowerCase()` / `.lower()`).
     - Mảng (`categories`, `sourceModels`, `tags`): `null`/`undefined` -> `[]`; chuẩn hóa từng phần tử, loại phần tử `null`/rỗng, khử trùng (dedup) và **sort tăng dần theo Unicode scalar code point** (`compareCodePoints` ở TS — không dùng UTF-16 `.sort()` mặc định hay `localeCompare`; `sorted(...)` ở Python).
  4. **Canonical JSON & Digest**: serialize không khoảng trắng thừa, khóa object sort theo Unicode code point, `ensure_ascii=False` (`separators=(",", ":")`, `allow_nan=False` ở Python; `canonicalJsonStringify` ở TS), rồi tính SHA-256 hex lowercase trên UTF-8 bytes.
- **Thời gian (UTC strict & Lịch thực Gregoria)**:
  - `IsoUtcTimestampSchema` ([contracts.ts#L318-L323](file:///D:/Claude-storage/personal-workspace/app/src/modules/prompts/contracts.ts#L318-L323)) và `parseSourceTimestamp` ([contracts.ts#L778-L858](file:///D:/Claude-storage/personal-workspace/app/src/modules/prompts/contracts.ts#L778-L858)) bắt buộc dùng validator lịch thực dùng chung (`isValidCalendarDate`, `isValidClockTime`, kiểm tra năm nhuận thực tế và biên múi giờ `-14:00..+14:00`), **không dựa vào rollover ngầm của `new Date(...)`**.
  - Các ngày không tồn tại hoặc giờ/offset sai (vd `2026-02-30T12:00:00Z`, `2025-02-29T00:00:00Z`, `2026-04-31`, `31 thg 2, 2026`, `Feb 30, 2026`, `24:00:00`, `+25:99`) bị từ chối ở cả schema lẫn parser (`utcIso: null`, `warning: "INVALID_CALENDAR_DATE"`). Chuỗi naive datetime hoặc date-only hợp lệ lịch vẫn trả `utcIso: null` kèm chuỗi gốc trong `*Raw` và cảnh báo `NAIVE_DATETIME_NO_TIMEZONE` / `DATE_ONLY_NO_TIMEZONE`.
- **Media (`media: AdapterMediaItem[]`)**:
  - Mỗi asset mang `mediaKey`, `role` (`"image" | "video" | "thumbnail" | "derived_thumbnail"`), `position`, `remoteUrl`, `rawRemoteUrl`, `cdnOriginalUrl` (vd tách từ YouMind `/cdn-cgi/image/...`), `legacyRelativePath`, `stagedRelativePath` (phải vượt qua `isSafeRelativePath`), `expectedMime`, `bytes`, `sha256`, `status` (`"pending" | "downloading" | "ready" | "missing" | "failed" | "restricted" | "not_available"`), `mappingConfidence` (`"exact" | "derived" | "ambiguous"`), `error`.
  - Adapter tuyệt đối **không** trộn thumbnail tự sinh bằng OpenCV vào role `"image"`: phải gắn `role: "derived_thumbnail"` và `mappingConfidence: "derived"`.

#### B. Frame `progress` (`AdapterProgressFrameSchema`)
Phát định kỳ (vd mỗi 10–25 items hoặc đổi `phase`) để Worker cập nhật UI realtime:
- `phase`: `"discovery" | "extraction" | "normalization" | "media" | "reconciliation"`.
- `counters`: 12 bộ đếm không âm (`discovered`, `processed`, `created`, `updated`, `unchanged`, `needsReview`, `mediaReady`, `mediaPending`, `mediaMissing`, `mediaFailed`, `errors`, `restricted`).

#### C. Frame `checkpoint` (`AdapterCheckpointFrameSchema`)
- `phase`, `cursor`, `canAdvanceCursor: boolean`, `coverageNote?`.
- **Quy tắc bất biến về Cursor (`canAdvanceCursor`)**:
  - Chỉ đặt `canAdvanceCursor: true` khi quét trọn vẹn tập trang mục tiêu hoặc đã chạm vùng chồng lấp an toàn (overlap window) mà **không** gặp lỗi 403/429 chưa hồi phục, timeout hay hủy ngang.
  - Mọi trường hợp dừng giữa chừng do `WAITING_FOR_USER`, `CANCELLED`, `TIMEOUT`, lỗi mạng giữa trang hoặc không có sort `newest` đảm bảo thứ tự (như MeiGen `/api/videos` chỉ có `sort=featured`) bắt buộc đặt `canAdvanceCursor: false` để lần chạy sau không bỏ sót prompt mới.

#### D. Frame `error` (`AdapterErrorFrameSchema`)
- `code`: thuộc `ADAPTER_ERROR_CODES`.
- `retryable`: `boolean`.
- `requiresUserAction`: `boolean` (bắt buộc `true` với `WAITING_FOR_USER` / `CLOUDFLARE_CHALLENGE`).
- `phase`, `targetUrl` (đã qua `redactUrl`), `httpStatus`, `retryAfterSec`, `message` (đã qua `redactLogMessage`).

---

## 5. Vòng đời Lỗi, Hủy tác vụ, Timeout & Mã thoát (Exit Codes)

### 5.1. Chính sách Anti-bot / Cloudflare Challenge (Không vượt CAPTCHA)

- Cấm tuyệt đối auto-click checkbox Cloudflare Turnstile, tính toán PoW hay đánh lừa kiểm tra bot dưới mọi hình thức.
- Khi bất kỳ request/page nào trả HTTP `403`, title `"Just a moment..."` / `"Performing security verification"`, hoặc DOM chứa iframe `challenges.cloudflare.com` / `turnstile`:
  1. **Dừng ngay lập tức** bước parse nội dung (tuyệt đối không lưu HTML trang challenge thành dữ liệu hợp lệ như bug cũ của PromptHero).
  2. Không cập nhật hay advance `cursor` (`canAdvanceCursor: false`).
  3. Phát frame `error` với `code: "WAITING_FOR_USER"` (hoặc `"CLOUDFLARE_CHALLENGE"`), `retryable: false`, `requiresUserAction: true`, `httpStatus: 403`, `targetUrl` đã redact và đóng Chrome profile sạch sẽ.
  4. Thoát với **exit code `3`**. Worker chuyển `CrawlSourceRun` sang trạng thái `waiting_for_user`; người vận hành mở đúng `browserProfileDir` bằng trình duyệt thật, tự xác minh xong rồi bấm Resume.

### 5.2. Timeout, Hủy tác vụ & Dọn tiến trình Windows/POSIX

- Khi nhận `SIGINT` (hoặc `SIGTERM` / sự kiện dừng do Worker phát khi hết `timeoutSec` hoặc user bấm Cancel):
  1. Ngừng nhận URL mới, hủy các tải về đang dở tại `stagingDir` (xóa file `.part`/`.tmp`).
  2. Đóng sạch Playwright browser context để giải phóng file `Default/LOCK`.
  3. Phát 1 frame `checkpoint` (`canAdvanceCursor: false`) + 1 frame `error` (`code: "CANCELLED"` hoặc `"TIMEOUT"`, `retryable: true`, `requiresUserAction: false`).
  4. Thoát với **exit code `4`** trong grace period 5 giây. Nếu quá 5 giây Worker được phép cưỡng bức kết thúc cả process tree (`taskkill /PID <pid> /T /F` trên Windows) và tự phục hồi trạng thái run trên PostgreSQL.

### 5.3. Bảng Exit Codes

| Exit Code | Ý nghĩa | Phản ứng của TypeScript Worker |
|---|---|---|
| `0` | Kết thúc trọn vẹn quy trình (`succeeded` hoặc hoàn tất có kiểm soát các lỗi item đã báo qua frames) | Chốt run `succeeded` (hoặc `partial` nếu có `errors`/`mediaFailed` > 0); chỉ advance cursor nếu frame checkpoint cuối có `canAdvanceCursor === true`. |
| `1` | Lỗi nội bộ không lường trước / crash trước khi đóng protocol | Ghi sự kiện `INTERNAL_ERROR`, giữ nguyên cursor cũ, mark run `failed` (có thể retry có backoff). |
| `2` | `AdapterRequest` sai schema, sai `protocolVersion`, hoặc `source` không hợp lệ | Mark run `failed` ngay (non-retryable), không advance cursor. |
| `3` | Dừng chờ người dùng xác minh bot / challenge (`WAITING_FOR_USER`) | Chuyển run sang `waiting_for_user`, không tăng ngưỡng fail để tự tắt vĩnh viễn, không advance cursor. |
| `4` | Dừng sạch theo tín hiệu hủy `CANCELLED` hoặc chạm trần `TIMEOUT` | Đặt run `cancelled` (hoặc `failed` nếu timeout tự động), giữ nguyên cursor (`canAdvanceCursor: false`). |

---

## 6. Quy tắc Bảo mật Đường dẫn, SSRF & Xác thực Media

### 6.1. SSRF, DNS Rebinding & Redirect Re-check

- Chỉ cho phép giao thức `https://`, cấm URL chứa `username:password` (kiểm tra bằng `isAllowedMediaUrl` trong [contracts.ts#L721-L735](file:///D:/Claude-storage/personal-workspace/app/src/modules/prompts/contracts.ts#L721-L735)).
- Chỉ chấp nhận các hostname trong bảng allowlist của từng nguồn (`ALLOWED_PAGE_HOSTS` và `ALLOWED_MEDIA_HOSTS`, [contracts.ts#L534-L563](file:///D:/Claude-storage/personal-workspace/app/src/modules/prompts/contracts.ts#L534-L563)):
  - **MeiGen**: Page `www.meigen.ai`, `meigen.ai`; Media `images.meigen.ai`.
  - **PromptHero**: Page `prompthero.com`, `www.prompthero.com`; Media `cdn.prompthero.com`, `img.prompthero.com`.
  - **prompts.chat**: Page `prompts.chat`, `www.prompts.chat`; Media `prompts-chat-space.fra1.digitaloceanspaces.com`, `cdn1.wiro.ai`, `v3b.fal.media`, `i.ibb.co`, `pbs.twimg.com`, `ik.imagekit.io`. *(Allowlist này áp dụng bắt buộc cho tải asset `media[]`; URL `author.avatarUrl` thuộc 11 host ngoài chỉ lưu metadata tham chiếu, không tải qua pipeline media.)*
  - **YouMind**: Page `youmind.com`, `www.youmind.com`; Media `youmind.com`, `www.youmind.com`, `cms-assets.youmind.com`, `video.twimg.com`, `pbs.twimg.com`.
- Ở tầng Python HTTP client:
  - Phân giải IP trước khi kết nối và **chặn hoàn toàn IP private/reserved**: `127.0.0.0/8`, `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `169.254.0.0/16` (cloud metadata), `0.0.0.0/8`, `::1`, `fc00::/7`, `fe80::/10`.
  - Tắt tự động redirect mù (`allow_redirects=False`) hoặc dùng redirect hook bắt buộc kiểm tra lại scheme `https`, host allowlist và IP sạch **trên từng hop redirect** (tối đa 3 hops).

### 6.2. An toàn File System 2 lớp (Lexical + IO Guards) & Kiểm định Media

1. **Lớp 1 — Kiểm tra chuỗi (Lexical Guards)**:
   - Mọi segment tạo thư mục/tên file ở cả Python staging lẫn TypeScript promotion bắt buộc vượt qua `isSafePathSegment` ([contracts.ts#L275-L297](file:///D:/Claude-storage/personal-workspace/app/src/modules/prompts/contracts.ts#L275-L297)), và mọi đường dẫn tương đối vượt qua `isSafeRelativePath` ([contracts.ts#L303-L311](file:///D:/Claude-storage/personal-workspace/app/src/modules/prompts/contracts.ts#L303-L311)):
     - Cấm rỗng, `.`, `..`, `/`, `\`, lone UTF-16 surrogates.
     - Cấm **NTFS Alternate Data Streams (`:`)** và toàn bộ ký tự cấm trên Windows (`<`, `>`, `:`, `"`, `|`, `?`, `*`).
     - Cấm **toàn bộ control characters** `U+0000..U+001F` (gồm NUL/tab/CR/LF/separators), `U+007F..U+009F`, ký tự bidi/zero-width (`U+200B..U+200F`, `U+202A..U+202E`, `U+2060..U+206F`, `U+FEFF`), khoảng trắng non-ASCII (`\u00A0`, `\u3000`, ...) và khoảng trắng đầu/cuối hoặc dấu chấm cuối tên.
     - Cấm vượt `255` UTF-16 code units **hoặc** `255` UTF-8 bytes.
     - Cấm tên thiết bị Windows reserved (`CON`, `PRN`, `AUX`, `NUL`, `COM1`–`COM9`, `LPT1`–`LPT9`, `COM¹²³`/`LPT¹²³`, `CONIN$`, `CONOUT$`, `CLOCK$`) kể cả khi kèm khoảng trắng trước dấu chấm (`"CON .txt"`).
   - Đặt tên `<promptDir>` / `<assetFile>` nội bộ ngắn gọn theo ASCII (`<= 64` ký tự, vd `<promptCuid>/<assetCuid>.<ext>` hoặc hash ngắn — **cấm** dùng raw `sourceIdentity` chứa `:` hay tiêu đề tiếng Việt 100 ký tự), và khóa kiểm tra chiều dài tổng đường dẫn an toàn dưới root Windows (`<= 240` ký tự trước ngưỡng `MAX_PATH` 260).
2. **Lớp 2 — Bảo vệ I/O thực thi (bắt buộc ở T2/T3/T4 trước mọi thao tác đọc/ghi/xóa/serve)**:
   - Kiểm tra **`lstat` + `realpath`** cho từng thư mục trung gian dưới root (không chỉ kiểm tra file đích cuối): Node kiểm `!stat.isSymbolicLink()`, Python 3.12 kiểm **cả `not p.is_symlink() and not os.path.isjunction(p)`** để chặn Windows NTFS directory junction. Không `mkdir(..., { recursive: true })` mù qua junction sẵn có.
   - Kiểm tra containment sau `realpath` bằng `path.relative(realRoot, realTarget)` (`rel !== "" && !rel.startsWith("..") && !path.isAbsolute(rel)`) hoặc Python `os.path.commonpath([real_root, real_target]) == real_root` (cấm `startsWith` chuỗi thô).
3. **Kiểm định file media khi tải về**:
   - Stream ra file `.tmp`/`.part` (cùng filesystem với file đích) kèm giới hạn dung lượng tối đa theo loại asset.
   - Kiểm tra `Content-Type` và **verify cấu trúc nhị phân thật**: ảnh qua `Pillow` (`Image.open().verify()` + xác định đuôi thật `.jpg`/`.png`/`.webp`/`.gif` theo format thay vì đoán chuỗi URL như bug `.png -> thumbnail.jpg` ở PromptHero), video qua `opencv-python-headless` (`cv2.VideoCapture` kiểm tra `isOpened()` và `CAP_PROP_FRAME_COUNT > 0`).
   - Tính `sha256` & `bytes`, đổi tên nguyên tử sang file staged cuối cùng rồi mới phát frame `item` với `status: "ready"`.

### 6.3. Giới hạn Fencing Token phía TypeScript Worker

- Python adapter không tự quyết định ghi DB; Worker giữ `leaseToken` cho run đang sở hữu.
- Trước mỗi lần commit batch/item từ `stdout` vào PostgreSQL và trước mỗi thao tác `checkpoint` advance, Worker kiểm tra trong cùng SQL transaction rằng `CrawlSourceRun.leaseToken === request.leaseToken` và trạng thái run vẫn là `running`. Nếu lease đã bị thu hồi hoặc chuyển quyền (run khác đã chiếm lock), Worker hủy commit frame muộn đó và tắt tiến trình Python ngay để tránh split-brain.
