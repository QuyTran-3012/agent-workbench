# Thiết kế: pipeline "Video triết lý" trong YouTube Studio

Ngày: 2026-11-15. Trạng thái: bản nháp, chờ người dùng duyệt. Chưa có plan, chưa có code.

Nguồn:
- Blueprint `demo-labs/2026-11-ai-video-factory/ai-video-factory-workflow.md`.
- Các quyết định người dùng đưa ra trong phiên ngày 2026-11-15.
- Code lab đọc ngày 2026-11-15: `youtube-channel/remotion/src/videos/story/tach-tra-tap-03/Composition.tsx` (cùng tập 01 và 04), `pipeline/storybook/tach-tra-tap-03/` (script.md, storyboard.csv, caption_tiktok.txt), `scripts/gen-voice-cit.py`.
- Bản clone `youtube-channel/cit-voice-studio/` (Apache-2.0, commit 6fc8d14).
- Code Studio hiện có, đọc cùng ngày: `app/src/modules/studio/` và `app/src/server/job-queue/`.

Quy ước giống spec Muse (`2026-11-09-youtube-studio-muse-pipeline-design.md`):
- **người dùng chốt**: điều người dùng đã nói.
- **Claude tự quyết**: Claude chọn, người dùng sửa được.
- **để builder**: builder tự chọn chi tiết.

## 1. Mục đích

Kênh "Tách trà & chuyện đời" hiện làm video dọc 9:16 hoàn toàn bằng tay trong lab `youtube-channel/remotion`. Mỗi tập cần:
1. Viết script.md và storyboard.csv.
2. Chạy `gen-voice-cit.py` để CIT đọc từng cảnh ra `s#.mp3` và `durations.json`.
3. Chép ảnh cùng nhạc vào `public/`.
4. Viết một `Composition.tsx` mới, phần lớn chép từ tập trước, chỉ đổi mảng `SCENES`.
5. Render bằng CLI.

Tập 01, 03 và 04 cùng một khuôn: ảnh tĩnh có zoom/pan, lời đọc, phụ đề hiện dần, câu trích dẫn tô vàng, tiếng tick, nhạc nền, end card.

Mục tiêu: làm trọn một tập trên web Personal Workspace mà không phải sửa code. Luồng là: viết ý tưởng → AI viết kịch bản → duyệt → tải ảnh cho từng cảnh → CIT đọc → xem trên Remotion Player → render MP4 → tải về.

## 2. Mục tiêu, ngoài phạm vi, điều cấm

**Mục tiêu (người dùng chốt)**

- Pipeline nằm trong YouTube Studio, chọn ở `YouTube ▸ Tạo video`, `Pipeline: ( ) Muse (•) Video triết lý`.
- Dùng chung danh sách video với Muse, có badge pipeline và bộ lọc. Trang chi tiết video chạy luồng riêng theo pipeline.
- Đi theo **hướng A**: lát đầu chạy được trọn từ ý tưởng tới MP4, sau đó mới đắp thêm.
- Kịch bản dùng structured output, không dùng `extractJson`.
- Lát đầu dùng ảnh và nhạc do người dùng tải lên: ảnh cho từng cảnh, nhạc cho từng video.
- Chuyển CIT Voice Studio vào project để code đồng bộ. Lấy đủ 25 giọng CIT. Thiện Minh và Mỹ Duyên là giọng yêu thích.
- Chạy trên Windows trước.

**Ngoài phạm vi lần này (người dùng chốt: nâng cấp sau)**

- Tạo ảnh bằng Gemini và chọn API key trong Studio. Key sẽ thêm ở `Settings ▸ API keys` dưới dạng provider custom URL.
- Thư viện nhạc dùng chung.
- CLI agent: chỉ làm sau khi luồng web đã chạy thử.
- Sơ đồ React Flow, theo dõi ngân sách / model_usage.
- Chạy Docker Compose, chạy trên máy chủ, truy cập từ xa.

**Điều cấm (vẫn tính là thất bại dù chạy được)**

- Upload, đăng, lên lịch hay bình luận YouTube thay người dùng. Chỉ được tạo file MP4 và caption nháp để người dùng tự tải.
- Đóng dấu "trích dẫn thật" khi người dùng chưa duyệt nguồn. Lời AI viết mặc định là "sáng tác". Tập 04 đã ghi rõ "lời kể là sáng tác, không phải trích dẫn nguyên văn".
- Model, ảnh, audio của CIT, venv hay file nhạc lọt vào Git.
- Web nhận đường dẫn file, lệnh shell hay URL tùy ý từ người dùng để đọc hoặc ghi. Chỉ nhận file tải lên đã qua kiểm tra.
- Phá luồng Muse đang chạy: các video `ai_muse` cũ vẫn tạo, duyệt, render như trước.
- Sửa code lab trong `youtube-channel`: chỉ chép sang, không import chéo.

## 3. Ràng buộc

- Stack, quyền và cách kiểm tra UI giữ như spec Muse mục 3. YouTube là module admin cấp. Dữ liệu của người nào chỉ người đó thấy.
- Remotion 4.0.541. Player trên web và renderer trong worker dùng cùng code composition.
- CIT là dịch vụ Python FastAPI chạy local, mặc định cổng 8001. Model khoảng 285 MB, venv khoảng 473 MB, cả hai để ngoài Git. Venv phải tạo lại bằng `uv sync` vì đường dẫn bên trong là tuyệt đối (giống bài học Graphify ngày 2026-11-14).
- Job dùng lại `StudioJob` và pg-boss (`app/src/server/job-queue/`) với lease, heartbeat và hủy như các job hiện có.
- File nặng lưu dưới `storageRoot()` (`D:\claude-storage-local\...`), theo các helper trong `storage.ts`.
- Giấy phép nhạc: file `music.mp3` hiện tại tải từ Pixabay và chưa ai kiểm tra giấy phép. Người dùng tự chịu trách nhiệm nhạc mình tải lên. UI chỉ cần nhắc một dòng.

## 4. Luồng người dùng

1. **Tạo video mới**: chọn pipeline "Video triết lý". Pipeline gắn cố định với video. Ở pipeline này, form có:
   - ý tưởng (hoặc dán sẵn kịch bản, dùng lại `sourceKind`),
   - ngôn ngữ, mặc định vi,
   - giọng (từ kho giọng, mặc định lấy từ cài đặt Studio),
   - thời lượng mong muốn.

   Tỉ lệ khung cố định 9:16 (Claude tự quyết, theo các tập lab). Form không có nhân vật, bối cảnh hay tài khoản Muse.
2. **AI viết kịch bản** (job nền `philo_script` trên queue STUDIO_AI). Kết quả gồm tiêu đề, danh sách cảnh và caption TikTok (mục 5.3). Video chuyển sang **chờ duyệt**.
3. **Duyệt kịch bản**: người dùng sửa lời đọc từng cảnh, sắp lại thứ tự, thêm hoặc xóa cảnh, sửa caption TikTok, mô tả ảnh, motion và trạng thái trích dẫn của từng câu (mục 5.3).
4. **Ảnh và nhạc**: tải một ảnh lên cho mỗi cảnh và một file nhạc cho video (nhạc có thể bỏ trống). Chỉnh motion từng cảnh: zoom từ/đến, hướng pan, tick có/không. Bước này làm song song với bước 5 được.
5. **Đọc giọng** (job nền `philo_tts` trên queue mới STUDIO_TTS). CIT đọc từng cảnh, mỗi cảnh ra một mp3 kèm thời lượng thật. Sửa lời một cảnh thì chỉ cảnh đó bị đánh dấu cần đọc lại.
6. **Xem thử**: Remotion Player phát toàn bộ video với ảnh, giọng, phụ đề và nhạc.
7. **Render** (job `philo_render` trên STUDIO_RENDER, dùng lại snapshot và StudioDemoRender). Render xong thì tải MP4 về và chép caption.

Trạng thái video (Claude tự quyết, builder được đổi tên):

`draft` → `writing_script` → `awaiting_review` → `preparing` (đang có ảnh/giọng) → `ready` (mọi cảnh đủ ảnh và giọng còn mới) → `rendering` → `rendered`.

Lỗi được ghi theo từng job và không xóa dữ liệu đã có. Trạng thái `ready` tính từ dữ liệu, không lưu cứng. Builder chọn cách tính.

## 5. Thiết kế

### 5.1 Pipeline và màn hình

- Thêm `{ id: "philosophy", enabled: true }` vào `PIPELINES` (`videos.ts`) và `CLIENT_PIPELINES` / `PIPELINE_INFO` (`pipeline-picker.tsx`). Builder nên gộp hai danh sách thành một nguồn chung nếu làm được mà không kéo module server sang client (xem bài học Turbopack trong memory).
- `createVideo` không gán cứng `pipeline: "ai_muse"` nữa mà nhận pipeline từ input. Tên tự đặt theo pipeline, ví dụ `video-philo-<n>`. `index` vẫn đếm chung.
- Danh sách video: có badge pipeline và bộ lọc theo pipeline.
- `youtube/videos/[id]`: rẽ nhánh theo `video.pipeline` sang component trang riêng. Mỗi action kiểm tra pipeline của video trước khi chạy, để action của Muse không chạy trên video triết lý và ngược lại.

### 5.2 Dữ liệu (Prisma, migration không phá dữ liệu)

Claude tự quyết hướng đi, builder chọn tên cột:

- **StudioVideo** thêm:
  - `voiceId` (giọng CIT), `voiceSpeed`,
  - `musicAssetId` (nullable),
  - `philoMeta` (Json: title, tiktok).

  Không tạo bảng video riêng: dùng chung để danh sách, khóa video, quyền và snapshot chạy như cũ.
- **StudioScene** dùng lại `position` và `duration`. Các trường mới:
  - `narration` (lời đọc),
  - `imageAssetId`,
  - `motion` (Json gồm `zoom:[from,to]`, `pan`, `tick`, `tail`),
  - `quotes` (Json: các câu trích dẫn trong lời đọc, mỗi câu có `status: "composed" | "attributed_unverified" | "verified"`, `source?`).

  Thêm `audioAssetId`, `audioDurationMs`, `audioCues` (Json `[{start, end, text}]`, tính bằng giây, lấy từ CIT) và `audioTextHash` để biết audio còn khớp với lời đọc và giọng hiện tại hay không.
- Lưu ý: `SceneInputSchema` hiện chỉ cho duration là 5, 10 hoặc 15 (Muse). Pipeline triết lý có schema riêng. Duration của nó lấy từ audio thật.
- **StudioAsset**: `kind` thêm `audio`. Có helper `saveAudioAsset` đặt cạnh `saveImageAsset`, cùng kiểu đoán định dạng theo magic bytes (mp3, wav, m4a/aac). Giới hạn kích thước để builder chọn, gợi ý 20 MB cho nhạc. Ảnh dùng lại `saveImageAsset` với giới hạn 5 MB.
- **StudioVoice** (bảng mới, dùng chung cho mọi người):
  - các trường `id` (voice_id của CIT), `name`, `gender`, `region`, `description`, `isCloned`, `featured`,
  - đồng bộ từ `GET /voices` (job hoặc nút "Đồng bộ giọng" trong cài đặt),
  - lần đầu seed đủ 25 giọng.

  Giọng yêu thích lưu theo từng người (`StudioVoiceFavorite` hoặc một mảng trong cài đặt Studio của người đó, để builder). Mặc định đánh dấu Thiện Minh (tốc độ 1.0) và Mỹ Duyên (tốc độ 0.95).
- **Cài đặt Studio** thêm giọng mặc định và tốc độ mặc định. URL CIT là cấu hình máy, lấy từ biến môi trường `CIT_TTS_URL` (mặc định `http://127.0.0.1:8001`) và không sửa trên web. Lý do: tránh SSRF, giống cách endpoint YouTube đang bị khóa cứng.

### 5.3 Kịch bản và trích dẫn

- Structured output: gửi JSON schema (sinh từ zod 4 bằng `z.toJSONSchema`) qua `response_format: json_schema` cho provider tương thích OpenAI. Nếu provider đang chọn không hỗ trợ (ví dụ DeepSeek chỉ có `json_object`), quay về `json_object` và kiểm tra lại bằng zod. Đây là cách duy nhất được phép, không quay về `extractJson`. Builder kiểm tra khả năng của provider trong `ai-client.ts`.
- Schema của kịch bản (người dùng chốt ngày 2026-11-15):
  - `title`: tối đa khoảng 70 ký tự, là câu hỏi hoặc câu gợi tò mò. Dùng làm tên video và gợi ý tiêu đề khi người dùng tự đăng. Không có trường `hook` riêng: lời đọc của cảnh 1 chính là hook.
  - `scenes[]`, mỗi cảnh có:
    - `name`: tên cảnh,
    - `narration`: 1–3 câu,
    - `visual`: mô tả ảnh. Dùng để người dùng tìm ảnh, sau này làm prompt cho Gemini.
    - `quotes[]`,
    - `motion`: AI chỉ được chọn trong bộ cố định, gồm zoom trong khoảng 1.0–1.15, pan là left/right/up/down/none, tick bật/tắt.

    AI không chọn `tail`. Mặc định 15 khung, người dùng chỉnh tay.
  - `tiktok`: caption chia theo phần.
    - `opening`: một câu.
    - `body[]`: 2–4 đoạn, mỗi đoạn một câu.
    - `takeaway`, `question`.
    - `hashtags[]`: 4–6 tag, không dấu, viết hoa chữ đầu mỗi từ.

    App ghép theo khuôn: `🍵 opening` / các đoạn body / `🌿 takeaway` / `💬 question` / hashtag. Các khối cách nhau bằng một dòng trống. `#TachTraVaChuyenDoi` luôn đứng đầu, do app thêm vào, AI không được bỏ.

    Nếu còn câu trích dẫn chưa `verified`, app chèn dòng "Lời kể là sáng tác…" ngay trên hashtag. Mô tả YouTube dùng chung bản ghép này. Emoji cố định trong lát đầu.

  Giới hạn số cảnh để builder chọn, gợi ý 4–12 cảnh, dựa theo các tập lab.
- Prompt hệ thống yêu cầu đúng giọng kênh. Mẫu lấy từ script.md của các tập 01, 03 và 04 (chép sang, không import). Mọi câu trích dẫn do AI đưa ra đều ở trạng thái `attributed_unverified` hoặc `composed`. AI không được đặt `verified`. Chỉ người dùng đổi sang `verified`, và khi đổi phải điền nguồn.
- Có nút "Tạo lại kịch bản". Nếu đã có ảnh hoặc audio thì hỏi xác nhận trước, vì ảnh sẽ được gắn lại theo vị trí cảnh và audio phải đọc lại.

### 5.4 CIT trong project

- Chép mã nguồn CIT vào `personal-workspace/services/cit-voice/`, giữ nguyên LICENSE và NOTICE, kèm một file ghi repo và commit gốc (6fc8d14). Không chép `.venv/` và `models/`. Thêm cả hai vào `.gitignore`. Model cache để dưới `D:\claude-storage-local\` (biến `HF_HOME` hoặc cấu hình tương đương, để builder).
- Thêm script chạy (PowerShell, giống `tools/graphify.ps1`) và một dòng trong `dev-local.bat`, có cờ tắt `CIT_DISABLED=1` giống `PROMPT_WORKER_DISABLED`. Cách cài (`uv sync`, tải model) ghi vào `docs/local-setup.md`.
- Bản clone trong `youtube-channel/cit-voice-studio/` vẫn để nguyên, không xóa, vì lab còn dùng.
- Web chỉ gọi đúng các endpoint `GET /health`, `GET /voices`, `GET /api/voices/preview`, `POST /api/tts/generate-with-subtitles`. Nghe thử giọng đi qua một route server của app (kiểm phiên đăng nhập), trình duyệt không gọi thẳng CIT.

### 5.5 Job TTS

- Queue mới `STUDIO_TTS`, concurrency 1 (CIT chạy local và tốn GPU/CPU). Thêm vào `job-queue/types.ts` và `TOTAL_STUDIO_GLOBAL_CONCURRENCY`. Builder chọn worker: nhét vào worker đang có hay tách file `app/worker/studio-tts.ts`.
- Payload: `videoId`, `sceneIds` (rỗng nghĩa là đọc mọi cảnh có audio cũ hoặc chưa có audio).
- Với mỗi cảnh:
  1. Gọi `POST /api/tts/generate-with-subtitles` với `{text, voice_id, speed, format:"mp3"}`. Endpoint này đọc từng câu và đo mốc thời gian thật của từng câu, trả về `audio_base64`, `duration_seconds` và `cues` (`web_stream.py:1459` của bản clone). Text trong cue là văn bản gốc, chưa qua từ điển phát âm, đã bỏ thẻ nghỉ và thẻ cảm xúc. Câu dài thì CIT chia nhỏ theo tỉ lệ ký tự bên trong câu đó.
  2. Lưu file thành asset audio.
  3. Lưu `cues` vào `audioCues`. **Kiểm khớp chữ**: ghép text của các cue lại, so với `narration` sau khi bỏ thẻ và chuẩn hóa khoảng trắng. Không khớp thì cảnh đó lỗi `CUES_TEXT_MISMATCH` và không được render. Lấy thời lượng từ `duration_seconds`, rồi kiểm lại bằng cách đọc file (ffprobe hoặc `getAudioDurationInSeconds` của Remotion, để builder).
  4. Ghi `audioTextHash = hash(narration + voiceId + speed)`.
  5. Ghi log từng cảnh và heartbeat như các job khác.
- Lỗi một cảnh không xóa audio của cảnh khác. CIT không chạy thì job báo lỗi `CIT_UNAVAILABLE` kèm hướng dẫn bật dịch vụ.

### 5.6 Composition Remotion và render

- Thêm composition `PhilosophyComposition` cạnh `MuseStitchedComposition` trong `modules/studio/remotion/` và đăng ký trong `Root.tsx`. Đây là bản tổng quát hóa của TachTraTap03 (chép rồi tổng quát hóa, không import lab), chạy hoàn toàn theo props:
  - 1080×1920, 30 fps; FADE 12 khung, LEAD 6 khung.
  - Độ dài mỗi cảnh = `LEAD + ceil(audioSeconds × fps) + tail`. Các cảnh chồng nhau FADE khung.
  - Ảnh có zoom/pan theo `motion`. Phần dưới có gradient tối.
  - Phụ đề hiện theo đúng mốc `start`/`end` của từng cue đã lưu, cộng thêm LEAD của cảnh. Không dùng cách chia theo tỉ lệ ký tự của lab. Câu trích dẫn chỉ được tô vàng khi câu đó có nguyên văn trong text của cue. Không tìm thấy, ví dụ vì đã sửa lời mà không sửa câu trích dẫn, thì trang duyệt báo lỗi `QUOTE_NOT_IN_NARRATION`. Câu trích dẫn màu GOLD `#FFD592`, chữ thường IVORY `#F1E6D2`, cỡ 56, cách đáy 470.
  - Tick lặp ở volume 0.35. Nhạc ở 0.22, fade vào 45 khung, fade ra 90 khung.
  - End card logo tròn.

  Tick và logo là asset cố định của kênh, đặt trong thư mục `public/` của bundle Studio. Builder kiểm tra giấy phép trước khi chép. Nếu chưa rõ giấy phép, lát đầu bỏ tick và dùng end card chỉ có chữ.
- `PRESET_CONFIG` hiện để portrait là 720×1280. Pipeline này cần 1080×1920 (Claude tự quyết theo lab). Builder thêm preset riêng, không đổi preset của Muse.
- **Snapshot**: dùng lại `StudioVideoSnapshot` với `manifest` có thêm `pipeline: "philosophy"`. Mỗi cảnh trong manifest gồm `sceneId`, `position`, `imageAssetId`, `audioAssetId`, `audioDurationMs`, `audioCues`, `durationInFrames`, `narration`, `quotes`, `motion`; manifest kèm `musicAssetId`.
  - Hash tính trên mọi trường ảnh hưởng tới hình và tiếng.
  - Kiểm tra trước khi tạo snapshot: mọi cảnh có ảnh, có audio còn mới (đúng `audioTextHash`), cue khớp chữ, mọi câu trích dẫn có trong cue, và file tồn tại trên đĩa. Các mã lỗi theo kiểu `SnapshotValidationErrorCode`.
  - Manifest không chứa đường dẫn tuyệt đối.
- **Render**: tách `runDemoRenderJob` thành hai nhánh theo `manifest.pipeline`. Nhánh triết lý mở server tạm như `startEphemeralClipServer`, nhưng phục vụ `/assets/<id>` (ảnh, audio, nhạc), chỉ cho các id có trong manifest, có hỗ trợ Range. Nhánh này chọn composition triết lý, còn lại (bundle, heartbeat, hủy, progress, file tạm rồi đổi tên, StudioDemoRender) dùng chung. Job type có thể giữ là `muse_demo_render` hoặc đổi thành tên chung, để builder. Đổi tên thì cần migration cho dữ liệu cũ.
- **Player trên web** dùng cùng composition. Asset lấy qua route của app có kiểm phiên (đã có cho ảnh, cần thêm audio).
- **Kiểm tra đầu ra**: sau khi render, đọc lại MP4 và kiểm tra có video 1080×1920, có audio, và thời lượng lệch không quá 1 khung so với `totalFrames`. Không đạt thì đánh dấu render lỗi.

### 5.7 Caption

Caption và hashtag nằm trong `philoMeta`, sửa được. Trang render có nút chép caption. Không có nút "đăng".

### 5.8 Chốt sau khi reviewer đọc thử (Claude tự quyết)

- **Engine CIT**: lát đầu chỉ dùng VieNeu (model mặc định của bản clone), chạy CPU. Muốn chạy GPU (`--group gpu-app`) thì ghi riêng vào `docs/local-setup.md`, không bắt buộc. Không cài Supertonic hay Kokoro (khác giấy phép). `StudioVoice` thêm cột `engine` (giá trị `vieneu`), và `audioTextHash` tính thêm cả engine. Có vậy, sau này đổi model thì audio cũ tự hết hạn, không bị sai mà không ai biết. "Đủ 25 giọng" nghĩa là mọi giọng `GET /voices` trả về khi VieNeu đang nạp, gồm cả giọng clone nếu có.
- **Ngôn ngữ**: lát đầu chỉ có tiếng Việt. Form chưa có ô chọn ngôn ngữ, cột `language` lưu `vi`. Tiếng Anh để sau, khi chọn engine.
- **Tạo lại kịch bản khi số cảnh thay đổi**: ảnh gắn lại cho cảnh mới theo vị trí. Cảnh thừa bị xóa thì ảnh và audio của cảnh đó cũng bị xóa (file và bản ghi, qua `deleteAssetFileAndRecord`). Hộp xác nhận ghi rõ số ảnh sẽ mất. Khi đọc lại hoặc thay ảnh, asset cũ của cảnh cũng bị xóa ngay, để không tích file mồ côi.

### 5.9 Chốt sau khi reviewer đọc thử (người dùng chốt, 2026-11-15)

- **Trích dẫn chưa kiểm nguồn** (`attributed_unverified`, `composed`) được coi là lời sáng tác:
  - Vẫn tô màu GOLD nhưng không hiện tên tác giả. Chỉ câu `verified` mới hiện tên kèm nguồn.
  - Còn ít nhất một câu chưa `verified` thì caption tự thêm dòng "Lời kể là sáng tác, không phải trích dẫn nguyên văn." Người dùng sửa được câu chữ nhưng không xóa được dòng này khi vẫn còn câu chưa kiểm.
  - Không chặn snapshot hay render. Trang render hiện cảnh báo số câu chưa kiểm.
- **Dán kịch bản viết sẵn** (`sourceKind: "script"`): văn bản đi qua job `philo_script`. Prompt yêu cầu AI chỉ chia thành cảnh và tách câu trích dẫn, giữ nguyên lời người viết. Kết quả được kiểm lại: nối lời đọc của mọi cảnh phải ra đúng văn bản gốc (bỏ qua khác biệt khoảng trắng), sai thì job báo lỗi. Motion và tick do người dùng chỉnh tay. Không viết bộ đọc script.md/storyboard.csv của lab. Phép thử tập 03 ở mục 7 chỉ so bằng mắt.

## 6. Các hướng đã cân nhắc

- **A. Một đường chạy hết trước (người dùng chốt).** Làm đủ bảy bước ở mục 4 với ảnh và nhạc tải lên, rồi mới thêm Gemini, thư viện nhạc và CLI. Có ngay MP4 thật để so với các tập lab.
- B. Làm từng tầng cho thật kỹ (kịch bản → giọng → ảnh AI → render). Lâu thấy kết quả và dễ làm thừa.
- C. Bọc lab hiện tại: web sinh `SCENES` rồi gọi CLI Remotion của lab. Nhanh, nhưng phạm rule "không import chéo lab", và Player không dùng chung code.

## 7. Kiểm tra

- Unit:
  - đặt mốc phụ đề từ cue (cue nào hiện ở khung nào), tìm câu trích dẫn trong cue,
  - schema kịch bản, quy tắc trích dẫn (AI không được đặt `verified`),
  - nhận dạng audio theo magic bytes,
  - công thức độ dài cảnh,
  - hash snapshot,
  - server asset chỉ phục vụ id có trong manifest.
- Integration (cơ sở dữ liệu test):
  - tạo video theo pipeline,
  - action của pipeline này từ chối video của pipeline kia,
  - job TTS với CIT giả (mock HTTP),
  - sửa lời đọc làm audio của cảnh đó hết hạn,
  - CIT giả trả về cue lệch chữ thì cảnh lỗi `CUES_TEXT_MISMATCH`,
  - snapshot không tạo được khi thiếu ảnh hoặc audio,
  - video Muse cũ vẫn qua các test hiện có.
- Thủ công trên Windows, với CIT thật:
  - làm lại tập 03 từ script.md, ảnh và nhạc của lab,
  - render ra MP4 rồi so bằng mắt với bản lab, nghe xem phụ đề có khớp giọng không, và xem nhịp đọc từng câu có khác nhiều so với bản lab đọc liền một mạch không,
  - kiểm tra bằng ffprobe.
- UI theo spec Muse: desktop và mobile, sáng và tối, vi và en.

## 8. Để builder

- Tên cột, tên job type, tên trạng thái, file worker cho TTS.
- Giới hạn kích thước nhạc, số cảnh tối đa.
- Cách tính trạng thái `ready`.
- Thư viện đọc thời lượng audio.
- Bố cục trang chi tiết, trong khuôn của `design-system.md`.
- Cách đồng bộ giọng (job hay chạy ngay trong action).

## 9. Việc sau (không làm trong lần này)

Theo thứ tự người dùng nhắc:
1. Gemini tạo ảnh qua provider custom URL ở `Settings ▸ API keys`, Studio chỉ chọn.
2. Thư viện nhạc.
3. CLI agent.
4. React Flow, ngân sách / model_usage.
