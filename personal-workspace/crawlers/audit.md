# Kiểm toán & Chuẩn hóa 4 Nguồn Crawler Prompt (Task T1)

Tài liệu này tổng hợp kết quả khảo sát chỉ-đọc của 3 subagent (MeiGen, PromptHero, prompts.chat + YouMind) và đối chiếu trực tiếp toàn bộ `16,154` bản ghi export / `36,899` file trên đĩa (`36,628,230,242` bytes ≈ `34.11 GiB`) tại `D:\claude-data\crawl-prompt\` ở thời điểm chụp snapshot `2026-11-11`.

- Snapshot manifest & kiểm toán máy đọc (ngoài Git):
  - `D:\claude-storage-local\crawling-data\manifests\legacy-snapshot-2026-11-11.json`
  - `D:\claude-storage-local\crawling-data\manifests\legacy-deep-audit-2026-11-11.json`
- Schema TypeScript đồng bộ: [contracts.ts](file:///D:/Claude-storage/personal-workspace/app/src/modules/prompts/contracts.ts)
- Lockfile Python 3.12 thống nhất: [requirements.lock](file:///D:/Claude-storage/personal-workspace/crawlers/requirements.lock)
- Giao thức chạy subprocess: [protocol.md](file:///D:/Claude-storage/personal-workspace/crawlers/protocol.md)
- Bộ vector kiểm thử `contentHash` TS/Python: [hash-vectors.json](file:///D:/Claude-storage/personal-workspace/crawlers/hash-vectors.json)

---

## 1. Đối chiếu Snapshot thực tế (Cập nhật từ `14,849` lên `16,154` bản ghi)

Kế hoạch kiến trúc ban đầu ghi `14,849` bản ghi do `youmind-prompts` khi đó chỉ có `872` bản ghi; thực tế đến `2026-11-11`, YouMind đã chạy tới `2,177` bản ghi (`+1,305` bản ghi), nâng tổng toàn kho lên **`16,154` bản ghi**:

| Nguồn | File Export Chính | SHA-256 Export JSON | Bytes Export | Số bản ghi | Thư mục đĩa & Tổng file | Dung lượng đĩa (bytes) | DB SQLite hiện có |
|---|---|---|---|---:|---|---:|---|
| **`meigen`** | `meigen-prompts/exports/all_prompts.json` | `340e13612f1bfade08379a8a9097fa0d35e82b1a18206a0b4d11100cdb4bc5f2` | `30,557,100` | **10,428** (`8,469` image, `1,959` video) | `prompts/`: **26,070** (`10,428` `.json`, `10,428` `.md`, `2,735` `.jpg`, `1,959` `.mp4`, `407` `.png`, `113` `.webp`) | `18,050,777,297` | `database/meigen.db` (`prompts: 10,428`) |
| **`prompthero`** | `prompthero-video/exports/all_prompts.json` | `62b972e988f3db9a211a80caf9e47caa6c0d501b05ff5c3c56ea43dbe4722fa3` | `1,296,632` | **646** (`416` verified, `230` incomplete) | `prompts/`: **3,266** (`1,328` `.mp4`, `646` `.json`, `646` `.md`, `577` `.jpg`, `69` `.webp`) | `9,197,741,392` | `database/prompts.db` (`prompts: 646`, `crawl_queue: 646`) |
| **`prompts-chat`** | `prompts-chat/exports/all_prompts.json` | `0d70b30e7c7aec09210d080de7fe909aa309d91ad250ebb6f3660e94bc7a2e61` | `16,577,742` | **2,903** (`TEXT: 1903`, `IMAGE: 645`, `SKILL: 176`, `VIDEO: 88`, `TASTE: 86`, `AUDIO: 4`, `STRUCTURED: 1`) | `prompts/`: **6,574** (`2,903` `.json`, `2,903` `.md`, `489` `.jpg`, `84` `.jpeg`, `78` `.webp`, `78` `.mp4`, `39` `.png`) | `563,653,559` | `database/prompts.db` (`prompts: 2,903`, `media_downloads: 770`) |
| **`youmind`** | `youmind-prompts/data/all_prompts.json` | `20d471a75334ab4584108c8662a381682b47adacf6ea8b831b0a70040e9db78a` | `7,994,445` | **2,177** (`video: 1692`, `image: 483`, `website: 2`; `3` packs) | `videos/`: **989** `.mp4` (`996` subdirs, `9` rỗng, `987` có file) | `8,816,057,994` | `database/prompts.db` (`prompts: 2,177`, `crawl_state: 2,200`) |
| **Tổng** | — | — | `56,425,919` | **16,154** | **36,899** files (chưa tính log/export/DB) | **36,628,230,242** | Dung lượng trống ổ `D:\`: `362.85 GiB` |

---

## 2. Chốt Dependency Python 3.12 Thống Nhất

Mặc dù các script cũ mang dấu vết Python 3.11 và rải rác `httpx`/`requests`/`curl_cffi`/`PIL`/`cv2`/`bs4`/`playwright`, tập thư viện cần thiết cho **tất cả 4 adapter mới trong Python 3.12** hội tụ về **6 dependency trực tiếp** (tổng `17` gói đã giải phụ thuộc và khóa SHA-256 trong [requirements.lock](file:///D:/Claude-storage/personal-workspace/crawlers/requirements.lock)):

| Nguồn | HTTP / Anti-bot Client | HTML Parser | Browser Runtime | Media Verification |
|---|---|---|---|---|
| **MeiGen** | `curl-cffi==0.17.0` (`impersonate="chrome120"` qua CF) | `beautifulsoup4==4.15.0` (chỉ khi fallback RSC) | Không cần khi API hoạt động (`playwright==1.64.1` sẵn sàng dự phòng) | `pillow==13.0.0`, `opencv-python-headless==5.0.0.93` |
| **PromptHero** | `requests==2.34.2` | `beautifulsoup4==4.15.0` | `playwright==1.64.1` (`channel="chrome"`, `headless=False`, persistent profile) | `pillow==13.0.0`, `opencv-python-headless==5.0.0.93` |
| **prompts.chat** | `requests==2.34.2` | Không (REST JSON API) | Không cần runtime browser | `pillow==13.0.0`, `opencv-python-headless==5.0.0.93` |
| **YouMind** | `requests==2.34.2` | `beautifulsoup4==4.15.0` | `playwright==1.64.1` (`channel="chrome"`, `headless=True` khi bắt stream video) | `pillow==13.0.0`, `opencv-python-headless==5.0.0.93` |

*Lưu ý*: Đã bỏ `httpx` dư thừa (chỉ nằm trong script thăm dò `prompts-chat`) và chuyển từ `opencv-python` sang `opencv-python-headless` để tránh phụ thuộc thư viện GUI nặng trên server/worker Windows.

---

## 3. Khóa Quy tắc Canonical Identity (`sourceIdentity`)

Mọi ID nội bộ do legacy tự đánh số thứ tự hoặc phụ thuộc vị trí DOM **không** được dùng làm khóa đồng bộ chính. Hợp đồng định danh tại `computeSourceIdentity` ([contracts.ts#L923-L1047](file:///D:/Claude-storage/personal-workspace/app/src/modules/prompts/contracts.ts#L923-L1047)) quy định:

| Nguồn | `identityKind` | Quy tắc sinh `sourceIdentity` | Dữ liệu kiểm chứng trên tập legacy |
|---|---|---|---|
| **`meigen`** | `site_id` | Chuỗi `id` gốc từ API (`19`-digit X Tweet ID hoặc `community_<uuid>`) | `10,428/10,428` khớp `SAFE_ID_REGEX`. **Cảnh báo**: legacy cắt `folder_name = f"{slug}-{id}"[:60]` (`crawler.py:316`) làm cụt đuôi ID nhưng chưa trùng trên 10,428 thư mục; T2/T3 không dựa vào tên thư mục làm ID. |
| **`prompthero`** | `site_id` | `ph_<hex>` (vd `ph_df66e1cae3a`) tách từ `/prompt/([a-f0-9]+)` (`extractor.py:26-32`) | `646/646` khớp `SAFE_ID_REGEX`. **Cảnh báo**: `prompts.slug` & `source_url` không update khi `ON CONFLICT(id)` (`db.py:75-90`), dễ văng `IntegrityError` nếu slug đổi. |
| **`prompts-chat`** | `site_id` | CUID / string ID từ API (`cmwats8qb0001if084qtdl162` hoặc `githubsponsors14`) | `2,903/2,903` khớp `SAFE_ID_REGEX`. Canonical URL `https://prompts.chat/prompts/{id}_{slug}` cố định theo `{id}`. |
| **`youmind`** (prompt đơn) | `route_site_id` | **Bắt buộc giữ namespace + trailing numeric ID**: `prompt:<id>` cho `/prompts/...` và `video-prompt:<id>` cho `/video-prompts/...` (sau khi bỏ locale `/vi-VN/`, `/zh-CN/`...) | **Phát hiện va chạm nghiêm trọng**: `ym_000001..ym_002177` trong legacy chỉ là `COUNT(*) + 1` (`crawler.py:350-354`). Trên `2,174` URL đơn (`100%` có trailing integer), nếu chỉ lấy số cuối **sẽ trùng 4 cặp ID** giữa `/prompts/` và `/video-prompts/`: **`653`** (`ym_000259` vs `ym_001153`), **`509`** (`ym_000747` vs `ym_001077`), **`5062`** (`ym_001078` vs `ym_000866`), **`13460`** (`ym_000946` vs `ym_001920`). Kết hợp `(namespace, numeric_id)` cho tỷ lệ duy nhất **`2,174 / 2,174 = 100%` (0 va chạm)**. |
| **`youmind`** (`prompts-pack`) | `route_site_id` / `pack_child_key` / `legacy_fallback` | Ưu tiên theo link chi tiết con (`/prompts/...` hoặc `/video-prompts/...` -> `route_site_id`, `"ok"`). Nếu inline có key DOM/RSC hoặc manifest xác minh -> `pack:<packSlug>:<childKey>` (`pack_child_key`, `"ok"`). **Cấm dùng `contentHash` hay `#prompt-{idx+1}` làm identity**: nếu chỉ neo 1-1 qua legacy manifest dùng `pack:<packSlug>:legacy:<legacyId>` (`"needs_review"`); nếu mơ hồ/nhiều inline chưa có key dùng khóa tạm `pack:<packSlug>:ambiguous:<provisional>` (`"ambiguous"`, đưa vào quarantine, không tự gộp). | Trên đĩa chỉ mới có `3` bản ghi `Collection` (`ym_000001..3`), **`0` file `.html`** trên đĩa nên offline không chứng minh được pack HTML live có `data-*`/child link hay không (sẽ probe bằng Playwright ở T3). Các bản ghi `ym_000001..3` cần khởi tạo manifest `needs_review` (`childKey: null`) để map ở T2 thay vì đoán hash. |

---

## 4. Khóa Chuẩn hóa Type, Model, Metadata & Timestamp

### 4.1. `normalizedType` (9 giá trị trong `NORMALIZED_PROMPT_TYPES`)

- **`image`**, **`video`**, **`text`**, **`audio`**, **`website`**, **`skill`**, **`structured`**, **`taste`**, **`other`**.
- Xử lý bất thường phân loại legacy khi T2 import / T3 crawl:
  - **YouMind phân loại sai hàng loạt** (`crawler.py:194-195, 316`): quy tắc `"video" in url_lower` đã gán nhãn `video` cho **726 bản ghi** mang model tạo ảnh/LLM (`GPT Image 2`: `482`, `GPT Image 2.5 Sunburst`: `155`, `Nano Banana Pro`: `48`, `Claude Opus 5.5`: `41`), và **`685`** bản ghi `video` không có cả `video_url` lẫn `video_files`. Ngược lại `ym_000002` (`Seedance 2.5`) bị gán thành `image` chỉ vì văn bản chứa chữ `"ảnh"`. Adapter T3 bắt buộc phân loại theo DOM badge -> `<video>` thật -> bảng model; T2 legacy import giữ `sourceType` gốc để đối chiếu và gắn cờ `contentWarnings` / `needs_review` cho nhóm bất đồng nhất giữa `sourceType` và `normalizedModel` + `media` để UI/reconcile xử lý an toàn.
  - **PromptHero lẫn prompt ảnh vào `video`**: hardcode `prompt_type="video"` (`extractor.py:206`) kéo `201` bản ghi chỉ có ảnh thumbnail (như `32k-raw-photo...`) từ sitemap vào tập video. Phân biệt qua JSON-LD `@type == VideoObject` và sự tồn tại của video URL thực.

### 4.2. Chuẩn hóa Model (`MODEL_ALIAS_MAP` — Không đoán bừa fallback)

- Tổng cộng **55** key alias (bao phủ `56` lượt xuất hiện trên `meigen` `16`, `prompthero` `31`, `youmind` `9` trừ `3` chuỗi giao nhau giữa các nguồn + `2` fallback `"dall-e"` / `"unknown"`) đã được ánh xạ vào `MODEL_ALIAS_MAP` ([contracts.ts#L569-L625](file:///D:/Claude-storage/personal-workspace/app/src/modules/prompts/contracts.ts#L569-L625)):
  - Chuỗi vô nghĩa/chung chung (`"other"`, `"unknown"`, `"AI Video"`) map về **`normalizedModel: null`** (vẫn giữ nguyên giá trị gốc trong `sourceModel`).
  - Các biến thể cùng model gom về slug chuẩn, ví dụ `"Nano"` / `"Nanobanana"` -> `"nano-banana"`, `"DALL·E"` / `"DALL-E"` -> `"dall-e"`, `"Stable"` -> `"stable-diffusion"`, `"epiCPhotoGasm"` -> `"epicphotogasm"`.
  - **`prompts-chat`**: trường `bestWithModels` bị exporter cũ làm rơi khỏi `all_prompts.json` nhưng **vẫn còn trong cột `raw_data` của `prompts-chat/database/prompts.db`** (`258` row không rỗng / `23` giá trị distinct như `claude-3-5-sonnet`, `claude-4-5-sonnet`, `gpt-4o`, `gemini-2-5-pro`, `runway-gen4`, `sora 2`...). T2 legacy import và T3 adapter cần đọc trực tiếp từ API / `raw_data` để giữ `sourceModels[]` và mở rộng bảng alias cho nhóm này ở T2/T3.
  - **MeiGen**: bỏ hành vi bịa `"GPT Image"`/`"Seedance"` khi API trả model rỗng (`crawler.py:310`).

### 4.3. Timestamp & Múi giờ (UTC Strict & Lịch thực)

| Nguồn | `created_at` gốc | `updated_at` gốc | `scraped_at` gốc | Chuẩn hóa vào Contract T1 (`parseSourceTimestamp`) |
|---|---|---|---|---|
| **`meigen`** | Không xuất trong JSON; SQLite giữ crawl-created UTC (`+00:00`) | Không có | ISO UTC (`+00:00`, `10,428`) | `scrapedAt` giữ UTC ISO; `crawler.log` dùng giờ local UTC+7 (không parse làm dữ liệu DB). |
| **`prompthero`** | ISO `Z` (`442` từ JSON-LD) hoặc rỗng (`204`) | Không có | Naive local (`646`, vd `"2026-11-11T00:31:12.109417"`) | `sourceCreatedAt`: parse `442` có `Z`, `204` -> `null`. `scrapedAt`: adapter T3 phải phát UTC `+00:00` / `Z`; khi T2 import legacy `metadata.json`, gắn `scrapedAtRaw` và cảnh báo `NAIVE_DATETIME_NO_TIMEZONE` thay vì giả định ngầm UTC. |
| **`prompts-chat`** | ISO `Z` (`2,903`) | ISO `Z` (`2,903`) | ISO `+00:00` (`2,903`) | Chuẩn 100%, giữ nguyên chuyển sang UTC ISO `.toISOString()`. |
| **`youmind`** | Chuỗi ngày không giờ/TZ: `1,853` `"19 thg 8, 2026"`, `324` `"May 3, 2026"` | Luôn `null` (`2,177`) | ISO `Z` (`2,177`) | Đặt `sourceCreatedAt: null`, giữ chuỗi ở `sourceCreatedAtRaw` kèm cảnh báo `DATE_ONLY_NO_TIMEZONE` (tránh sai lệch múi giờ). Các ngày không tồn tại theo lịch thực Gregoria bị từ chối với `INVALID_CALENDAR_DATE`. |

### 4.4. Nội dung, `SKILL` & `language`

- **Template variables & `SKILL` multi-file**: `promptText` phải bảo toàn nguyên trạng **100%** (bao gồm khoảng trắng đầu/cuối ở `433` bản ghi `prompts-chat`, `{{...}}`, `${...}`, `{...}`, `[...]` trên `764` prompt của `prompts-chat` và `{{Mixed N}}` trên YouMind, cũng như delimiter ASCII `\u001fFILE:<path>\u001e` trong **`110/176`** item `SKILL` đa file của `prompts-chat`, còn `66/176` là skill một file không có delimiter). Việc tách hiển thị cây file `SKILL` hoặc highlight biến chỉ làm ở lớp UI/derived parser khi đọc; khi tính `contentHash` phải đổi `\r\n -> \n` + chuẩn hóa Unicode `NFC` (giải quyết `5` `prompt_text` và `2` `title` non-NFC ở MeiGen) và **không** dùng Python `.strip()` mặc định để tránh làm hỏng separator `\x1c..\x1f`.
- **Sửa nhãn `language` hỏng trên YouMind**: `100%` (`2,177`) bản ghi YouMind legacy bị dính text label tiếng Việt thành `"endanh"` (`1,453`), `"zhdanh"` (`269`), `"jadanh"` (`107`), `"encategoriesposter"` (`57`), v.v. (`crawler.py:131`). T2 legacy import nên chuẩn hóa hoặc đặt `language: null` + warning `CORRUPT_LEGACY_LANGUAGE` đối với các chuỗi không khớp ISO-639; T3 trích theo DOM text node cô lập.
- **Sửa `extraction_status` của MeiGen**: `14` bản ghi MeiGen bị gắn `incomplete` (`crawler.py:415`) thực chất chỉ là prompt hợp lệ ngắn `<= 10` ký tự (`"Paris"`, `"Goblin"`, `"Batman"`, `"Viking"`, `"明暗"`). Chuẩn hóa thành `contentStatus: "valid"` nếu có đủ ID + `promptText` không rỗng + media/URL hợp lệ.

---

## 5. Bản đồ Media, Giải mã Độ lệch Đĩa & CDN Allowlist

### 5.1. CDN Hostnames cho phép (`ALLOWED_MEDIA_HOSTS`)

- **`meigen`**: `images.meigen.ai` (`100%` trên toàn bộ `18,078` media URLs của `10,428` bản ghi).
- **`prompthero`**: `cdn.prompthero.com` (`100%` trong `all_prompts.json`), `img.prompthero.com` (observed trong HTML `<video poster>` & responsive srcset).
- **`prompts-chat`**: `prompts-chat-space.fra1.digitaloceanspaces.com` (`492` `media_url` / `488` `images+videos`), `cdn1.wiro.ai` (`105` / `97`), `v3b.fal.media` (`104` / `101`), `i.ibb.co` (`3` / `2`), `pbs.twimg.com` (`2` / `2`), `ik.imagekit.io` (`1` `media_url`). *(Lưu ý: `author.avatar` của `prompts-chat` dùng `11` host ngoài như `avatars.githubusercontent.com`, `gravatar.com`, `lh3.googleusercontent.com`... — chỉ giữ dưới dạng URL metadata tác giả, không đưa vào hàng đợi tải `media[]` nên không bị allowlist 6 CDN này chặn.)*
- **`youmind`**: `youmind.com` / `www.youmind.com` (resolve từ `1,178` URL tương đối `/cdn-cgi/image/...`), `cms-assets.youmind.com` (`6` ảnh trực tiếp + nằm nhúng trong `/cdn-cgi/image/...` + `986` `video_url`), `video.twimg.com` (`20` `video_url`), `pbs.twimg.com` (`990` `image_url` + `1` `video_url` thumbnail bị lẫn).

### 5.2. Giải mã Độ lệch & Bất thường Media từng nguồn

1. **MeiGen — Desync `metadata.json` vs SQLite & `7,728` prompt pending / `12,863` file thiếu**:
   - **Lệch trạng thái**: `crawl_all_pipeline.py:531-535` ở Stage 2 chỉ update bảng `prompts` trong `meigen.db` mà không ghi lại từng `metadata.json`. Do đó `metadata.json` của `1,900` prompt tải ở Stage 2 vẫn ghi `"pending"` (`9,628 pending / 799 verified / 1 failed`), trong khi SQLite (`all_prompts.csv`) là **`2,699 verified / 7,728 pending / 1 failed`**.
   - **Kiểm đếm thực tế trên đĩa (`f"{slug}-{id}"[:60]` khớp `10,428 / 10,428` thư mục)**:
     - **`5,214` file media có mặt trên đĩa** thuộc `2,699` prompt (`1,959` `.mp4` + `1,959` thumbnail video = 100% video; `1,296` ảnh thuộc `740` prompt ảnh).
     - **`12,863` file ảnh thiếu trên đĩa** thuộc **`7,728` prompt `pending`** (trung bình ~`1.66` ảnh/prompt) — do Stage 2 mới chạy 4 batch giới hạn (`150 + 200 + 500 + 1,050 = 1,900` prompt với `ORDER BY prompt_type DESC`).
     - **`1` prompt `failed`** (`2011823507932659844`) có `local_images: []` nhưng `zip()` ở `crawl_all_pipeline.py:503-518` vẫn suýt gắn nhầm `verified` nếu quét lại.
   - **Quyết định T2**: đọc `meigen.db` / `exports/all_prompts.json` làm nguồn chân lý, đối chiếu sự tồn tại thật trên đĩa từng file theo công thức thư mục `[:60]` và đánh dấu `12,863` (+`1` URL failed) asset là `pending` / `failed` để T3 chạy `retry_media`.

2. **PromptHero — Global `<video>` DOM contamination & Thumbnail-only (`201` prompts)**:
   - `extractor.py:99-106` dùng `soup.find_all("video")` toàn trang đã kéo nhầm video của section `"More by @..."` / gợi ý vào `video_02.mp4..video_05.mp4` (ảnh hưởng tới tập `184` prompt có >1 video, tổng `1,328` `.mp4`). T2 khi import đánh dấu `video_02+` hoặc toàn bộ `multi_video` thuộc danh sách cần kiểm tra (`mappingConfidence: "ambiguous"` nếu URL slug video không khớp tiêu đề/ID hoặc kiểm đối chiếu lại ở T3 `reconcile_scan` bằng JSON-LD `contentUrl` / container player chính).
   - `downloader.py:106` ép URL `.png` thành `thumbnail.jpg`, và `is_valid_image()` (`downloader.py:29`) fallback `return True`. Cần xác thực magic bytes trước khi promote vào `PROMPT_MEDIA_ROOT`.
   - `201` thư mục chỉ có `thumbnail.{jpg,webp}` không có `.mp4` (`ref_exists: 1,974`, `ref_missing: 0`).

3. **prompts.chat — `77` video `thumbnail.webp` nằm trong `local_images`**:
   - Khớp tuyệt đối trên đĩa: `768` media files (`0` missing, `0` unreferenced).
   - Riêng `77` video có `images: []`, `image_download_status: "not_available"`, nhưng `media_downloader.py:105` tự trích frame đầu video bằng OpenCV thành `thumbnail.webp` và nhét vào `local_images`. Khi normalize theo contract T1, bắt buộc tách chúng sang **`role: "derived_thumbnail"`** (`mappingConfidence: "derived"`).

4. **YouMind — URL ảnh `/cdn-cgi/image/`, `ym_000021`/`ym_000042` 2 MP4, và `1` MP4 mồ côi**:
   - **Không tải ảnh về đĩa ở bản cũ**: `image_url` có `1,178` đường dẫn tương đối `/cdn-cgi/image/...`. T2/T3 phải chuẩn hóa qua `resolveYouMindImageUrl` ([contracts.ts#L662-L715](file:///D:/Claude-storage/personal-workspace/app/src/modules/prompts/contracts.ts#L662-L715)) để tách cả `remoteUrl` (`https://youmind.com/cdn-cgi/...`) và `cdnOriginalUrl` (`https://cms-assets.youmind.com/...`), xếp trạng thái `pending` để tải bù.
   - **Video trên đĩa (`989` `.mp4`) vs Export JSON (`988` tham chiếu trên `986` bản ghi)**:
     - Có `2` bản ghi chứa `2` MP4 đều tồn tại đủ: `ym_000021` (`luxury-cologne-nocturnal-video-ad-5107`) và `ym_000042` (`ballerina-wandering-video-prompt-1493`).
     - Còn **đúng `1` file MP4 mồ côi** trên đĩa chưa có trong DB/JSON/crawl_state: `youmind-prompts/videos/robot-hummingbird-disassembly-animation-13695/Robot Chim Ruồi Có Thể Tháo Rời.mp4` (do script test ghi thẳng). Không xóa trong T1; T2/T3 xử lý dưới dạng orphan reconciliation hoặc bỏ qua nếu không có record đối ứng.
     - Trong `video_url` legacy còn lọt `1` URL ảnh `pbs.twimg.com/...jpg` (`video_url_hosts`).

---

## 6. Kiểm toán Lỗi Logic & Bảo mật Cần Khắc phục ở T2–T4

| Nguồn | Lỗ hổng / Bug phát hiện (kèm vị trí mã gốc) | Tác động & Cách xử lý ở T2 / T3 |
|---|---|---|
| **MeiGen** | 1) `daily_updater.py:67` gọi `/api/videos?sort=featured` (không dùng `newest`) + dừng sớm `consecutive_seen >= 10` (`81-95, 124-137`) + không sync sửa đổi + hardcode `category_hint="General"` (`128`).<br>2) `daily_updater.py:27-42` bị `crawler.py:45` cướp root logger (`daily_updater.log` 0 bytes) & thiếu `import time` top-level (`163`).<br>3) `crawler.py:316` cắt `[:60]`, thiếu sanitize reserved names/traversal.<br>4) `crawl_all_pipeline.py:503-518` `zip()` làm `failed` có `local_images=[]` biến thành `verified`. | T3 viết adapter `curl_cffi` sạch hoàn toàn độc lập; quét `sort=newest` (hoặc full paginated watermark đối chiếu hash); với `/api/videos` nếu không có `newest` thì đặt overlap window lớn hoặc full list nhẹ (video chỉ ~2k items) và không advance cursor mù. Dùng `UPSERT` giữ `first_seen_at`, sửa bug `zip` bằng đối chiếu từng remote asset. |
| **PromptHero** | 1) `crawler.py:85-93`, `daily_crawl.py:119-125` khi CF `403 "Just a moment"` chỉ `sleep(5)` rồi parse challenge HTML thành `completed` (`[Prompt text unavailable]`).<br>2) `test_connection.py:31-41` thử auto-click checkbox Turnstile.<br>3) `daily_crawl.py:19-28,96` chỉ quét page 1 của 8 URL, giới hạn 100, không phục hồi `processing` kẹt.<br>4) `db.py:150` tăng `attempts` ở mọi trạng thái.<br>5) `extractor.py` bỏ mất `author` (dù có trong JSON-LD/meta) và nhặt nhầm tag từ `/search?q=`.<br>6) `title_generator.py` / `exporter.py` xuất `title_generated` kiểu int `0/1` thay vì bool. | **Tuyệt đối cấm** auto-click Turnstile; phát hiện CF challenge ở cả listing và detail -> exit code `3` (`WAITING_FOR_USER`), không parse HTML, không ghi cursor. Đặt file lock cho `browser_profile`. Trích thêm `author` từ JSON-LD, chỉ quét `<video>` thuộc player chính, hỗ trợ phân trang `?sort=new` có overlap. |
| **prompts.chat** | 1) `update.py:60-82` dừng sớm ngay khi `len(page_new_items) < len(prompts)`, thiếu retry `429` (`43-45`), bỏ qua prompt cập nhật.<br>2) `crawler.py:4-12, 158` bug `--limit` kết hợp `last_page` từng bỏ sót 90 item page 1 (`progress.json` kẹt `last_page: 1`).<br>3) `crawler.py:99` không sanitize `p_id` ghép tên thư mục.<br>4) `media_downloader.py:133-149` ghi `failed_media.json` không có `threading.Lock` trên 6 workers.<br>5) Bỏ rơi `bestWithModels` khỏi JSON export. | T3 giữ client `requests` thuần + OpenCV; dùng watermark `(updatedAt, id)` + overlap window thay vì dừng ngay tại item trùng đầu tiên; bổ sung retry/backoff `429`; gom lỗi về main thread phát JSONL; giữ nguyên `bestWithModels`; validate `p_id` & host allowlist 6 CDN. |
| **YouMind** | 1) Chưa có incremental sync (`checkpoint.json` skip vĩnh viễn cả 22 URL lỗi & 3 packs).<br>2) `discover_all_urls.py` thiếu pagination/Load More, bỏ sót `site-pages/sitemap.xml` (nơi chứa nhiều `prompts-pack`), `parse_collection_page` mới lấy 1 `<textarea>` SSR.<br>3) `run_crawler.py:158-167` tải video TRƯỚC khi check trùng `prompt_hash`.<br>4) `video_downloader.py:125` chỉ intercept URL chứa `"youmind"` (bỏ sót `video.twimg.com`), đôi khi nhặt ảnh `.jpg` `pbs.twimg.com`, đặt tên file tiếng Việt 100 ký tự rủi ro `MAX_PATH`.<br>5) Lệch URL key giữa `discovered_urls.json` (`/prompts/...`) và `prompts.source_url` (`/video-prompts/...`) khiến `reset_failed.py:17` crawl lại. | T3 triển khai discovery từ `site-pages/sitemap.xml` + `prompt-library/sitemap.xml` + `prompts/sitemap/{0..n}.xml` (`404` dừng); theo link con `/prompts/...` trong pack; check trùng/existing trước khi mở Playwright; mở rộng interceptor video cho mọi host trong `ALLOWED_MEDIA_HOSTS.youmind` (bỏ URL ảnh khỏi video pipeline); dùng tên file staged ngắn theo `sourceIdentity`; parse lại `prompt_type` và `language` đúng chuẩn. |
