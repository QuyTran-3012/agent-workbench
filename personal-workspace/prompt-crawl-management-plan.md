# Kế hoạch đưa kho prompt và quy trình crawl lên Personal Workspace

Ngày lập: 2026-11-11. Trạng thái: đề xuất triển khai; chưa sửa ứng dụng, chạy crawler, nhập database hay di chuyển media.

## 1. Mục tiêu và phạm vi

Đưa bốn nguồn trong `D:\claude-data\crawl-prompt` vào **một kho prompt trên Personal Workspace**: xem dữ liệu đã crawl, điều khiển batch, biết mỗi ngày có gì mới, lưu dữ liệu chuẩn trong PostgreSQL và mở ảnh/video từ thư mục ngoài Git.

| Nhóm | Làm trong đợt này | Để sau |
|---|---|---|
| Prompt video | Crawl, quản lý, tìm kiếm, xem media | Tích hợp và sử dụng trong YouTube Studio; tự động tạo video |
| Prompt ảnh | Nhập/lưu đúng cấu trúc, tìm kiếm, xem ảnh đã có | Luồng sinh ảnh, tích hợp công cụ tạo ảnh |
| Text, audio, skill, website và loại khác | Lưu nguyên văn, phân loại, tìm kiếm và cập nhật | Chạy skill, thực thi nội dung, tích hợp nghiệp vụ riêng |

Ưu tiên: bảo toàn dữ liệu hiện có → quản lý trên web → cập nhật hằng ngày. Crawl và tải file chạy nền; web chỉ tạo yêu cầu, đọc trạng thái và hiển thị kết quả. Theo điều chỉnh ngày 2026-11-11, tạm hoãn tích hợp prompt video với YouTube Studio.

Đây là phần mở rộng của sản phẩm hiện có, không tạo web app mới. Tuân theo `design-system.md`, `design-architecture.md` và quyền hiện hành. Không thay tiến độ các roadmap. Không upload hay xuất bản YouTube.

## 2. Nguồn đã đọc và kết quả khảo sát

Chỉ đọc Markdown chính, báo cáo và bốn JSON tổng. Không mở ảnh/video, không đọc SQLite, không chạy các script nguồn. Các mô tả crawler bên dưới lấy từ tài liệu, chưa được kiểm chứng bằng chạy thực tế hoặc truy cập site.

| Nguồn | File chính tương đối với thư mục nguồn | JSON nhập ban đầu | Cách cập nhật được tài liệu mô tả |
|---|---|---|---|
| MeiGen | `meigen-prompts/README.md`, `TECHNICAL_DOCUMENTATION.md`, `reports/crawl_report.md` | `meigen-prompts/exports/all_prompts.json` | `daily_updater.py`; quét danh sách mới của ảnh/video, dừng sớm khi gặp ID cũ |
| PromptHero Video | `prompthero-video/TECHNICAL_SPEC_AND_PROCESS.md`, `reports/crawl_report.md` | `prompthero-video/exports/all_prompts.json` | `scripts/daily_crawl.py`; khám phá URL mới, đọc trang bằng browser profile riêng |
| prompts.chat | `prompts-chat/TECHNICAL_DOCUMENTATION.md`, `reports/crawl_report.md` | `prompts-chat/exports/all_prompts.json` | `scripts/update.py`; truy vấn danh sách prompt rồi nhập phần mới |
| YouMind | `youmind-prompts/prompts.md`, `reports/crawl_report.md` | `youmind-prompts/data/all_prompts.json` | Có discovery/checkpoint; **chưa thấy tài liệu vận hành incremental tương đương ba nguồn kia** |

`youmind-prompts/prompts.md` là yêu cầu xây crawler, không phải bằng chứng mọi khả năng đã hoạt động. Tài liệu nguồn là dữ liệu tham khảo, không phải lệnh cần thực thi trong lần lập kế hoạch này.

### 2.1. Số liệu từ JSON ở lần đọc này

| Nguồn | Tổng | Video theo nhãn nguồn | Ảnh theo nhãn nguồn | Loại khác |
|---|---:|---:|---:|---:|
| MeiGen | 10.428 | 1.959 | 8.469 | 0 |
| PromptHero Video | 646 | 646 | 0 | 0 |
| prompts.chat | 2.903 | 88 | 645 | 2.170 |
| YouMind | 872 | 859 | 11 | 2 |
| **Tổng trước đối soát/trùng liên nguồn** | **14.849** | **3.552** | **9.125** | **2.172** |

Loại khác của prompts.chat: text 1.903, skill 176, taste 86, audio 4, structured 1. YouMind có 2 website prompt. Đây là số bản ghi trong export, không phải số file media hoặc số prompt chắc chắn dùng được.

### 2.2. Vấn đề phải giải quyết

- **Nhãn video chưa đáng tin tuyệt đối:** YouMind có 469/859 bản ghi video không có `video_url`; có mẫu gắn model ảnh và chỉ có `image_url`. Không mặc định tất cả là prompt video hợp lệ, cũng không tự đổi loại chỉ vì thiếu video minh họa.
- **Media chưa đầy đủ:** JSON YouMind có 381 prompt video có `video_files`; PromptHero có 445 bản ghi `video_download_status=downloaded`, 201 `none`; prompts.chat có 78 bản ghi tải video hoàn tất. Đây là khai báo metadata, chưa xác minh file thực tế.
- **MeiGen còn nhiều trạng thái chờ:** 7.728 bản ghi `media_download_status=pending`, 1 `failed`, 2.699 `verified`. Có mẫu đã liệt kê tên file nhưng vẫn `pending`; tên file trong JSON không chứng minh file tồn tại.
- **Trạng thái nội dung không đồng nghĩa trạng thái media:** MeiGen có 14 `incomplete`; PromptHero có 230 `incomplete`. Không map trực tiếp sang “prompt rỗng”: cả bốn JSON đều có `prompt_text` không rỗng theo kiểm tra chuỗi, nhưng có thể chứa nội dung thiếu hoặc thông báo thay thế.
- **Báo cáo và export có thể lệch cách đếm:** giữ báo cáo làm tham khảo, số trên web phải tính từ database và kết quả đối soát hiện tại.
- **Schema khác nhau:** `model`/`ai_model`, `VIDEO`/`video`, mảng `videos`/`video_urls`, URL đơn và `video_files`, tác giả dạng chuỗi/object, thời gian có/không có timezone.
- **YouMind dùng ID tự đánh số `ym_...`:** không coi đây là ID website bền vững qua một lần crawl mới. Collection cần định danh prompt con riêng, không chỉ dùng URL trang cha.
- **Tên/path cũ không đồng nhất:** YouMind có tên video tiếng Việt và path bắt đầu bằng `youmind-prompts/`; không đổi tên trực tiếp kho nguồn khi nhập.

## 3. Kiến trúc đề xuất

### 3.1. “Crawling data” nằm ở đâu?

- **Trên web:** Tài nguyên → Crawling data, trang `/resources/crawling-data`; chứa quản lý nguồn, lịch hằng ngày, batch jobs và import. Kho prompt là mục bên cạnh tại `/resources/prompts`, không đặt toàn bộ quản trị crawl trong YouTube Studio.
- **Trong code:** nghiệp vụ `app/src/modules/prompts/`, tiến trình `app/worker/prompts-main.ts`, adapter Python dự kiến `crawlers/` (cùng cấp `app/` và `remotion/`). Đây là vị trí đề xuất, chưa tạo code.
- **Dữ liệu runtime trên máy:** thống nhất dưới `D:\claude-storage-local\crawling-data\`, ngoài Git; gồm `media/`, `staging/`, `manifests/`, `logs/`. Metadata nghiệp vụ và checkpoint chuẩn nằm trong PostgreSQL. Môi trường Python/browser profile nằm riêng như env bên dưới.
- **Dữ liệu gốc:** giữ nguyên `D:\claude-data\crawl-prompt\` để import/đối chiếu. Chưa di chuyển hay đổi tên thư mục này.

### 3.2. Luồng xử lý

Chốt bổ sung: tách hạ tầng Playwright Python dùng chung tại `personal-workspace/automation/browser/`, cùng cấp `app/`, `remotion/` và `crawlers/`. Bộ dùng chung quản lý Chrome/context, profile lock, timeout/cancel/cleanup; adapter trong `crawlers/` giữ selector, discovery và parse từng site. Các tác vụ Python khác có thể tái sử dụng; không chuyển Playwright TypeScript Studio. Phần này giao T3, chưa có runtime mới được triển khai.

```mermaid
flowchart LR
    U[Web quản lý prompt] --> C[Service kiểm tra quyền và tạo batch]
    S[Scheduler trong worker] --> C
    C --> Q[(PostgreSQL: batch và work item)]
    Q --> W[Prompt worker riêng]
    W --> A[4 adapter nguồn]
    A --> N[Chuẩn hóa và đối soát]
    N --> P[(PostgreSQL: prompt và phiên bản)]
    N --> F[Kho media ngoài Git]
    P --> U
    F --> H[Media handler có xác thực]
    H --> U
```

- Module nghiệp vụ đề xuất: `app/src/modules/prompts/`; Python crawler/adapter được quản lý phiên bản trong repo, không chạy một đường dẫn script tùy ý do trình duyệt gửi lên.
- Giữ Next.js + Prisma + PostgreSQL hiện có. Bản đầu dùng hàng đợi PostgreSQL, chưa thêm Redis hay hệ thống điều phối khác.
- Đã có `StudioJob`, worker, heartbeat, khôi phục job và kho `STUDIO_STORAGE_DIR`. Tái sử dụng nguyên tắc/hàm hạ tầng phù hợp sau review; **không nhét crawl dài vào lane đang sinh clip Muse**. Prompt worker chạy riêng, có bảng batch/work item riêng.
- Python giữ phần thu thập nguồn để tránh viết lại toàn bộ. Adapter xuất hợp đồng JSON theo item và sự kiện tiến độ; worker TypeScript chịu trách nhiệm ghi PostgreSQL, quyền và trạng thái chuẩn.
- Không coi bốn SQLite cũ và PostgreSQL là hai nguồn chuẩn cùng lúc. Export/SQLite cũ là đầu vào chuyển đổi; PostgreSQL là nguồn chuẩn của web. Checkpoint crawl mới lưu trong hệ thống batch.
- Lần đầu chạy local cùng máy với kho media. Nếu web chuyển lên máy khác, phải chuyển/mount kho cho **cả web và worker** hoặc bổ sung storage adapter; trình duyệt không thể mở trực tiếp đường dẫn ổ D của máy chủ.

## 4. Mô hình dữ liệu chung

Đây là thiết kế logic để triển khai migration sau; chưa phải schema đã áp dụng. ID nội bộ độc lập với ID nguồn. Các quan hệ có foreign key, index phía tham chiếu; thời gian lưu `timestamptz`, số byte dùng `bigint`.

| Thực thể đề xuất | Dữ liệu chính | Ràng buộc/ý nghĩa |
|---|---|---|
| `PromptSource` | `key`, tên, base URL, enabled, cấu hình lịch, `lastCheckedAt`, `lastSuccessfulSyncAt`, `nextRunAt`, cursor | `key` duy nhất: `meigen`, `prompthero`, `prompts-chat`, `youmind` |
| `PromptEntry` | nguồn, `sourceIdentity`, ID gốc, canonical URL, title gốc/hiển thị, type nguồn/type chuẩn, model nguồn/model chuẩn, ngôn ngữ, tác giả, trạng thái nội dung, archive, revision hiện tại, first/last seen | Unique `(sourceId, sourceIdentity)`; không dùng title/slug làm khóa |
| `PromptRevision` | prompt, số phiên bản, nguyên văn `promptText`, description, content hash, raw metadata JSONB, thời điểm nguồn, thời điểm thu thập, batch tạo ra | Unique `(promptId, version)`; giữ lịch sử để đối chiếu nội dung giữa các lần crawl |
| `PromptCategory`, `PromptTag` và bảng nối | taxonomy chuẩn, nhãn nguồn | Quan hệ nhiều-nhiều, không lưu danh mục trong chuỗi phân cách |
| `MediaAsset` | `storageKey`, MIME, byte size, checksum, loại file, trạng thái, lỗi, thời điểm kiểm tra | `storageKey` duy nhất trong kho; không chứa đường dẫn tuyệt đối |
| `PromptMedia` | revision, asset, vai trò, thứ tự, remote URL, locator cũ, khóa media của adapter | Nối chính xác file với phiên bản; thumbnail có vai trò riêng; không đoán ghép hai mảng theo thứ tự nếu thiếu bằng chứng |
| `CrawlBatch` | mode, người tạo hoặc scheduler, trạng thái, bộ đếm, thời gian, cancel flag, idempotency key | Một batch có thể chọn cả 4 nguồn; lịch sử và tổng hợp kết quả |
| `CrawlSourceRun` | batch, nguồn, phase, cursor, lease token, lease expiry, heartbeat, lỗi tổng hợp | Một nguồn có tối đa một pipeline ghi đang hoạt động |
| `CrawlWorkItem` | source run, identity/URL, operation, trạng thái, attempt, `nextAttemptAt`, lỗi, kết quả | Unique trong run theo identity + operation; retry từng item |
| `CrawlEvent` | batch/run/item, thời điểm, mức độ, mã sự kiện, thông điệp đã lọc | Log phân trang và giới hạn retention, không nhồi toàn bộ vào một JSON lớn |

### 4.1. Quy tắc chuẩn hóa và chống trùng

1. Giữ `sourceType`, `sourceModel`, metadata nguyên bản và nội dung nguyên văn. Chuẩn hóa sang `image`, `video`, `text`, `audio`, `website`, `skill`, `structured`, `taste`, `other`; loại lạ giữ nhãn gốc và map `other`.
2. Tách `contentStatus` (`valid`, `incomplete`, `needs_review`) với trạng thái media (`pending`, `downloading`, `ready`, `missing`, `failed`, `restricted`, `not_available`). Không để thiếu video khiến mất prompt text hợp lệ.
3. Model chuẩn qua bảng alias được kiểm soát. Không suy đoán model còn thiếu từ category; sửa loại/model bằng override riêng, lần sync sau không đè quyết định thủ công.
4. Nguồn có ID bền vững dùng ID đó. YouMind ưu tiên định danh trong URL/detail; nếu chưa có thì canonical URL + child key. Lưu `ym_...` như ID legacy. Với collection không có child key bền vững, dùng manifest ánh xạ và chuyển xung đột sang review, không tự ghép/xóa prompt con.
5. Upsert theo identity nguồn. Hash nội dung chỉ phát hiện thay đổi và gợi ý trùng liên nguồn; **không tự gộp/xóa** hai nguồn vì giống chữ hoặc cùng title. URL canonical không xóa phần phân biệt prompt con.
6. Đồng bộ không sửa ghi chú, yêu thích, archive hoặc override do người dùng đặt. Nội dung crawl đổi thì thêm revision, cập nhật con trỏ bản hiện tại.
7. Giữ nguyên placeholder, xuống dòng và Unicode trong prompt. Slug/path mới dùng ASCII lowercase kebab-case; path không phụ thuộc title nên sửa title không làm mất media.
8. Giữ timestamp gốc trong raw metadata. Timestamp thiếu timezone chỉ đổi UTC khi xác định được timezone adapter; chưa xác định thì để thời gian chuẩn null và gắn cảnh báo, không giả là UTC.
9. Index đầu tiên: identity unique; danh sách theo `(sourceId, normalizedType, lastSeenAt, id)`; revision theo prompt; media theo revision; queue theo `(status, nextAttemptAt)`; mọi FK dùng join. Tìm kiếm nội dung dùng chỉ mục text phù hợp sau kiểm tra dữ liệu đa ngôn ngữ; chưa cần vector database.

## 5. Kho ảnh/video và liên kết nhất quán

### 5.1. Biến môi trường đề xuất

```dotenv
# Chỉ đọc khi import legacy; không trả đường dẫn này về trình duyệt.
PROMPT_LEGACY_ROOT=D:/claude-data/crawl-prompt
# Gốc dữ liệu runtime của hệ thống crawl mới, ngoài Git.
PROMPT_CRAWL_DATA_ROOT=D:/claude-storage-local/crawling-data
# Kho media chuẩn mới; web và worker phải cùng truy cập được.
PROMPT_MEDIA_ROOT=D:/claude-storage-local/crawling-data/media
# Python environment riêng, có phiên bản dependency được khóa khi triển khai.
PROMPT_PYTHON_EXECUTABLE=D:/claude-storage-local/prompt-crawler/.venv/Scripts/python.exe
# Profile crawler riêng; không dùng profile Muse hay browser cá nhân.
PROMPT_BROWSER_PROFILE_ROOT=D:/claude-storage-local/prompt-crawler/browser-profiles
PROMPT_SCHEDULER_TIMEZONE=Asia/Ho_Chi_Minh
```

Các path trên là ví dụ cấu hình, chưa tạo thư mục/môi trường. `PROMPT_CRAWL_DATA_ROOT` là gốc staging/manifest/log; `PROMPT_MEDIA_ROOT` mặc định bằng `<PROMPT_CRAWL_DATA_ROOT>/media` nếu không cấu hình riêng. `PROMPT_MEDIA_ROOT` quản lý cả ảnh, video, thumbnail để tránh cấu hình lệch hai kho. Nếu cần tách ổ sau này, thêm storage backend có định danh; không ghép nhiều biến path trực tiếp vào từng bản ghi. Không dùng biến `NEXT_PUBLIC_*` cho đường dẫn máy chủ.

Giờ chạy/enabled từng nguồn lưu database để sửa trên web; timezone mặc định từ env. Tài liệu triển khai phải nêu rõ path Windows khi chạy native và path mount khi chạy Docker. Thay root env giữ nguyên `storageKey` và cần xác minh file ở root mới trước khi bật phục vụ.

### 5.2. Cấu trúc chuẩn

```text
<PROMPT_MEDIA_ROOT>/
  meigen/<prompt-id>/<asset-id>.jpg
  meigen/<prompt-id>/<asset-id>.mp4
  prompthero/<prompt-id>/<asset-id>.mp4
  prompts-chat/<prompt-id>/<asset-id>.webp
  youmind/<prompt-id>/<asset-id>.mp4
```

Database lưu ví dụ `youmind/<prompt-id>/<asset-id>.mp4`. Web cấp URL `/api/prompts/media/<asset-id>` sau kiểm tra phiên/quyền, không trả `file:///D:/...`. Video hỗ trợ HTTP Range, seek, MIME phù hợp; thumbnail tải lười, video chỉ tải khi mở/xem, không tự phát hàng trăm clip trong danh sách.

### 5.3. Nhập media cũ và tính toàn vẹn

1. Adapter lập manifest từ JSON/metadata: prompt identity, locator nguồn, remote URL, vai trò, file dự kiến. MeiGen/prompts.chat dùng cấu trúc type + thư mục prompt; PromptHero dùng thư mục slug-ID; YouMind dùng `video_files` đã khai báo. Mọi công thức phải đối chiếu thư mục thật ở giai đoạn triển khai, không đoán `slug + id` là đúng cho tất cả.
2. Cho phép đọc bổ sung `metadata.json` khi JSON tổng chưa đủ ánh xạ. Nếu nhiều file ứng viên hoặc không chứng minh được cặp remote/local, ghi `ambiguous` vào báo cáo review; không nối nhầm file cho prompt khác.
3. Import mặc định **copy** file sang kho chuẩn, giữ nguyên nguồn cũ; dự toán dung lượng trước khi copy. Các file nguồn có tên tiếng Việt được ánh xạ sang tên ASCII theo asset ID trong kho mới.
4. File ghi tạm `.part`, kiểm tra dung lượng/MIME/checksum rồi atomic rename trong cùng filesystem. Chỉ cập nhật asset thành `ready` sau khi file đích đã hoàn tất. Lần lập plan này không thực hiện việc đọc/kiểm tra nội dung media.
5. Không có transaction chung cho file và DB: asset `pending` tồn tại trước; thao tác copy/download có khóa idempotency, xong mới commit liên kết sẵn sàng. Nếu crash sau rename nhưng trước cập nhật DB, retry nhận lại file theo checksum thay vì tạo bản sao.
6. Job đối soát tìm file thiếu, file chưa gắn, `.part` quá hạn và liên kết sai. File lỗi không khiến mất prompt; UI báo “thiếu file” và có retry. Không tự xóa file mồ côi trong đợt đầu.
7. Resolve path phải nằm trong root cho phép, kiểm tra cả symlink/junction; chặn `..`, đường dẫn tuyệt đối từ JSON và path traversal. Download chỉ từ hostname nguồn/CDN đã khai báo, kiểm tra lại redirect; URL remote không trở thành proxy tùy ý.
8. Ảnh YouMind có URL tương đối `/cdn-cgi/...`; adapter resolve theo origin YouMind và giữ URL gốc để truy vết, không coi là local path.

### 5.4. Kết quả đối soát đường dẫn bổ sung ngày 2026-11-11

Đã đọc JSON tổng và `metadata.json` của các prompt để ánh xạ ID với thư mục; chỉ liệt kê tên/path ảnh/video, không mở nội dung file. Chưa xác minh file hỏng, MIME hoặc đúng hình ảnh/nội dung video. **Đây là liên kết trong dữ liệu nguồn, chưa phải liên kết database/web đã triển khai.**

| Nguồn | Prompt ở lượt đối soát | File ảnh/video có trên đĩa | File có tham chiếu và tồn tại | Tham chiếu nhưng thiếu file | File chưa có tham chiếu |
|---|---:|---:|---:|---:|---:|
| MeiGen | 10.428 | 5.214 | 5.214 | 12.863 | 0 |
| PromptHero | 646 | 1.974 | 1.974 | 0 | 0 |
| prompts.chat | 2.903 | 768 | 768 | 0 | 0 |
| YouMind, lượt đầu | 932 | 418 | 413 | 0 | 5 |

- MeiGen: 2.699 prompt có ít nhất một file tìm thấy; 7.728 prompt có tham chiếu bị thiếu file; 1 prompt không có tham chiếu local. Không dùng tên file đã được khai báo để đánh dấu tải xong.
- PromptHero: cả 646 prompt có ít nhất một file local, nhưng file đó có thể chỉ là thumbnail. Con số này không có nghĩa cả 646 có video.
- prompts.chat: 690 prompt có file local, 2.213 không có tham chiếu local. Nhiều prompt là text/skill nên không có media là bình thường, không tự coi là lỗi.
- YouMind: 411/932 prompt có file local được tham chiếu, 521 không có tham chiếu local. Ảnh có URL remote không được tính là file ảnh đã tải.
- **Nguồn đang thay đổi:** JSON YouMind tăng từ 872 ở khảo sát đầu lên 932 ở lần đối soát. Lần kiểm tra tiếp theo thấy **6** MP4 chưa có trong `video_files`, nằm trong các thư mục `action-movie-plane-scene-61`, `max-effort-motion-design-showreel-11524`, `post-apocalyptic-desert-truck-action-8114`, `potato-wedges-commercial-storyboard-9758`, `robot-hummingbird-disassembly-animation-13695`, `snowy-university-morning-vlog-12010`. Không tìm thấy prompt có slug trùng các thư mục này trong JSON tổng tại lúc kiểm tra.
- Chưa kết luận sáu file trên mất prompt vĩnh viễn: có thể crawler đã tải file nhưng chưa export JSON. Khi triển khai phải tạo snapshot manifest ở ranh giới batch hoàn tất, đối soát lại rồi mới phân loại mồ côi. Không tự xóa hoặc gắn vào prompt chỉ dựa trên tên gần giống.

Màn hình đối soát phải tách ba nhóm: **prompt không cần/chưa có media**, **tham chiếu media nhưng file thiếu**, **file có trên đĩa nhưng chưa có prompt tham chiếu**. Các nhóm này không đồng nghĩa nhau.

## 6. Batch job và cập nhật mỗi ngày

### 6.1. Các chế độ trên web

| Chế độ | Hành vi |
|---|---|
| Nhập dữ liệu có sẵn | Đọc export local → xem trước số lượng/lỗi → nhập DB và copy media có kiểm soát; không gọi site |
| Kiểm tra prompt mới | Discovery + so sánh identity; báo số mới/đã biết/cần kiểm tra, chưa tải media |
| Đồng bộ tăng dần | Discovery → lấy chi tiết mới/thay đổi → chuẩn hóa → lưu revision → tải media theo chính sách |
| Quét đối soát | Duyệt phạm vi rộng hơn để tìm bản cập nhật, bỏ sót hoặc URL ngừng truy cập; không xóa tự động |
| Tải lại media / thử lại lỗi | Chỉ xử lý item/media được chọn; không crawl lại toàn bộ catalog |

Mặc định đồng bộ mới lấy metadata cho mọi loại, ưu tiên tải video + thumbnail; ảnh cũ được nhập nếu có sẵn, ảnh mới có thể để `pending` theo cấu hình nguồn. Các loại khác không chạy thêm xử lý nghiệp vụ. UI cho biết policy này để “xong đồng bộ” không bị hiểu là mọi ảnh đã tải hết.

### 6.2. Trạng thái và tiến độ

- Batch/run: `queued → running → succeeded | partial | failed | cancelled`; `waiting_for_user` khi browser cần thao tác người dùng. Hủy có trạng thái trung gian `cancelling`.
- Work item: `queued → running → succeeded | retry_wait | failed | skipped | cancelled`.
- Phase rõ ràng: discovery, extraction, normalization, media, reconciliation. Discovery chưa xong thì hiển thị số đã phát hiện/đã xử lý, không bịa tỷ lệ hoàn tất toàn site.
- Bộ đếm tách: phát hiện, mới, thay đổi, không đổi, nội dung cần review, media ready/missing/failed, lỗi, bị hạn chế. `partial` nếu có lỗi hoặc phần bắt buộc chưa hoàn tất; media được chủ động hoãn không coi là lỗi nhưng phải có số còn chờ.
- Không có prompt mới chỉ là kết quả hợp lệ khi discovery thành công. HTTP 403, timeout, parse sai hoặc browser bị chặn phải hiện lỗi/cần can thiệp, không hiện “0 mới”.

### 6.3. Lịch hằng ngày và phục hồi

1. Lịch mặc định đề xuất: 06:00, 06:15, 06:30, 06:45 cho MeiGen, PromptHero, prompts.chat, YouMind theo giờ Việt Nam; người quản trị chỉnh trên web. Chỉ bật nguồn sau khi thử incremental đạt yêu cầu.
2. Scheduler chạy trong prompt worker, không phụ thuộc việc mở trang web và không chạy trong vòng đời request Next.js. Máy/worker tắt thì không crawl; web hiển thị heartbeat, lịch trễ và lần thành công cuối.
3. Khi bật lại, enqueue một lượt catch-up cho mỗi nguồn bị lỡ, không tạo hàng chục batch cho từng ngày đã qua. Khóa duy nhất `(sourceId, scheduledSlot)` chống hai scheduler tạo cùng lượt.
4. Nút chạy tay và scheduler dùng cùng cơ chế khóa nguồn. Nếu một nguồn đang chạy, gộp hoặc báo đang có run thay vì chạy song song ghi checkpoint.
5. Claim item trong transaction ngắn bằng `FOR UPDATE SKIP LOCKED`; lease/heartbeat và fencing token ngăn worker cũ tiếp tục ghi sau khi lease đã bị thu hồi. Không giữ transaction DB trong lúc gọi mạng/tải video.
6. Retry lỗi tạm thời tối đa 3 lần, backoff + jitter, tôn trọng `Retry-After`; lỗi parse/challenge chuyển review thay vì retry vô hạn. Hủy dừng nhận item mới, dừng subprocess, chờ ghi checkpoint an toàn.
7. Chỉ advance cursor sau khi danh sách item đã được lưu bền vững; item lỗi còn ở queue để retry. `lastCheckedAt`, `lastSuccessfulSyncAt`, `lastNewFoundAt` có ý nghĩa khác nhau, không cập nhật lẫn nhau.
8. Không dừng chỉ vì gặp một ID cũ. Mỗi adapter xác minh thứ tự newest, quét chồng vùng gần nhất và có quét đối soát hằng tuần; prompt cũ đổi nội dung vẫn có cơ hội tạo revision mới. Chưa biết sort/order của site thì báo giới hạn độ bao phủ.
9. Lưu ID nguyên nhân và log đã lọc; không log cookie, profile, token hay toàn bộ prompt mỗi lần heartbeat. Một site lỗi không làm mất kết quả ba site còn lại.

### 6.4. Phần riêng từng site

| Site | Công việc khi triển khai adapter |
|---|---|
| MeiGen | Tách discovery ảnh/video, xác minh sort/offset và quy tắc dừng; xử lý cập nhật cũ; không mang cam kết “1–3 giây” từ README sang SLA web |
| PromptHero | Browser profile riêng, timeout dài có kiểm soát, trạng thái cần người dùng nếu challenge; một profile không có hai process dùng đồng thời; media có thể có nhiều video/thumbnail |
| prompts.chat | Chuẩn hóa type viết hoa; giữ biến template; thumbnail sinh cục bộ không có URL remote vẫn liên kết được; không đồng nhất category với type |
| YouMind | Hoàn thiện discovery/incremental và định danh collection con; review nhãn video; ánh xạ `video_files`; công bố độ bao phủ 2.200 URL theo báo cáo thay vì coi 872 bản ghi là đã hết site |

Trước khi chạy thật phải review mã crawler và xác minh endpoint/cấu trúc hiện tại. Không mặc định script ngoài repo an toàn hoặc còn hoạt động chỉ vì tài liệu nói đã hoàn thành. Phần nào cần browser tương tác thì tách khỏi đường chạy tự động và hiển thị đúng trạng thái trên web.

## 7. Các trang quản lý

Đề xuất đặt dưới menu **Tài nguyên → Kho prompt**, giữ sidebar chính hiện tại. Áp dụng giao diện song ngữ theo thiết kế hiện có; tên route dùng tiếng Anh.

| Trang | Nội dung và thao tác |
|---|---|
| `/resources/prompts` | Danh sách phân trang 25/50 mục; tìm title/nội dung; lọc nguồn, loại, model, category/tag, chất lượng, media và ngày phát hiện; lưu bộ lọc trong URL |
| `/resources/prompts/[id]` | Prompt nguyên văn, copy, metadata/xuất xứ, revision, gallery ảnh/video, trạng thái file, ghi chú/override, archive và mở nguồn |
| `/resources/crawling-data` | Tổng quan crawl bốn nguồn, lần kiểm tra hằng ngày, worker, lỗi và liên kết đến kho prompt |
| `/resources/crawling-data/sources` | Bốn nguồn: enabled, lịch, lần kiểm tra/lần thành công, mới ở lượt gần nhất, lỗi, độ trễ; kiểm tra ngay/đồng bộ ngay |
| `/resources/crawling-data/jobs` | Batch chờ/chạy/xong/lỗi; lọc nguồn/mode/ngày; hủy và thử lại phần lỗi |
| `/resources/crawling-data/jobs/[id]` | Tiến độ từng nguồn/phase, bộ đếm, item lỗi và lý do, log phân trang, checkpoint, retry có chọn lọc |
| `/resources/crawling-data/import` | Dry-run nhập legacy, báo xung đột/path thiếu/loại cần review/dung lượng dự kiến, xác nhận thực hiện đúng manifest |

“Mới” hiển thị theo lần đầu được hệ thống phát hiện, phân biệt ngày xuất bản ở site. Import ban đầu là baseline, không tính 14.849 mục thành “mới hôm nay”. Khi không có dữ liệu hoặc worker offline, hiện trạng thái thật và cách tiếp tục.

### Quyền

- Kho crawl là tài nguyên dùng chung trong một cài đặt: admin cấu hình nguồn, import, chạy/hủy batch và chỉnh chuẩn hóa. Người dùng được cấp quyền Tài nguyên xem kho; thiếu quyền thì không có cả số đếm và URL media.
- Ghi chú/yêu thích là dữ liệu cá nhân theo user. Quyền dùng kho prompt thuộc Tài nguyên, không yêu cầu quyền YouTube.
- Kiểm tra quyền trong page, service/action và media handler. Không chỉ ẩn nút. Chưa thêm Workspace/Membership vì auth hiện tại chưa dùng mô hình đó.
- Archive giữ dữ liệu và provenance; không bổ sung xóa vĩnh viễn hàng loạt trong bản đầu.

## 8. Phần tạm hoãn

Tạm bỏ việc dùng prompt video trong YouTube Studio khỏi đợt triển khai này. Chưa làm nút “Dùng trong Studio”, tạo/điền video hoặc cảnh nháp, bảng `PromptStudioReference`, hay luồng sinh/ghép clip từ kho prompt. Khi cần sẽ lập kế hoạch tích hợp riêng.

Prompt video và media liên quan vẫn được crawl, chuẩn hóa, lưu, tìm kiếm và xem trong kho như các loại prompt khác.

## 9. Thứ tự triển khai và điều kiện nghiệm thu

Các mốc dưới đây là thứ tự công việc, không phải kế hoạch giao cho agent. Chỉ sang mốc tiếp theo khi đầu ra trước đủ dùng.

### Mốc 0 — Hợp đồng dữ liệu và khả năng chạy nguồn

- [ ] Review script/entrypoint/dependency của bốn crawler khi bắt đầu triển khai; lập adapter contract và khóa phiên bản môi trường Python riêng.
- [ ] Chốt identity YouMind/collection, mapping loại/model, trạng thái và các trường chưa có timezone.
- [ ] Lập manifest dry-run đủ 14.849 bản ghi hoặc ghi rõ export đã đổi; báo số hợp lệ/review/trùng và path media thiếu/không rõ.
- [ ] Kiểm tra dung lượng kho đích và đường mount web/worker; xác nhận cơ chế không sửa nguồn cũ.

**Đạt khi:** có mapping kiểm tra được cho cả bốn nguồn, không còn quy tắc ghép media bằng phỏng đoán; chưa cần mở media trong hội thoại.

### Mốc 1 — Database và nhập legacy

- [ ] Viết migration, constraint, index và service quyền; không tái cấu trúc các bảng Studio đang có nếu không cần.
- [ ] Import có preview, chunk, checkpoint và idempotency; lưu raw metadata/revision/provenance.
- [ ] Copy media theo manifest vào kho chuẩn và tạo báo cáo đối soát; placeholder/lỗi không bị gắn nhãn hợp lệ tự động.
- [ ] Nhập lại cùng dữ liệu không nhân đôi prompt/revision/file; chỉnh nguồn tạo revision đúng.

**Đạt khi:** số lượng DB đối chiếu được với input và các bản loại/review; dừng rồi chạy tiếp không mất liên kết. Backup trước import thật; không đụng DB phát triển khi chạy integration test.

### Mốc 2 — Kho prompt trên web

- [ ] Danh sách, bộ lọc, tìm kiếm, chi tiết, revision, archive và ghi chú cá nhân.
- [ ] Media handler có quyền, Range và trạng thái thiếu file; lazy-load đúng.
- [ ] Trang nguồn và lịch sử import đọc số thật từ DB.
- [ ] Kiểm tra trang thật desktop/mobile, light/dark, tiếng Việt/Anh và điều hướng bàn phím.

**Đạt khi:** tìm được prompt bất kỳ ở bốn nguồn, xem đúng media liên quan, không lộ file/nội dung khi gọi URL trực tiếp bằng tài khoản thiếu quyền.

### Mốc 3 — Điều khiển batch từ web

- [ ] Prompt worker riêng, contract adapter, source lease, heartbeat, retry, cancel, recovery và log.
- [ ] Chạy tay từng nguồn hoặc cả bốn; job lỗi một nguồn không chặn phần còn lại.
- [ ] Trang jobs và chi tiết có bộ đếm/phase đúng, retry từng item.
- [ ] YouMind có incremental hoạt động và kiểm tra nhãn/định danh trước khi được bật lịch.

**Đạt khi:** thử batch nhỏ từng nguồn; kill/restart worker, lỗi mạng, challenge và cancel đều có trạng thái/khôi phục đúng. Không chặn worker sinh clip Studio.

### Mốc 4 — Lịch hằng ngày

- [ ] Lưu lịch trên web, scheduler có idempotency, catch-up và trạng thái offline/trễ.
- [ ] Có lần kiểm tra mới nhất, lần thành công cuối, số mới/thay đổi/lỗi và link batch theo ngày.
- [ ] Quét chồng + đối soát tuần; kiểm tra tình huống ID cũ xuất hiện trước ID mới, nguồn đổi sort và cập nhật prompt cũ.
- [ ] Theo dõi tối thiểu hai chu kỳ lịch liên tiếp, trong đó có một lần worker tắt rồi bật lại.

**Đạt khi:** không cần mở web để chạy; không tạo hai lượt cùng slot; không báo “không có mới” khi discovery hỏng.

## 10. Kiểm thử, vận hành và bàn giao

### Kiểm thử cần có khi triển khai

- Fixture JSON nhỏ của cả bốn schema: uppercase type, tác giả object, URL tương đối, thumbnail local-only, nhiều video, collection con, tên file cũ Unicode, timestamp thiếu timezone và bản ghi nội dung nghi vấn.
- Import lại/đổi thứ tự JSON/đổi ID legacy YouMind không tạo bản trùng sai; sửa title không đổi storage key; nội dung đổi tạo revision và giữ nguyên lịch sử cũ.
- Hai worker/scheduler cùng lúc; lease hết hạn; worker cũ ghi trễ; crash tại các điểm trước/sau rename/commit; retry và cancel đều không nhân file hay đánh dấu thành công sai.
- File thiếu, mapping mơ hồ, disk full, env sai, mount không có, traversal/junction ra ngoài root; video Range hợp lệ/không hợp lệ và quyền gọi trực tiếp.
- Integration test chỉ dùng `personal_workspace_test`, test media dùng thư mục tạm; không tải toàn bộ site hay đọc kho video thật trong unit test. Smoke test mạng với số lượng nhỏ tách riêng.
- Chạy kiểm tra chuẩn của app cho phần thay đổi: typecheck, lint, test và build. UI kiểm tra bằng trang thật theo quy tắc dự án.

### Vận hành và quay lui

- Một nơi quản lý lịch trong hệ thống mới. Khi chuyển đổi, kiểm kê lịch Task Scheduler/script daily cũ; chỉ tắt các lịch tương ứng đã xác nhận để tránh hai pipeline cùng ghi, không tự xóa task không liên quan.
- Backup PostgreSQL + kho media + manifest ánh xạ theo cùng mốc; cấu hình/secret lưu riêng. Thử restore và đối soát liên kết trước khi coi bàn giao xong.
- Có runbook: bật/tắt worker, đổi root env, hết dung lượng, browser cần đăng nhập, retry một nguồn, khôi phục batch và chạy đối soát. Log có retention; bản ghi prompt/revision không tự xóa theo retention log.
- Nếu có lỗi: tắt lịch/nguồn và dừng worker, giữ DB/manifest để điều tra; không sửa hoặc xóa kho crawl gốc. Quay lui ứng dụng cần tương thích migration bổ sung; không mặc định rollback bằng drop bảng dữ liệu đã nhập.

### Bộ đầu ra cần bàn giao sau triển khai

1. Migration + data dictionary + adapter contract cho bốn nguồn.
2. Import dry-run/report và bảng đối soát prompt ↔ revision ↔ media.
3. Kho prompt, quản lý nguồn/lịch và batch jobs dùng được trên web.
4. Env example, cấu hình worker/mount và runbook khôi phục/backup.
5. Bằng chứng kiểm thử và nghiệm thu các mốc 0–4.

**Phạm vi hiện tại hoàn thành khi có file kế hoạch này để duyệt. Các checklist trên là công việc triển khai tiếp theo, chưa được đánh dấu hoàn tất.**
