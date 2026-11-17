# Pipeline "Video triết lý" – Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Làm trọn một tập "Tách trà & chuyện đời" trên web. Luồng gồm: ý tưởng (hoặc kịch bản dán sẵn) → AI viết kịch bản có cấu trúc → người dùng duyệt → tải ảnh cho từng cảnh và nhạc cho video → CIT đọc giọng kèm mốc thời gian từng câu → xem trên Player → render MP4 1080×1920 → tải về và chép caption TikTok.

**Architecture:** Thêm pipeline `philosophy` vào Studio sẵn có:
- Dữ liệu: dùng chung `StudioVideo`/`StudioScene`, thêm cột riêng.
- Code nghiệp vụ riêng nằm trong `app/src/modules/studio/philosophy/`.
- Kịch bản chạy trên queue `studio-ai`. Đọc giọng chạy trên queue mới `studio-tts` (worker riêng). Render dùng lại job `muse_demo_render`, rẽ nhánh theo `manifest.pipeline`.
- Composition `PhilosophyComposition` là bản tổng quát hóa từ `TachTraTap03` của lab, chạy hoàn toàn theo props. Player và renderer dùng chung composition này.

**Tech Stack:** Next.js 16, React 19, TypeScript, Prisma 7.10.1, PostgreSQL 17, pg-boss 12.38.2, zod 4.6.7, Remotion 4.0.541, Vitest; CIT VieNeu (Python FastAPI, uv).

**Spec:** `docs/superpowers/specs/2026-11-15-studio-philosophy-pipeline-design.md`. Executor phải đọc spec trước. Plan này trỏ tới mục của spec bằng ký hiệu "§".

## Global Constraints

- Đường dẫn trong plan tính từ `personal-workspace/`. Các lệnh npm/npx chạy trong `app/`, trên Git Bash, trước mỗi lệnh chạy `export PATH="$(cygpath -u "$APPDATA")/nvm/v22.23.4:$PATH"`.
- Khi đang code chỉ chạy test của file vừa sửa (`npx vitest run <path>`) và `npm run typecheck`. `npm run lint`, `npm test` và `npm run build` chỉ chạy ở Task 13.
- Test integration cần `DATABASE_URL_TEST`. Thiếu biến này thì test tự bỏ qua, không bao giờ chạy lên DB dev. Không đọc `.env.*`.
- Migration: `npm run db:migrate -- --name <name>`, chỉ thêm cột hoặc bảng, không xóa. Cấm reset và accept-data-loss.
- **Commit chỉ khi người dùng cho phép.** Chưa có phép thì bỏ qua bước Commit và gom thay đổi lại để báo cáo. Nội dung commit kết thúc bằng `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Cột JSON nullable của Prisma phải truyền `Prisma.DbNull`, không truyền `null`.
- Script/worker ESM có import `@/server/db` thì dòng đầu tiên phải là `import "dotenv/config"`.
- Client Component không được import runtime từ module server (`pg`, `fs`, `node:*`...). Tách các hằng số và type dùng chung ra file thuần.
- Module nghiệp vụ không có `index.ts` gom export. Mỗi file import trực tiếp.
- Không upload, publish, lên lịch hay bình luận YouTube/TikTok. Chỉ có nút "Chép caption" và "Tải MP4".
- Không import code từ `youtube-channel/` (lab). Được chép sang và tổng quát hóa.
- Model, venv, audio và ảnh của CIT không vào git. File nặng nằm dưới `storageRoot()`.
- Hằng số chốt theo spec:
  - Video 1080×1920 @30 fps, `FADE=12`, `LEAD=6`, `DEFAULT_TAIL=15`.
  - Màu GOLD `#FFD592`, IVORY `#F1E6D2`. Phụ đề cỡ 56, cách đáy 470.
  - Tick: volume 0.35, lặp mỗi `FPS` khung. Nhạc: volume 0.22, fade vào 45 khung, fade ra 90 khung.
  - Ảnh tối đa 5 MB, nhạc tối đa 20 MB.
  - Hashtag kênh `#TachTraVaChuyenDoi`.
  - Dòng ghi chú khi còn câu chưa kiểm nguồn: `Lời kể là sáng tác, không phải trích dẫn nguyên văn.`
- UI hỗ trợ vi/en (`app/src/lib/i18n.ts`), sáng/tối, theo `design-system.md`. Kiểm tra bằng Playwright ở desktop và mobile.
- Sau khi sửa code: `powershell -NoProfile -File tools/graphify.ps1 update .` (chạy từ `personal-workspace/`).

## Review Focus

1. **CIT chưa bật mà người dùng bấm "Đọc giọng".** Job báo `CIT_UNAVAILABLE` cùng hướng dẫn bật dịch vụ. Audio cũ của các cảnh khác không bị xóa. Test ở Task 8.
2. **Sửa lời đọc sau khi đã đọc giọng.** Cảnh bị đánh dấu "cần đọc lại", Player hiện cảnh báo, snapshot từ chối với `STALE_AUDIO`. Test ở Task 5 (hash) và Task 10 (snapshot).
3. **File đổi đuôi thành .mp3 nhưng không phải audio, hoặc file quá 20 MB.** Bị từ chối nhờ kiểm magic bytes, không lưu gì. Test ở Task 6.
4. **Tạo lại kịch bản ra ít cảnh hơn.** Ảnh và audio của các cảnh bị bỏ bị xóa cả file lẫn bản ghi, không còn asset mồ côi. Test ở Task 4.
5. **Bấm "Đọc giọng" hai lần, hoặc đọc giọng trong lúc đang render.** Lần thứ hai bị từ chối vì video đã có job `queued`/`running`, giống cách `activeJob` đang kiểm. Test ở Task 8.

---

### Task 1: Đưa CIT vào project

**Files:**
- Create: `services/cit-voice/` (chép từ `../youtube-channel/cit-voice-studio/`, không lấy `.venv/`, `models/`, `.git/` hay dữ liệu lịch sử/audio)
- Create: `services/cit-voice/UPSTREAM.md` (repo `Cuongyd196/cit-voice-studio`, commit `6fc8d14`, ngày chép, liệt kê phần đã bỏ)
- Create: `tools/cit-voice.ps1`
- Modify: `.gitignore` (thêm `services/cit-voice/.venv/`, `services/cit-voice/models/`, và mọi thư mục output hoặc lịch sử của CIT)
- Modify: `dev-local.bat`, `docs/local-setup.md`

**Interfaces:**
- Produces: dịch vụ chạy ở `http://127.0.0.1:8001`. Biến môi trường `CIT_TTS_URL` (mặc định đó) và `CIT_DISABLED=1` để tắt.

- [ ] **Step 1:** Chép mã nguồn, giữ nguyên `LICENSE` và `NOTICE`. Chạy `git status --porcelain services/cit-voice | wc -l` rồi `du -sh services/cit-voice`. Kết quả phải dưới 10 MB, không có file `.safetensors`, `.bin`, `.onnx` hay `.mp3`.
- [ ] **Step 2:** Viết `tools/cit-voice.ps1` với 3 lệnh con:
  - `setup`: `uv sync` trong `services/cit-voice`, đặt `HF_HOME` về `D:\claude-storage-local\cit-voice\hf-cache`,
  - `start`: chạy `uv run vieneu-stream` ở cổng 8001, chỉ bind `127.0.0.1`,
  - `health`: gọi `GET /health`.

  Bản lab đang bind host và port theo cách nào thì đọc trong `apps/web_stream.py` `main()`.
- [ ] **Step 3:** Chạy `powershell -NoProfile -File tools/cit-voice.ps1 setup`, rồi `start` ở background, rồi `health`. Kết quả mong đợi là HTTP 200. Gọi `curl -s http://127.0.0.1:8001/voices`: kết quả là JSON, trong danh sách có `Thiện Minh` và `Mỹ Duyên`.
- [ ] **Step 4:** Trong `dev-local.bat`, thêm khối `if not "%CIT_DISABLED%"=="1"` để chạy CIT (theo mẫu `PROMPT_WORKER_DISABLED`). Trong `docs/local-setup.md`, ghi:
  - các bước setup,
  - venv phải tạo lại khi chuyển thư mục,
  - tùy chọn GPU `--group gpu-app`,
  - `CIT_TTS_URL`, `CIT_DISABLED`.
- [ ] **Step 5: Commit** `feat(cit-voice): vendor CIT Voice Studio as local service`

### Task 2: Dữ liệu cho pipeline triết lý

**Files:**
- Modify: `app/prisma/schema.prisma`
- Create: migration `philosophy_pipeline`

**Interfaces:**
- Produces:
  - `StudioVideo` thêm `voiceId String?`, `voiceSpeed Float?`, `musicAssetId String?`, `philoMeta Json?` (dạng `{ title, tiktok }`, xem Task 3).
  - `StudioScene` thêm `name String?`, `narration String?`, `visual String?`, `imageAssetId String?`, `motion Json?`, `tailFrames Int?`, `quotes Json?`, `audioAssetId String?`, `audioDurationMs Int?`, `audioCues Json?`, `audioTextHash String?`.
  - `model StudioVoice { id String @id; engine String @default("vieneu"); name; gender; region String?; description String?; isCloned Boolean; featured Boolean; syncedAt DateTime }`: bảng dùng chung, không có userId.
  - `model StudioVoicePreference { userId String @id; defaultVoiceId String?; defaultSpeed Float @default(1); favorites Json @default("[]") }`. `favorites` có dạng `[{ voiceId, speed }]`.
  - `StudioAsset.kind` là String, chỉ cần dùng thêm giá trị `"audio"`, không đổi schema.

- [ ] **Step 1:** Sửa schema theo đúng Interfaces trên. Đặt tên cột kiểu `@map("snake_case")` như các cột đang có. Thêm relation `onDelete: Cascade` tới `User` cho `StudioVoicePreference`.
- [ ] **Step 2:** Chạy `npm run db:migrate -- --name philosophy_pipeline` rồi `npm run db:generate`. Mở file SQL vừa tạo: chỉ được có `ALTER TABLE ... ADD COLUMN` và `CREATE TABLE`.
- [ ] **Step 3:** Chạy `npm run typecheck`, không được có lỗi. Chạy `npx vitest run src/modules/studio/videos.integration.test.ts`: phải PASS, vì video Muse cũ vẫn phải chạy.
- [ ] **Step 4: Commit** `feat(studio): schema for philosophy pipeline`

### Task 3: Schema kịch bản, kiểm trích dẫn và ghép caption

**Files:**
- Create: `app/src/modules/studio/philosophy/script-schema.ts`, `app/src/modules/studio/philosophy/caption.ts`
- Test: `app/src/modules/studio/philosophy/script-schema.test.ts`, `app/src/modules/studio/philosophy/caption.test.ts`

Cả hai file là code thuần, không import server, để client import được.

**Interfaces:**
- Produces (`script-schema.ts`):
  - `PAN_VALUES = ["left","right","up","down","none"] as const`
  - `PhiloMotionSchema`: `{ zoom: [number, number] với mỗi số trong khoảng 1.0–1.15, pan: enum PAN_VALUES, tick: boolean }`
  - `AiQuoteSchema`: `{ text: string(min 1), status: enum["composed","attributed_unverified"], source?: string }`. AI không được trả `verified`.
  - `StoredQuoteSchema`: giống trên nhưng `status` gồm thêm `"verified"`. Nếu `verified` thì `source` bắt buộc (dùng `superRefine`).
  - `AiPhiloSceneSchema`: `{ name, narration, visual, quotes: AiQuote[], motion }`
  - `TiktokCaptionSchema`: `{ opening, body: string[2..4], takeaway, question, hashtags: string[4..6] }`. Mỗi hashtag khớp `/^#(?:[A-Z][a-z0-9]*)+$/`.
  - `AiPhiloScriptSchema`: `{ title: string(max 70), scenes: AiPhiloScene[4..12], tiktok }`
  - `type PhiloMeta = { title: string; tiktok: TiktokCaption }`
  - `normalizeForMatch(text: string): string`: bỏ thẻ `[...]`, bỏ **mọi** khoảng trắng.
  - `missingQuotes(narration: string, quotes: {text:string}[]): string[]`: trả về các câu trích dẫn không có nguyên văn trong lời đọc, so bằng `normalizeForMatch`.
- Produces (`caption.ts`):
  - `CHANNEL_HASHTAG = "#TachTraVaChuyenDoi"`
  - `COMPOSED_NOTICE = "Lời kể là sáng tác, không phải trích dẫn nguyên văn."`
  - `buildTiktokCaption(t: TiktokCaption, opts: { hasUnverifiedQuote: boolean }): string`

- [ ] **Step 1: Viết test fail**

  `caption.test.ts`:
  - `buildTiktokCaption` với dữ liệu mẫu trong spec (opening "Không phải mọi sự cô đơn đều đáng sợ.", 3 đoạn body, takeaway, question, 5 hashtag) và `hasUnverifiedQuote: false`. Kết quả phải đúng từng ký tự với chuỗi này:
    ```
    🍵 Không phải mọi sự cô đơn đều đáng sợ.\n\nCó những lúc, ở giữa hàng trăm người, ta vẫn cảm thấy lạc lõng.\n\nNhưng cũng có những buổi chiều, chỉ một mình bên tách trà, lòng lại bình yên đến lạ.\n\nĐôi khi, chúng ta cần một khoảng lặng để lắng nghe chính mình.\n\n🌿 Ở một mình không có nghĩa là bị bỏ lại.\n\n💬 Còn bạn, bạn thích ở một mình hay sợ cảm giác cô đơn?\n\n#TachTraVaChuyenDoi #TrietLyCuocSong #CoDon #SongCham #ChiemNghiem #BaiHocCuocSong
    ```
  - Với `hasUnverifiedQuote: true`: dòng `COMPOSED_NOTICE` nằm ngay trước khối hashtag, cách các khối khác bằng `\n\n`.
  - Nếu AI đã tự đưa `#TachTraVaChuyenDoi` vào hashtags thì tag này chỉ xuất hiện đúng 1 lần, ở đầu.

  `script-schema.test.ts`:
  - Từ chối quote AI có `status: "verified"`.
  - Từ chối zoom 1.2.
  - Từ chối hashtag `#triết_lý`.
  - Từ chối 3 cảnh và 13 cảnh.
  - Từ chối title 71 ký tự.
  - `StoredQuoteSchema` từ chối `verified` không có source.
  - `missingQuotes("Người xưa nói: \"Uống trà là để dừng lại.\"", [{text:"Uống trà là để  dừng lại."}])` → `[]`.
  - `missingQuotes(...)` với câu không có trong lời đọc → trả về câu đó.
- [ ] **Step 2:** `npx vitest run src/modules/studio/philosophy/` → FAIL (chưa có module).
- [ ] **Step 3:** Viết hai file theo Interfaces.
- [ ] **Step 4:** Chạy lại → PASS.
- [ ] **Step 5: Commit** `feat(studio): philosophy script schema and tiktok caption`

### Task 4: Structured output và job `philo_script`

**Files:**
- Modify: `app/src/modules/studio/ai-client.ts` (`chatCompletion`), `app/src/modules/studio/jobs.ts` (`JobType`, `LANE_OF`), `app/src/server/job-queue/types.ts` (`StudioAiJobPayload.task`), `app/worker/studio-ai.ts` (rẽ nhánh xử lý)
- Create: `app/src/modules/studio/philosophy/prompt.ts`, `app/src/modules/studio/philosophy/script-job.ts`
- Test: `app/src/modules/studio/ai-client.test.ts` (thêm case), `app/src/modules/studio/philosophy/script-job.integration.test.ts`

**Interfaces:**
- Consumes: `AiPhiloScriptSchema`, `PhiloMeta` (Task 3); `ScriptJobContext`, `getAiCredentials`, `safelyMarkVideoDraft` (script-job.ts có sẵn); `deleteAssetFileAndRecord` (assets.ts).
- Produces:
  - `chatCompletion(cred, messages, fetchImpl?, options?: { responseFormat?: { name: string; schema: Record<string, unknown> } })`. Khi có `responseFormat`:
    - gửi `response_format: { type: "json_schema", json_schema: { name, schema, strict: true } }`,
    - nếu nhận HTTP 400 thì gửi lại **một lần** với `{ type: "json_object" }`.

    Kiểu trả về giữ nguyên như hiện tại.
  - `JobType` thêm `"philo_script"`, `LANE_OF.philo_script = "ai"`. `StudioAiJobPayload.task` thêm `"philo_generate"`.
  - `buildPhiloScriptMessages(input: { idea: string; sourceKind: "idea" | "script"; targetSeconds: number | null; styleNote?: string }): ChatMessage[]` (trong `prompt.ts`).
  - `runPhiloScriptJob(ctx: ScriptJobContext, fetchImpl?: typeof fetch): Promise<{ sceneCount: number }>`.
  - Mã lỗi mới: `AiError("SCRIPT_TEXT_CHANGED")`.

- [ ] **Step 1: Viết test fail**
  - `ai-client.test.ts`:
    - với `responseFormat`, body gửi đi có `response_format.type === "json_schema"`;
    - fetch giả trả 400 lần đầu → lần hai body có `response_format.type === "json_object"`, và tổng số lần gọi là 2;
    - không có `responseFormat` → body không có `response_format`.
  - `script-job.integration.test.ts`, dùng fetch giả trả JSON hợp lệ theo `AiPhiloScriptSchema`:
    - (a) video có 0 cảnh → sau job có đúng số cảnh của AI, `position` tính từ 0, `narration/visual/motion/quotes` lưu đúng, `tailFrames` null, `video.status === "awaiting_review"`, `philoMeta.title` đúng;
    - (b) **Review Focus 4**: video có 6 cảnh, cảnh 5 và 6 có `imageAssetId` và `audioAssetId` trỏ tới asset có file thật. AI trả 4 cảnh → còn 4 cảnh, cảnh 1–4 giữ `imageAssetId`, mọi `audioAssetId/audioCues/audioTextHash` bị xóa, asset của cảnh 5–6 không còn trong DB lẫn trên đĩa;
    - (c) `sourceKind: "script"`, AI đổi một chữ trong lời → job ném `SCRIPT_TEXT_CHANGED`, cảnh cũ giữ nguyên, video về `draft`;
    - (d) AI trả `verified` lần 1, JSON hợp lệ lần 2 → thành công với `attempts = 2` (lần 2 có gửi kèm lỗi zod cho AI, giống `runScriptJob`).
- [ ] **Step 2:** Chạy hai file test → FAIL.
- [ ] **Step 3:** Sửa `chatCompletion` theo Interfaces. Viết `prompt.ts`:
  - prompt hệ thống ghi giọng kênh, chép 2–3 câu mẫu từ `script.md` của tập 01, 03, 04 trong lab,
  - ghi quy tắc: cảnh 1 là hook, không dùng `verified`, motion lấy trong bộ cố định, caption theo `TiktokCaptionSchema`,
  - với `sourceKind: "script"`, yêu cầu giữ nguyên từng chữ, chỉ chia cảnh.
- [ ] **Step 4:** Viết `runPhiloScriptJob`:
  - Luồng kiểm tra executionToken, hủy, credentials giống `runScriptJob`.
  - Schema gửi đi là `z.toJSONSchema(AiPhiloScriptSchema)`. Parse kết quả bằng `JSON.parse` rồi kiểm bằng zod. Không dùng `extractJson`.
  - Tối đa 2 lần gọi.
  - Kiểm tra script: `normalizeForMatch(scenes.map(s=>s.narration).join(""))` phải bằng `normalizeForMatch(video.idea)`.
  - Ghi dữ liệu trong một transaction dùng `withVideoLock`: cập nhật các cảnh trùng vị trí, tạo cảnh mới, xóa cảnh thừa. File asset bị bỏ được xóa sau khi transaction commit.
  - Trong `worker/studio-ai.ts`, `task === "philo_generate"` → gọi `runPhiloScriptJob`.
- [ ] **Step 5:** Chạy lại → PASS. Chạy `npx vitest run worker/studio-ai.test.ts src/modules/studio/script-job.test.ts` → PASS (Muse không bị ảnh hưởng).
- [ ] **Step 6: Commit** `feat(studio): structured-output philosophy script job`

### Task 5: Chọn pipeline, tạo video, chặn action sai pipeline

**Files:**
- Modify: `app/src/modules/studio/videos.ts` (`PIPELINES`, `CreateVideoInput`, `createVideo`, `listVideos`), `app/src/modules/studio/video-actions.ts`, `app/src/components/studio/pipeline-picker.tsx`, `app/src/components/studio/new-video-form.tsx`, danh sách video trong `app/src/app/(app)/youtube/page.tsx`, `app/src/lib/i18n.ts`
- Create: `app/src/modules/studio/pipelines.ts` (thuần, client dùng được), `app/src/modules/studio/philosophy/audio-hash.ts`
- Test: `app/src/modules/studio/videos.integration.test.ts` (thêm case), `app/src/modules/studio/philosophy/audio-hash.test.ts`

**Interfaces:**
- Produces:
  - `pipelines.ts`: `PIPELINES` (dời sang đây, thêm `{ id: "philosophy", enabled: true }`), `type PipelineId`. `videos.ts` và `pipeline-picker.tsx` đều import từ file này, bỏ `CLIENT_PIPELINES`.
  - `CreateVideoInput` thêm `pipeline: PipelineId`, `voiceId?: string`, `voiceSpeed?: number`. Video `philosophy` có `aspect` cố định `"9:16"`, `language` cố định `"vi"`, tên `video-philo-<index>`.
  - `requirePipeline(video: { pipeline: string }, expected: PipelineId): void`: ném `Error("WRONG_PIPELINE")` khi không khớp. Đặt trong `videos.ts`.
  - `listVideos(userId, opts?: { pipeline?: PipelineId })`.
  - `createVideoAction`: với `philosophy` thì enqueue `type: "philo_script"`, `task: "philo_generate"`.
  - `audio-hash.ts`: `computeAudioTextHash(input: { engine: string; voiceId: string; speed: number; narration: string }): string` (sha256 hex của JSON gồm 4 trường theo thứ tự cố định).

- [ ] **Step 1: Viết test fail**
  - Tạo video `philosophy` → `pipeline === "philosophy"`, `aspect === "9:16"`, tên bắt đầu bằng `video-philo-`, và có job `philo_script`.
  - `listVideos(userId, { pipeline: "philosophy" })` không trả video Muse.
  - Mọi server action của Muse đang nhận `videoId` gọi trên video philosophy → `WRONG_PIPELINE`. Lấy danh sách action bằng `grep -n "videoId" src/modules/studio/*-actions.ts`. Ít nhất có: lưu cảnh, gửi Muse, yêu cầu render demo.
  - `audio-hash.test.ts`: cùng input → cùng hash; đổi `narration`, `speed`, `voiceId` hay `engine` → hash khác. Đây là phần lõi của **Review Focus 2**.
- [ ] **Step 2:** Chạy → FAIL.
- [ ] **Step 3:** Viết code theo Interfaces. Gọi `requirePipeline` đầu mỗi action Muse vừa liệt kê.
- [ ] **Step 4:** UI:
  - picker: thẻ "Video triết lý" với icon `BookOpen` của lucide;
  - form: nếu pipeline là philosophy thì ẩn nhân vật, bối cảnh, tài khoản Muse, tỉ lệ khung và ngôn ngữ, đồng thời hiện ô chọn giọng. Ô giọng tạm là text ẩn, dùng `defaultVoiceId`; Task 7 mới thay bằng ô chọn thật;
  - danh sách: badge pipeline và bộ lọc dùng query `?pipeline=`.
- [ ] **Step 5:** Chạy test → PASS. Chạy `npm run typecheck`.
- [ ] **Step 6: Commit** `feat(studio): philosophy pipeline selection and guards`

### Task 6: Asset audio, nhạc, ảnh cảnh và Range cho route asset

**Files:**
- Modify: `app/src/modules/studio/assets.ts`, `app/src/app/api/studio/assets/[id]/route.ts`
- Create: `app/src/modules/studio/philosophy/media-actions.ts`
- Test: `app/src/modules/studio/assets.test.ts` (thêm case), `app/src/modules/studio/philosophy/media-actions.integration.test.ts`, `app/src/app/api/studio/assets/[id]/route.test.ts`

**Interfaces:**
- Consumes: `sniffImage`, `saveImageAsset`, `deleteAssetFileAndRecord`, `parseRange`, `withVideoLock`, `requirePipeline`.
- Produces:
  - `AUDIO_MAX_BYTES = 20 * 1024 * 1024`
  - `sniffAudio(buf: Buffer): "audio/mpeg" | "audio/wav" | "audio/mp4" | null`. Nhận diện: mp3 bằng `ID3` hoặc frame sync `0xFFE`; wav bằng `RIFF....WAVE`; m4a bằng `ftyp` ở byte 4.
  - `saveAudioAsset(userId: string, buf: Buffer): Promise<{ id: string; mime: string }>`. Lưu `kind: "audio"`.
  - Server actions trong `media-actions.ts`:
    - `uploadSceneImageAction(videoId, sceneId, formData)`, `uploadMusicAction(videoId, formData)`, `removeMusicAction(videoId)`. Thay ảnh hoặc nhạc thì xóa asset cũ.
    - `updatePhiloSceneAction(videoId, sceneId, patch: { name?; narration?; visual?; motion?; tailFrames?; quotes? })`. `quotes` kiểm bằng `StoredQuoteSchema`.
    - `reorderPhiloScenesAction(videoId, sceneIds: string[])`, `addPhiloSceneAction(videoId, afterPosition)`, `deletePhiloSceneAction(videoId, sceneId)`. Xóa cảnh thì xóa luôn asset của cảnh đó.
    - `updatePhiloMetaAction(videoId, meta: PhiloMeta)`.

    Mọi action gọi `requirePipeline(video, "philosophy")` và kiểm quyền sở hữu.
  - Route `GET /api/studio/assets/[id]` hỗ trợ header `Range` (206/416) bằng `parseRange`. Hành vi không có Range giữ nguyên.

- [ ] **Step 1: Viết test fail**
  - `sniffAudio`:
    - header ID3 → `audio/mpeg`;
    - RIFF/WAVE → `audio/wav`;
    - **Review Focus 3**: file PNG đổi tên `.mp3` → `null`.
  - `uploadMusicAction`:
    - **Review Focus 3**: file 20 MB + 1 byte → lỗi `FILE_TOO_LARGE`, không tạo asset;
    - thay nhạc thì asset cũ bị xóa.
  - `uploadSceneImageAction` trên video Muse → `WRONG_PIPELINE`.
  - `deletePhiloSceneAction` → asset ảnh và audio của cảnh đó bị xóa, các cảnh còn lại đánh lại `position` liền nhau.
  - Route: `Range: bytes=0-9` → 206, `Content-Length: 10`. Range vượt kích thước → 416. Asset của người khác → 404.
- [ ] **Step 2:** Chạy → FAIL. **Step 3:** Viết code. **Step 4:** Chạy → PASS.
- [ ] **Step 5: Commit** `feat(studio): audio assets and philosophy media actions`

### Task 7: CIT client, kho giọng và nghe thử

**Files:**
- Create: `app/src/modules/studio/philosophy/cit-client.ts`, `app/src/modules/studio/philosophy/voices.ts`, `app/src/app/api/studio/voices/[id]/preview/route.ts`
- Modify: `app/src/app/(app)/youtube/settings/page.tsx` (thêm phần "Giọng đọc"), `new-video-form.tsx` (ô chọn giọng thật)
- Test: `app/src/modules/studio/philosophy/cit-client.test.ts`, `app/src/modules/studio/philosophy/voices.integration.test.ts`

**Interfaces:**
- Produces:
  - `citBaseUrl(): string`: lấy `process.env.CIT_TTS_URL`, mặc định `"http://127.0.0.1:8001"`. Không nhận URL từ người dùng.
  - `class CitError extends Error { code: "CIT_UNAVAILABLE" | "CIT_BAD_RESPONSE" | \`CIT_HTTP_${number}\` }`
  - `type CitCue = { start: number; end: number; text: string }`
  - `fetchCitVoices(fetchImpl?): Promise<CitVoice[]>`. Kiểm bằng zod theo đúng dạng mà route `@app.get("/voices")` trong `services/cit-voice/apps/web_stream.py` trả về (đọc code trước khi viết schema).
  - `generateWithSubtitles(input: { text: string; voiceId: string; speed: number }, fetchImpl?): Promise<{ audio: Buffer; format: "mp3" | "wav"; durationSeconds: number; cues: CitCue[] }>`. Gọi `POST /api/tts/generate-with-subtitles` với body `{ text, voice_id, speed, format: "mp3" }`, decode `audio_base64`, timeout 300 s.
  - `fetchCitPreview(voiceId, fetchImpl?): Promise<Response>`
  - `syncVoices(db, fetchImpl?): Promise<{ count: number }>`: upsert vào `StudioVoice` với `engine: "vieneu"`. Voice không còn trên CIT thì giữ lại, không xóa.
  - `getVoicePreference(db, userId)`: chưa có bản ghi thì trả mặc định `{ defaultVoiceId: <id của Thiện Minh>, defaultSpeed: 1, favorites: [{ voiceId: <Thiện Minh>, speed: 1 }, { voiceId: <Mỹ Duyên>, speed: 0.95 }] }`. Tìm id theo `name` trong `StudioVoice`.
  - `saveVoicePreferenceAction(...)`, `syncVoicesAction()` (chỉ admin).

- [ ] **Step 1: Viết test fail**
  - fetch giả ném `ECONNREFUSED` → `CitError("CIT_UNAVAILABLE")`.
  - 500 → `CIT_HTTP_500`.
  - JSON thiếu `cues` → `CIT_BAD_RESPONSE`.
  - Body gửi đi có đúng `voice_id`, `speed`, `format: "mp3"`.
  - `syncVoices` với 25 giọng giả → `StudioVoice` có 25 dòng. Chạy lần hai với 24 giọng → vẫn 25 dòng.
  - `getVoicePreference` cho người dùng mới → favorites có Mỹ Duyên với speed `0.95`.
- [ ] **Step 2:** Chạy → FAIL. **Step 3:** Viết code. Route nghe thử phải kiểm phiên bằng `getStudioUser`, rồi stream response từ CIT về trình duyệt. Trình duyệt không bao giờ gọi thẳng cổng 8001. **Step 4:** Chạy → PASS.
- [ ] **Step 5:** UI cài đặt:
  - danh sách 25 giọng chia nhóm Nam/Nữ, mỗi giọng có nút ▶ nghe thử và ★ yêu thích (kèm ô tốc độ), giọng yêu thích ở trên cùng;
  - chọn giọng mặc định;
  - nút "Đồng bộ giọng".

  Form tạo video dùng ô chọn giọng, giọng yêu thích ở đầu.
- [ ] **Step 6: Commit** `feat(studio): CIT client, voice catalog and preview`

### Task 8: Queue `studio-tts` và job đọc giọng

**Files:**
- Modify: `app/src/server/job-queue/types.ts`, `app/src/server/job-queue/registry.ts`, `app/src/modules/studio/jobs.ts`, `app/package.json` (script `worker:tts`), `dev-local.bat`
- Create: `app/src/modules/studio/philosophy/tts-job.ts`, `app/src/modules/studio/philosophy/tts-actions.ts`, `app/worker/studio-tts.ts`
- Test: `app/src/modules/studio/philosophy/tts-job.integration.test.ts`, `app/src/modules/studio/philosophy/cues.test.ts`, `app/src/server/job-queue/registry.test.ts` (thêm case)

**Interfaces:**
- Consumes: `generateWithSubtitles`, `CitError` (Task 7); `saveAudioAsset`, `deleteAssetFileAndRecord` (Task 6); `computeAudioTextHash` (Task 5); `normalizeForMatch` (Task 3).
- Produces:
  - `STUDIO_TTS_QUEUE = "studio-tts"`. Concurrency 1, `retryLimit: 1`, `expireInSeconds: 1800`.
  - `StudioTtsJobPayload extends BaseJobPayload { payloadVersion: 1; videoId: string; sceneIds: string[]; generationToken: string }`
  - `JobType` thêm `"philo_tts"`. `JobLane` thêm `"tts"`. `LANE_OF.philo_tts = "tts"`.
  - `cuesMatchNarration(cues: CitCue[], narration: string): boolean` (trong `philosophy/cues.ts`, code thuần): so `normalizeForMatch` của chữ trong các cue ghép lại với `normalizeForMatch(narration)`.
  - `isSceneAudioFresh(scene, video, engine = "vieneu"): boolean` (trong `cues.ts`).
  - `runPhiloTtsJob(ctx: { db; job; log; cancelled; heartbeat }, fetchImpl?): Promise<{ done: number; failed: number }>`
  - `requestTtsAction(videoId: string, sceneIds?: string[])`: nếu không truyền `sceneIds` thì lấy các cảnh chưa có audio hoặc audio đã cũ. Từ chối khi video đang có job `queued`/`running`.
  - Script `npm run worker:tts` → `tsx worker/studio-tts.ts`, viết theo khuôn `worker/studio-ai.ts`.

- [ ] **Step 1: Viết test fail**
  - `cues.test.ts`:
    - chữ trong cue có xuống dòng và đã bỏ thẻ `[nghỉ 1s]`, vẫn khớp lời đọc → `true`;
    - lệch 1 chữ → `false`.
  - `tts-job.integration.test.ts`, dùng fetch giả:
    - 3 cảnh → mỗi cảnh có `audioAssetId`, `audioDurationMs = round(duration_seconds*1000)`, `audioCues`, và `audioTextHash` đúng bằng `computeAudioTextHash`;
    - đọc lại một cảnh → asset audio cũ bị xóa;
    - cue trả về lệch chữ ở cảnh 2 → cảnh 2 không lưu audio, log ghi `CUES_TEXT_MISMATCH`, cảnh 1 và 3 vẫn có audio, kết quả `{ done: 2, failed: 1 }`;
    - **Review Focus 1**: CIT trả `ECONNREFUSED` → job lỗi `CIT_UNAVAILABLE`, audio có sẵn của các cảnh không bị đổi;
    - **Review Focus 5**: gọi `requestTtsAction` hai lần liên tiếp → lần hai bị từ chối `JOB_ALREADY_ACTIVE` (hoặc mã mà `activeJob` hiện dùng);
    - đặt `cancelRequested` giữa chừng → dừng trước cảnh kế tiếp.
  - `registry.test.ts`: `getQueueDefinition("studio-tts").globalConcurrency === 1`.
- [ ] **Step 2:** Chạy → FAIL. **Step 3:** Viết code. **Step 4:** Chạy → PASS.
- [ ] **Step 5:** Trong `dev-local.bat`, thêm việc chạy `npm run worker:tts`, bỏ qua khi `CIT_DISABLED=1`.
  - Lưu ý khi làm: hiện `dev-local.bat` chỉ chạy `npm run worker` (`worker/main.ts`). Chưa thấy chỗ nào chạy worker pg-boss `worker/studio-ai.ts`.
  - Kiểm lại xem script kịch bản (Task 4) có job nào nhận không. Nếu chưa thì thêm script `worker:ai` và chạy nó trong `dev-local.bat`.
  - Báo cho người dùng biết đây là lỗ hổng có sẵn, không phải do plan này gây ra.
- [ ] **Step 6: Commit** `feat(studio): studio-tts queue and CIT narration job`

### Task 9: Composition `PhilosophyComposition`

**Files:**
- Create: `app/src/modules/studio/remotion/philosophy-timing.ts` (thuần), `app/src/modules/studio/remotion/PhilosophyComposition.tsx`
- Modify: `app/src/modules/studio/remotion/Root.tsx`, `app/src/modules/studio/remotion/types.ts`
- Copy (nếu giấy phép cho phép): tick và logo vào thư mục `public/` mà bundle Studio đang dùng
- Test: `app/src/modules/studio/remotion/philosophy-timing.test.ts`

**Interfaces:**
- Produces:
  - `philosophy-timing.ts`:
    - các hằng `PHILO_FPS = 30`, `FADE = 12`, `LEAD = 6`, `DEFAULT_TAIL = 15`, `PHILO_WIDTH = 1080`, `PHILO_HEIGHT = 1920`, `PAN_PX = 60`. Lấy giá trị pan điển hình từ mảng `SCENES` của lab rồi điều chỉnh;
    - `sceneFrames(audioMs: number, tail: number): number` = `LEAD + ceil(audioMs/1000*30) + tail`;
    - `sceneStarts(frames: number[]): number[]`: `start[0]=0`, `start[i]=start[i-1]+frames[i-1]-FADE`;
    - `totalFrames(frames: number[]): number`;
    - `activeCueIndex(cues: CitCue[], frameInScene: number): number | null`, dùng `t = (frameInScene - LEAD) / 30`;
    - `highlightRanges(text: string, quotes: string[]): Array<{ text: string; gold: boolean }>`;
    - `panOffset(pan, progress): { x: number; y: number }`.
  - `types.ts`:
    - `PhiloCompositionScene = { imageUrl: string; audioUrl: string; durationInFrames: number; cues: CitCue[]; quotes: string[]; motion: PhiloMotion }`;
    - `PhilosophyCompositionProps = { scenes: PhiloCompositionScene[]; musicUrl: string | null; tickUrl: string | null; logoUrl: string | null }`.
  - `Root.tsx` đăng ký `PHILO_COMPOSITION_ID = "PhilosophyVertical"`. `calculateMetadata` lấy `durationInFrames` từ tổng `scenes`.

- [ ] **Step 1: Viết test fail**
  - `sceneFrames(4000, 15) === 6 + 120 + 15`.
  - `sceneStarts([100, 80, 90])` → `[0, 88, 156]`.
  - `totalFrames([100, 80, 90]) === 246`.
  - `activeCueIndex([{start:0,end:1.5},{start:1.6,end:3}], 6 + 50)` → `1`.
  - Frame trong khoảng `LEAD` → `null`.
  - `highlightRanges("Người xưa nói: Uống trà là để dừng lại.", ["Uống trà là để dừng lại."])` → hai đoạn, đoạn thứ hai `gold: true`.
- [ ] **Step 2:** Chạy → FAIL. **Step 3:** Viết `philosophy-timing.ts` → PASS.
- [ ] **Step 4:** Viết `PhilosophyComposition.tsx`:
  - chép cấu trúc `Scene`, `EndCard` và nhạc từ `youtube-channel/remotion/src/videos/story/tach-tra-tap-03/Composition.tsx`;
  - thay `staticFile`/`SCENES`/`durations.json` bằng props;
  - thay `Subtitle` bằng `activeCueIndex` cộng `highlightRanges`, dùng màu, cỡ chữ và vị trí đáy trong Global Constraints;
  - bỏ hiệu ứng riêng `i === 6` của tập 03;
  - `tickUrl`/`logoUrl` null thì bỏ tick, end card chỉ hiện chữ tên kênh.
- [ ] **Step 5:** Giấy phép tick và logo: logo là của kênh, chép được. Với `tick.wav`, tìm nguồn trong `youtube-channel/memory.md` hoặc `context.md`. Không rõ nguồn thì không chép, `tickUrl = null`, và ghi lại trong báo cáo.
- [ ] **Step 6:** Chạy `npm run typecheck`. Thêm một fixture props có 2 cảnh rồi xem nhanh bằng `npx remotion studio src/modules/studio/remotion/index.ts`, hoặc render 1 still bằng `npx remotion still ... PhilosophyVertical --frame=60`. Ảnh phải có phụ đề, gradient và kích thước 1080×1920.
- [ ] **Step 7: Commit** `feat(studio): data-driven philosophy composition`

### Task 10: Snapshot cho pipeline triết lý

**Files:**
- Create: `app/src/modules/studio/philosophy/snapshot.ts`
- Modify: `app/src/modules/studio/snapshot.ts` (chỉ thêm `pipeline?: "ai_muse"` vào `SnapshotManifest`, mặc định coi là Muse)
- Test: `app/src/modules/studio/philosophy/snapshot.integration.test.ts`

**Interfaces:**
- Consumes: `isSceneAudioFresh`, `cuesMatchNarration` (Task 8); `missingQuotes` (Task 3); `sceneFrames`, `sceneStarts`, `totalFrames` (Task 9); `assetPath`.
- Produces:
  - `PhiloSnapshotManifest = { version; pipeline: "philosophy"; videoId; width: 1080; height: 1920; fps: 30; totalFrames; totalDurationMs; musicAssetId: string | null; scenes: Array<{ sceneId; position; imageAssetId; audioAssetId; audioDurationMs; audioCues; durationInFrames; narration; quotes: StoredQuote[]; motion; tailFrames }> }`
  - `PhiloSnapshotErrorCode = "NO_SCENES" | "SCENE_MISSING_IMAGE" | "SCENE_MISSING_AUDIO" | "STALE_AUDIO" | "CUES_TEXT_MISMATCH" | "QUOTE_NOT_IN_NARRATION" | "ASSET_FILE_NOT_FOUND"`
  - `validatePhiloSnapshot(db, userId, videoId): Promise<{ ok: true; manifestData; snapshotHash } | { ok: false; error: { code; sceneId?; position? } }>`
  - `getOrCreatePhiloSnapshot(db, userId, videoId)`. Ghi vào `StudioVideoSnapshot` theo cách `getOrCreateSnapshot` đang làm, dùng lại snapshot cũ khi hash trùng. Hash là sha256 của manifest, bỏ `version`.

- [ ] **Step 1: Viết test fail.** Viết một test cho mỗi mã lỗi.
  - **Review Focus 2**: sửa `narration` sau khi đã có audio → `STALE_AUDIO`.
  - Câu trích dẫn không có trong lời đọc → `QUOTE_NOT_IN_NARRATION`.
  - Xóa file ảnh trên đĩa → `ASSET_FILE_NOT_FOUND`.
  - Trường hợp hợp lệ:
    - `totalFrames` bằng `totalFrames(sceneFrames...)`;
    - gọi hai lần trả cùng snapshot;
    - đổi motion thì ra snapshot mới với `version + 1`;
    - manifest không chứa chuỗi `D:\` hay `/`, tức không có đường dẫn tuyệt đối.
- [ ] **Step 2:** Chạy → FAIL. **Step 3:** Viết code. **Step 4:** Chạy → PASS, đồng thời `npx vitest run src/modules/studio/snapshot.test.ts` cũng PASS.
- [ ] **Step 5: Commit** `feat(studio): philosophy render snapshot`

### Task 11: Render và kiểm tra MP4

**Files:**
- Create: `app/src/modules/studio/philosophy/render.ts`
- Modify: `app/src/modules/studio/render-job.ts` (rẽ nhánh), `app/src/modules/studio/demo-actions.ts` (yêu cầu render theo pipeline)
- Test: `app/src/modules/studio/philosophy/render.test.ts`, `app/src/modules/studio/demo-render.integration.test.ts` (thêm case)

**Interfaces:**
- Consumes: `PhiloSnapshotManifest`, `getOrCreatePhiloSnapshot` (Task 10); `PHILO_COMPOSITION_ID`, `PhilosophyCompositionProps` (Task 9); `parseRange`, `assetPath`.
- Produces:
  - `startEphemeralAssetServer(userId: string, assets: Map<string, string /* mime */>): Promise<{ baseUrl: string; close(): Promise<void> }>`. Chỉ phục vụ `/assets/<id>` khi id có trong map, hỗ trợ Range, bind `127.0.0.1:0`.
  - `buildPhiloInputProps(manifest, baseUrl, staticUrls: { tick: string | null; logo: string | null }): PhilosophyCompositionProps`
  - `verifyRenderedMp4(filePath, expected: { width: 1080; height: 1920; fps: 30; totalFrames: number }): Promise<void>`. Dùng `getVideoMetadata` của `@remotion/renderer`. Ném `RENDER_OUTPUT_INVALID` khi:
    - kích thước sai,
    - không có audio (`audioCodec` null),
    - hoặc `|durationInSeconds*30 - totalFrames| > 1`.
  - Trong `runDemoRenderJob`: `manifest.pipeline === "philosophy"` → dùng asset server, props và composition triết lý, sau render gọi `verifyRenderedMp4`. Phần chung (bundle, heartbeat, hủy, progress, file tạm rồi đổi tên, `StudioDemoRender`) giữ nguyên. Job type vẫn là `muse_demo_render`, không cần migration.
  - `requestDemoRenderAction` rẽ nhánh theo `video.pipeline`: philosophy thì gọi `getOrCreatePhiloSnapshot`.

- [ ] **Step 1: Viết test fail**
  - Asset server:
    - id không có trong map → 404;
    - `Range: bytes=0-3` → 206;
    - đường dẫn `/assets/../x` → 404.
  - `buildPhiloInputProps`: URL có dạng `${baseUrl}/assets/<id>`, `musicUrl` null khi không có nhạc.
  - `verifyRenderedMp4` với `getVideoMetadata` giả: 720×1280 → lỗi; không có audio → lỗi; lệch 2 khung → lỗi; lệch 1 khung → OK.
  - Integration: snapshot philosophy hợp lệ → enqueue render thành công, payload trỏ đúng snapshot. Video Muse vẫn đi đường cũ (chạy lại các test có sẵn).
- [ ] **Step 2:** Chạy → FAIL. **Step 3:** Viết code. **Step 4:** Chạy → PASS.
- [ ] **Step 5:** Render thật với dữ liệu nhỏ: 2 cảnh, ảnh và audio tự tạo bằng CIT. Kiểm bằng `ffprobe -v error -show_entries stream=codec_type,width,height -of compact <file.mp4>`: kết quả có `video|width=1080|height=1920` và một dòng `audio`.
- [ ] **Step 6: Commit** `feat(studio): render philosophy videos with output check`

### Task 12: Trang chi tiết video triết lý

**Files:**
- Modify: `app/src/app/(app)/youtube/videos/[id]/page.tsx` (rẽ nhánh theo `video.pipeline`), `app/src/lib/i18n.ts`
- Create: `app/src/components/studio/philosophy/philo-video-detail.tsx` và các component con cần dùng (thẻ cảnh, panel caption, Player, thanh trạng thái), `app/src/modules/studio/philosophy/player-data.ts`
- Test: `app/src/components/studio/philosophy/philo-video-detail.test.tsx`, `app/src/modules/studio/philosophy/player-data.test.ts`

**Interfaces:**
- Consumes: toàn bộ action của Task 5–8 và 11; `buildTiktokCaption`; `isSceneAudioFresh`; `missingQuotes`; `PhilosophyComposition` (Task 9).
- Produces:
  - `getPhiloPlayerData(db, userId, videoId): Promise<PhilosophyCompositionProps | null>`. URL dạng `/api/studio/assets/<id>`. Trả `null` khi có cảnh thiếu ảnh hoặc audio.
  - `philoStage(video, scenes): "writing" | "review" | "preparing" | "ready" | "rendering" | "rendered"`: tính từ dữ liệu, không lưu.

- [ ] **Step 1: Viết test fail**
  - `philoStage`:
    - mọi cảnh có ảnh và audio còn mới → `"ready"`;
    - một cảnh có audio cũ → `"preparing"`.
  - Component (Testing Library):
    - cảnh có audio cũ hiện nhãn "Cần đọc lại";
    - câu trích dẫn không có trong lời đọc hiện lỗi;
    - nút "Render" bị disable khi chưa ở `ready`;
    - panel caption hiện đúng chuỗi `buildTiktokCaption` và có nút "Chép caption";
    - không có nút nào chứa chữ "Đăng", "Upload" hay "Publish".
- [ ] **Step 2:** Chạy → FAIL. **Step 3:** Viết code.
  - Bố cục theo `design-system.md`, có ba vùng: danh sách cảnh có kéo thả sắp xếp (dùng lại cách trang Muse đang sắp cảnh), panel caption và tiêu đề, Player cùng nút render và tải.
  - Mỗi cảnh có:
    - lời đọc, mô tả ảnh, các câu trích dẫn với trạng thái và nguồn,
    - motion (zoom từ/đến, pan, tick), tail,
    - tải ảnh lên, trạng thái audio, nút "Đọc cảnh này".
  - Nút "Đọc giọng các cảnh còn thiếu", "Tạo lại kịch bản" (có hộp xác nhận ghi số ảnh sẽ mất, xem Review Focus 4), và dòng nhắc giấy phép nhạc.
  - Tiến độ job dùng SSE sẵn có (`modules/realtime/`).
- [ ] **Step 4:** Chạy → PASS. Chạy `npm run typecheck`.
- [ ] **Step 5:** Chạy dev server (`npx next dev -p 3010`). Dùng Playwright chụp trang chi tiết ở desktop 1440 và mobile 375, mỗi kích thước chụp sáng và tối. Kiểm: không có thanh cuộn ngang, select ở chế độ tối không bị popup trắng (bài học 2026-11-13), tiêu đề cảnh dài không làm vỡ layout.
- [ ] **Step 6: Commit** `feat(studio): philosophy video detail page`

### Task 13: Chạy thử tập 03, kiểm toàn bộ, cập nhật tài liệu

**Files:**
- Modify: `design-architecture.md` (pipeline, queue `studio-tts`, CIT), `context.md` (thư mục `services/cit-voice/`, `modules/studio/philosophy/`), `docs/local-setup.md`, `build-roadmap.md` (chỉ tick những gì đã chạy thật)

- [ ] **Step 1:** Chạy `npm run lint`, `npm test` (có `DATABASE_URL_TEST`), `npm run build`. Cả ba phải không có lỗi.
- [ ] **Step 2:** Chạy thử từ đầu tới cuối trên Windows với CIT thật:
  - tạo video triết lý, chọn "kịch bản dán sẵn", dán lời đọc của tập 03 (cột "Lời đọc" trong `youtube-channel/remotion/pipeline/storybook/tach-tra-tap-03/script.md`);
  - kiểm tra AI chia cảnh mà không đổi lời;
  - tải ảnh `s1..sN` và nhạc của lab lên;
  - chỉnh motion gần giống tập 03, chọn giọng giống lab, đọc giọng, render, tải MP4.
- [ ] **Step 3:** Chạy ffprobe như Task 11 Step 5. Mở MP4 và bản render của lab cạnh nhau, ghi vào báo cáo:
  - phụ đề có khớp giọng không,
  - nhịp đọc từng câu so với bản lab đọc liền một mạch,
  - câu trích dẫn có tô vàng không,
  - caption có dòng "Lời kể là sáng tác…" khi còn câu chưa kiểm.

  Khác biệt nào thì ghi lại, không tự sửa spec.
- [ ] **Step 4:** Cập nhật các tài liệu trong Files. Chạy `powershell -NoProfile -File tools/graphify.ps1 update .`.
- [ ] **Step 5:** Báo cáo cho người dùng gồm: kết quả test và build, kết quả phép thử tập 03, tình trạng giấy phép tick, và lỗ hổng worker `studio-ai` nếu có (Task 8 Step 5). **Commit** chỉ khi người dùng cho phép.
