# Chuyển cảnh Philosophy Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cho người dùng chọn kiểu chuyển cảnh (20 kiểu của `@remotion/transitions`) cho cả video Philosophy và cho từng cảnh, bằng hộp chọn có clip xem trước giống nút "Bố cục".

**Architecture:** Thay các `Sequence` chồng nhau và fade `opacity` thủ công trong `PhilosophyComposition` bằng `TransitionSeries` với độ dài cố định `FADE` (12 khung hình), nên `sceneStarts`/`totalFrames` không đổi. Kiểu chuyển lưu ở `StudioVideo.transition` (mặc định `fade`) và `StudioScene.transition` (null = theo video), đi qua snapshot chỉ khi khác mặc định để hash cũ không đổi. Clip xem trước render bằng script từ 4 cảnh đầu của một video thật, lưu ở `<storageRoot>/previews/transitions/`, phục vụ qua route cần đăng nhập.

**Tech Stack:** Next.js 16, React 19, Prisma 7.10.1, Remotion 4.0.541 (+ `@remotion/transitions`, `@remotion/shapes`, `@remotion/paths` cùng phiên bản), Vitest.

**Spec:** `docs/superpowers/specs/2026-12-02-philosophy-scene-transitions-design.md`

Mọi đường dẫn dưới đây tính từ `personal-workspace/app/` trừ khi ghi khác. Lệnh chạy trong `app/`, Node 22 (xem `AGENTS.md`).

## Global Constraints

- Ghim đúng `4.0.541` cho `@remotion/transitions`, `@remotion/shapes`, `@remotion/paths` (khớp `remotion`, `@remotion/player`, `@remotion/renderer`, `@remotion/bundler`); không dùng `^`.
- Độ dài chuyển cảnh cố định `FADE = 12` khung hình cho mọi kiểu; không đổi công thức trong `philosophy-timing.ts`.
- 20 id hợp lệ: `fade`, `dissolve`, `slide`, `wipe`, `flip`, `clock-wipe`, `iris`, `cube`, `book-flip`, `swap`, `push-cut`, `blur-slide`, `linear-blur`, `zoom-blur`, `zoom-in-out`, `cross-zoom`, `dreamy-zoom`, `crosswarp`, `ripple`, `film-burn`. 12 kiểu cần HTML-in-canvas: `book-flip`, `cross-zoom`, `crosswarp`, `dissolve`, `dreamy-zoom`, `swap`, `ripple`, `film-burn`, `blur-slide`, `zoom-blur`, `linear-blur`, `zoom-in-out`.
- Không dùng lại cột `StudioScene.transitionMode` (của Muse).
- Snapshot cũ không đổi hash: chỉ ghi `transition` vào manifest khi khác `fade` (video) hoặc khác `null` (cảnh).
- Clip xem trước nằm ngoài git (`<storageRoot>/previews/transitions/`), không thêm mp4 vào `public/`; không đụng `public/layout-previews/`.
- Import trực tiếp từng file, không `index.ts` barrel; Client Component không import module chạm `node:*`/`pg`.
- Giao diện tiếng Việt theo cách `LayoutPicker` đang làm (chuỗi viết thẳng trong component).
- Trước khi gọi xong: `npm run typecheck`; lint, `npm test` đầy đủ và `npm run build` chạy một lần ở Task 9; sau khi sửa code chạy `./tools/graphify.ps1 update .` hoặc `powershell -NoProfile -File tools/graphify.ps1 update .` ở `personal-workspace/` (xem `AGENTS.md`).
- Memory và docs chỉ do orchestrator cập nhật sau review; task không tự sửa `memory.md`/`context.md`.

## Review Focus

1. Video chỉ có 1 cảnh (không có chỗ nối nào) và video có outro: không được lỗi, outro dùng kiểu của cảnh cuối nội dung. → Task 2 (`resolveSceneTransitions`) và Task 4.
2. Giá trị lạ trong DB (`"bogus"`, chuỗi rỗng, `null`) phải rơi về `fade`/theo video, không làm sập Player hay render. → Task 2.
3. Client gửi id giả hoặc cảnh của video khác vào action. → Task 6.
4. Snapshot/manifest cũ không có trường `transition` vẫn dựng props đúng và hash snapshot hiện tại không đổi. → Task 5.
5. Route clip xem trước: id ngoài danh sách (cả `../x`), file chưa có, chưa đăng nhập, request Range. → Task 8.

---

## Task 1: Cổng kiểm tra HTML-in-canvas và cài gói

Cổng quyết định phạm vi: 12 kiểu HTML-in-canvas có chạy trong worker render và trong Player không. Kết quả là hằng số dùng ở Task 2 và 7.

**Files:**
- Modify: `package.json`, `package-lock.json` (thêm 3 gói, ghim `4.0.541`)
- Create (tạm, xóa cuối task): `scripts/spike-transition.ts`
- Modify: `../../docs/superpowers/specs/2026-12-02-philosophy-scene-transitions-design.md` (mục 8: ghi kết quả cổng)

**Interfaces:**
- Produces: kết luận `HTML_IN_CANVAS: "both" | "render-only" | "none"` và, nếu cần, danh sách `chromiumOptions` để bật tính năng khi render (Task 2 lưu, Task 8 dùng).

- [ ] **Step 1: Cài gói đã ghim**

Run: `npm install --save-exact @remotion/transitions@4.0.541 @remotion/shapes@4.0.541 @remotion/paths@4.0.541`
Expected: `package.json` có ba dòng không dấu `^`; `npm ls remotion` không báo hai phiên bản.

- [ ] **Step 2: Viết spike tạm `scripts/spike-transition.ts`**

Bundle một composition 2 cảnh (hai `AbsoluteFill` màu khác nhau) dùng `TransitionSeries` với `dissolve()` (kiểu HTML-in-canvas) và `fade()` (kiểu thường), `linearTiming({ durationInFrames: 12 })`; render mp4 bằng `renderMedia` cùng cách `src/modules/studio/render-job.ts` (cùng `bundle`/`selectComposition`, cùng cấu hình Chrome của worker). Xuất `spike-fade.mp4` và `spike-dissolve.mp4` vào thư mục tạm của session.

- [ ] **Step 3: Chạy spike, xem khung ở giữa chỗ nối**

Run: `npx tsx --tsconfig tsconfig.worker.json scripts/spike-transition.ts`
Expected: `spike-fade.mp4` có khung pha trộn hai màu. Với `spike-dissolve.mp4`: hoặc pha trộn hai màu (render chạy), hoặc lỗi/khung "Transition is not visible" (render không chạy). Nếu lỗi, thử bật cờ qua `chromiumOptions` của `renderMedia`/`selectComposition` theo tài liệu Remotion cho `chrome://flags/#canvas-draw-element` và chạy lại; ghi cờ nào làm nó chạy.

- [ ] **Step 4: Thử trong Player trên Chrome của người dùng**

Mở một trang tạm (route thử không commit) dùng `@remotion/player` với cùng composition; xem `dissolve` có hiện không. Nếu cần bật cờ ở trình duyệt, hỏi người dùng có chấp nhận yêu cầu đó không.

- [ ] **Step 5: Ghi kết luận**

Điền kết quả vào mục 8 của design: `both` (cả hai chạy), `render-only` (render chạy, Player không), hoặc `none` (render không chạy). Xóa `scripts/spike-transition.ts`, route thử và file mp4 tạm.

- [ ] **Step 6: Commit**

```bash
git add package.json package-lock.json ../../docs/superpowers/specs/2026-12-02-philosophy-scene-transitions-design.md ../../docs/superpowers/plans/2026-12-02-philosophy-scene-transitions.md
git commit -m "chore(studio): add @remotion/transitions 4.0.541 and record HTML-in-canvas gate result"
```

---

## Task 2: Danh mục kiểu chuyển cảnh

**Files:**
- Create: `src/modules/studio/remotion/transitions.ts`
- Test: `src/modules/studio/remotion/transitions.test.ts`

**Interfaces:**
- Produces (chỉ phần dữ liệu thuần, không import Remotion để Client Component dùng được; việc ánh xạ id → presentation nằm ở Task 4):
  - `export const TRANSITION_IDS: readonly [...]` đúng 20 id ở Global Constraints.
  - `export type TransitionId = (typeof TRANSITION_IDS)[number]`
  - `export const DEFAULT_TRANSITION: TransitionId` (`"fade"`)
  - `export const TRANSITIONS: Array<{ id: TransitionId; name: string; desc: string; needsHtmlInCanvas: boolean }>` (tên và mô tả tiếng Việt, một dòng mỗi kiểu)
  - `export const HTML_IN_CANVAS: "both" | "render-only" | "none"` (giá trị lấy từ Task 1)
  - `export function parseTransition(v: unknown): TransitionId` (giá trị lạ → `DEFAULT_TRANSITION`)
  - `export function selectableTransitions(): typeof TRANSITIONS` (lọc bỏ kiểu `needsHtmlInCanvas` khi `HTML_IN_CANVAS === "none"`)
  - `export function resolveSceneTransitions(videoDefault: unknown, sceneValues: Array<unknown>): TransitionId[]` (độ dài bằng `sceneValues`; phần tử `i` là kiểu chuyển *vào* cảnh `i`: `sceneValues[i]` hợp lệ thì dùng, ngược lại dùng `parseTransition(videoDefault)`; phần tử 0 luôn tính nhưng composition không dùng)

- [ ] **Step 1: Viết test thất bại**

`transitions.test.ts`, các test: `TRANSITION_IDS` có đúng 20 phần tử không trùng; `TRANSITIONS` có một mục cho mỗi id và đúng 12 mục `needsHtmlInCanvas`; `parseTransition("dissolve") === "dissolve"`, `parseTransition("bogus") === "fade"`, `parseTransition("") === "fade"`, `parseTransition(null) === "fade"`; `resolveSceneTransitions("slide", [null, "iris", "bogus", undefined])` bằng `["slide", "iris", "slide", "slide"]`; `resolveSceneTransitions("bogus", [])` bằng `[]`; `resolveSceneTransitions(undefined, [null])` bằng `["fade"]`.

- [ ] **Step 2: Chạy để thấy test thất bại**

Run: `npx vitest run src/modules/studio/remotion/transitions.test.ts`
Expected: FAIL (module chưa có).

- [ ] **Step 3: Cài đặt `transitions.ts` theo Interfaces**

Hằng số `HTML_IN_CANVAS` lấy đúng kết luận Task 1.

- [ ] **Step 4: Chạy lại test**

Run: `npx vitest run src/modules/studio/remotion/transitions.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/modules/studio/remotion/transitions.ts src/modules/studio/remotion/transitions.test.ts
git commit -m "feat(studio): add philosophy transition catalog"
```

---

## Task 3: Schema và migration

**Files:**
- Modify: `prisma/schema.prisma` (model `StudioVideo` cạnh `layout` dòng ~194; model `StudioScene` dòng ~221–260)
- Create: `prisma/migrations/<timestamp>_studio_transitions/migration.sql`

**Interfaces:**
- Produces: `StudioVideo.transition: string` (`@default("fade")`, `@db.Text`), `StudioScene.transition: string | null` (`@db.Text`).

- [ ] **Step 1: Thêm hai cột vào `schema.prisma`**

`transition String @default("fade") @db.Text` ở `StudioVideo`; `transition String? @db.Text` ở `StudioScene`. Không sửa `transitionMode`.

- [ ] **Step 2: Tạo SQL migration cộng thêm**

Không dùng `migrate dev` (dev DB lệch, sẽ đòi reset). Theo `memory.md` 2026-11-22: `DATABASE_URL=postgresql://u:p@localhost:1/x npx prisma migrate diff --from-schema <schema trước khi sửa> --to-schema prisma/schema.prisma --script`, ghi vào `prisma/migrations/<timestamp>_studio_transitions/migration.sql` (timestamp sau `20261130100000`). Nội dung chỉ gồm hai `ALTER TABLE ... ADD COLUMN`; kiểm tay không có lệnh xóa.

- [ ] **Step 3: Áp và sinh client**

Run: `npm run db:deploy && npm run db:generate`
Expected: migration mới áp thành công; client có field `transition`.

- [ ] **Step 4: Áp migration lên DB test**

Theo `memory.md` 2026-11-23, DB `personal_workspace_test` phải có cột này, nếu không test tích hợp fail. Nếu môi trường chặn script tự nạp `.env`, **dừng và đưa lệnh cho người dùng tự chạy**; không bỏ qua bước này.

- [ ] **Step 5: Typecheck và commit**

Run: `npm run typecheck`
Expected: không lỗi mới.

```bash
git add prisma/schema.prisma prisma/migrations
git commit -m "feat(studio): add video and scene transition columns"
```

---

## Task 4: Composition dùng `TransitionSeries`

**Files:**
- Modify: `src/modules/studio/remotion/types.ts` (`PhiloCompositionScene`, `PhilosophyCompositionProps`)
- Create: `src/modules/studio/remotion/transition-presentations.ts` (ánh xạ id → presentation; chỉ file này import `@remotion/transitions/*`)
- Modify: `src/modules/studio/remotion/PhilosophyComposition.tsx`
- Test: `src/modules/studio/remotion/transition-presentations.test.ts`, `src/modules/studio/remotion/philosophy-timing.test.ts`

**Interfaces:**
- Consumes: `TransitionId`, `TRANSITION_IDS` (Task 2); `FADE`, `LEAD`, `sceneFrameList`, `sceneStarts`, `totalFrames` (không đổi).
- Produces:
  - `PhiloCompositionScene` thêm `transition?: TransitionId` (kiểu chuyển *vào* cảnh này; bỏ qua ở cảnh đầu; thiếu = `fade`).
  - `getPresentation(id: TransitionId): TransitionPresentation<Record<string, unknown>>` trong `transition-presentations.ts`; id nào cũng trả được presentation (dùng `fade()` nếu id không có).
  - `audioUrl: ""` nghĩa là cảnh không có tiếng: composition bỏ `<Audio>` của cảnh (dùng cho clip xem trước).

- [ ] **Step 1: Viết test thất bại**

`transition-presentations.test.ts`: với mỗi id trong `TRANSITION_IDS`, `getPresentation(id)` trả đối tượng có `component` (không throw, không `undefined`).
`philosophy-timing.test.ts`: thêm test chốt công thức không đổi, ví dụ `totalFrames(sceneFrameList([{ durationInFrames: 100 }, { durationInFrames: 80 }, { durationInFrames: 90 }], true))` bằng `100 + 80 + 90 + OUTRO_FRAMES - 3 * FADE` (số cụ thể: 100+80+90+90−36 = 324).

- [ ] **Step 2: Chạy để thấy thất bại**

Run: `npx vitest run src/modules/studio/remotion`
Expected: `transition-presentations.test.ts` FAIL (module chưa có); test timing có thể đã PASS (chỉ khóa hành vi hiện tại).

- [ ] **Step 3: Cài `transition-presentations.ts`**

Một bảng `Record<TransitionId, () => TransitionPresentation<...>>` import từng presentation từ `@remotion/transitions/<id>` (xem danh sách export trong `node_modules/@remotion/transitions/package.json`; `clock-wipe` cần `width/height` truyền khi gọi, lấy theo kích thước composition nên bảng nhận `{ width, height }`: chữ ký thật là `getPresentation(id: TransitionId, size: { width: number; height: number })`).

- [ ] **Step 4: Sửa `PhilosophyComposition.tsx`**

Giữ `Subtitle`, `FramedImage`, nền, nhạc nền, tick, giọng như cũ. Bỏ `fadeIn`/`fadeOut`/`first`/`last` trong `Scene` (opacity cố định 1) và bỏ `interpolate` mờ vào ở đầu `Outro` (giữ phần chữ hiện dần). Thay vòng `Sequence` bằng `TransitionSeries`: mỗi cảnh một `TransitionSeries.Sequence` với `durationInFrames: s.durationInFrames`; giữa hai phần tử liền kề một `TransitionSeries.Transition` với `timing={linearTiming({ durationInFrames: FADE })}` và `presentation={getPresentation(scene[i+1].transition ?? DEFAULT_TRANSITION, size)}`; outro là phần tử cuối dùng kiểu của cảnh cuối nội dung (`scenes[scenes.length-1].transition`, như Interfaces của design — không phải kiểu của chính outro). Bỏ `<Audio>` của cảnh khi `scene.audioUrl === ""`. `calculateMetadata` trong `Root.tsx` không đổi (công thức thời lượng không đổi).

- [ ] **Step 5: Chạy test và typecheck**

Run: `npx vitest run src/modules/studio/remotion && npm run typecheck`
Expected: PASS, không lỗi kiểu.

- [ ] **Step 6: Đối chiếu thời lượng thực**

Render demo một video có sẵn trên dev trước/sau khi sửa (hoặc dùng `selectComposition`) và xác nhận `durationInFrames` bằng nhau; ghi kết quả vào mô tả commit.

- [ ] **Step 7: Commit**

```bash
git add src/modules/studio/remotion
git commit -m "feat(studio): build philosophy scenes with TransitionSeries"
```

---

## Task 5: Snapshot, props cho Player và render, view dữ liệu

**Files:**
- Modify: `src/modules/studio/philosophy/snapshot.ts` (type `PhiloSnapshotManifest`, hàm dựng `manifestData` dòng ~110–160)
- Modify: `src/modules/studio/philosophy/render.ts` (`buildPhiloInputProps` dòng 72)
- Modify: `src/modules/studio/philosophy/player-data.ts` (`buildPlayerProps`, `PhiloSceneView`, `PhiloDetailData.video`, `getPhiloDetailData`)
- Test: `src/modules/studio/philosophy/render.test.ts`, `src/modules/studio/philosophy/snapshot.integration.test.ts`, `src/modules/studio/philosophy/player-data.test.ts`

**Interfaces:**
- Consumes: `parseTransition`, `resolveSceneTransitions`, `DEFAULT_TRANSITION` (Task 2); cột `transition` (Task 3).
- Produces:
  - `PhiloSnapshotManifest.transition?: TransitionId` (video; chỉ có khi khác `fade`) và `scenes[].transition?: TransitionId` (chỉ có khi cảnh có giá trị riêng hợp lệ).
  - `PhiloSceneView.transition: TransitionId | null` (giá trị riêng của cảnh); `PhiloDetailData.video.transition: TransitionId`.
  - Cả `buildPhiloInputProps` và `buildPlayerProps` đặt `scenes[i].transition = resolveSceneTransitions(videoValue, sceneValues)[i]`.

- [ ] **Step 1: Viết test thất bại**

- `render.test.ts`: manifest cũ không có trường `transition` → `buildPhiloInputProps(...).scenes.every(s => s.transition === "fade")`; manifest với `transition: "slide"` và cảnh 2 có `transition: "iris"` → các cảnh `[fade→slide, iris, slide...]` (cảnh 0 = `slide`, cảnh 1 = `iris`, còn lại `slide`).
- `snapshot.integration.test.ts`: video mặc định (`transition = "fade"`, cảnh `null`) tạo manifest **không có** khóa `transition` ở cả hai cấp và hash bằng hash tính từ manifest cùng dữ liệu như trước thay đổi (so sánh với `JSON.stringify` của manifest rút gọn); đổi `StudioVideo.transition` sang `slide` → hash khác, manifest có `transition: "slide"`; đặt `StudioScene.transition = "bogus"` → bị bỏ qua như `null`.
- `player-data.test.ts`: `buildPlayerProps` với video `transition: "iris"` và cảnh 1 `transition: null` cho `scenes[1].transition === "iris"`.

- [ ] **Step 2: Chạy để thấy thất bại**

Run: `npx vitest run src/modules/studio/philosophy/render.test.ts src/modules/studio/philosophy/player-data.test.ts src/modules/studio/philosophy/snapshot.integration.test.ts`
Expected: FAIL. Test tích hợp cần `DATABASE_URL_TEST` (Task 3 bước 4); nếu bị bỏ qua, không coi là pass.

- [ ] **Step 3: Cài đặt**

`snapshot.ts`: spread có điều kiện `...(videoT !== "fade" ? { transition: videoT } : {})` vào `manifestData` và vào từng cảnh khi `parseTransition(s.transition)` khác mặc định **và** `s.transition` hợp lệ (chuỗi lạ không ghi). `render.ts` và `player-data.ts`: gọi `resolveSceneTransitions`. `getPhiloDetailData` trả `video.transition` và `scene.transition` cho UI. Chú ý key bên trong `scenes[]` phải đứng sau các key hiện có để thứ tự `JSON.stringify` của dữ liệu cũ không đổi.

- [ ] **Step 4: Chạy test và typecheck**

Run: `npx vitest run src/modules/studio/philosophy && npm run typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/modules/studio/philosophy
git commit -m "feat(studio): carry transitions through snapshot and composition props"
```

---

## Task 6: Server action chọn chuyển cảnh

**Files:**
- Modify: `src/modules/studio/philosophy/media-actions.ts` (cạnh `setVideoLayoutAction`, dòng ~449)
- Test: `src/modules/studio/philosophy/media-actions.integration.test.ts`

**Interfaces:**
- Consumes: `TRANSITION_IDS` (Task 2); `run(videoId, fn, pipelines?)`, `MediaResult` có sẵn trong file.
- Produces:
  - `setVideoTransitionAction(videoId: string, transition: string): Promise<MediaResult>`: id ngoài danh sách → `{ ok: false, code: "INVALID" }`.
  - `setSceneTransitionAction(videoId: string, sceneId: string, transition: string | null): Promise<MediaResult>`: `null` xóa giá trị riêng; id lạ → `INVALID`; cảnh không thuộc video → `NOT_FOUND`.

- [ ] **Step 1: Viết test thất bại**

Trong `media-actions.integration.test.ts` (theo mẫu test `setVideoLayoutAction` có sẵn): đặt `slide` cho video thì `studioVideo.transition === "slide"`; id `"bogus"`, `""`, `"../x"` → `INVALID` và DB không đổi; đặt `iris` cho cảnh rồi `null` → cột về `null`; `sceneId` của video khác → `NOT_FOUND` và cảnh kia không đổi; video đang khóa (cùng điều kiện mà `setVideoLayoutAction` bị từ chối trong test hiện có) → cùng mã lỗi như layout.

- [ ] **Step 2: Chạy để thấy thất bại**

Run: `npx vitest run src/modules/studio/philosophy/media-actions.integration.test.ts`
Expected: FAIL (action chưa có).

- [ ] **Step 3: Cài hai action**

Theo đúng mẫu `setVideoLayoutAction` và `setSceneStyleAction` (kiểm đầu vào trước, `updateMany` có `videoId` để chặn cảnh của video khác).

- [ ] **Step 4: Chạy lại và typecheck**

Run: `npx vitest run src/modules/studio/philosophy/media-actions.integration.test.ts && npm run typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/modules/studio/philosophy/media-actions.ts src/modules/studio/philosophy/media-actions.integration.test.ts
git commit -m "feat(studio): add video and scene transition actions"
```

---

## Task 7: Hộp chọn và nối vào trang chi tiết

**Files:**
- Create: `src/components/studio/philosophy/transition-picker.tsx`
- Modify: `src/components/studio/philosophy/philo-video-detail.tsx` (cạnh `LayoutPicker`, dòng ~210; truyền thêm props cho `PhiloSceneCard`, dòng ~273–285)
- Modify: `src/components/studio/philosophy/philo-scene-card.tsx` (cạnh `StylePicker`, dòng ~233)
- Test: `src/components/studio/philosophy/transition-picker.test.tsx`, `src/components/studio/philosophy/philo-video-detail.test.tsx`

**Interfaces:**
- Consumes: `TransitionId`, `selectableTransitions`, `HTML_IN_CANVAS` (Task 2); actions (Task 6); `PhiloSceneView.transition`, `video.transition` (Task 5).
- Produces: `TransitionPicker(props: { value: TransitionId | null; onChange: (id: TransitionId | null) => void; disabled?: boolean; inheritLabel?: string; resolvedName?: string })`. Khi có `inheritLabel`, mục đầu danh sách là "Theo video" và chọn nó gọi `onChange(null)`; `value === null` hiện `resolvedName`. Mỗi mục là thẻ giống `LayoutPicker`: clip `src="/api/studio/transition-previews/<id>"` (`muted loop playsInline controls preload="metadata"`), tên, mô tả, nút "Chọn"; lưới nhiều cột, hộp thoại cuộn được, không tràn ngang ở rộng 375px. Khi `HTML_IN_CANVAS === "render-only"`, các kiểu `needsHtmlInCanvas` có ghi chú "Player có thể không hiện; xem đúng khi render". Clip lỗi tải (`onError`) thay bằng chữ "Chưa có clip xem trước".

- [ ] **Step 1: Viết test thất bại**

`transition-picker.test.tsx`: không có `inheritLabel` thì danh sách có đủ `selectableTransitions().length` thẻ; có `inheritLabel` thì mục đầu là "Theo video" và bấm nó gọi `onChange(null)`; bấm "Chọn" ở thẻ `iris` gọi `onChange("iris")`; `disabled` thì nút mở bị khóa; khi một `<video>` phát sinh sự kiện `error` thì hiện "Chưa có clip xem trước".
`philo-video-detail.test.tsx`: hiện nút chuyển cảnh của video; thẻ cảnh đầu **không** có nút chuyển cảnh, thẻ cảnh thứ hai có.

- [ ] **Step 2: Chạy để thấy thất bại**

Run: `npx vitest run src/components/studio/philosophy`
Expected: FAIL.

- [ ] **Step 3: Cài `TransitionPicker` và nối**

`philo-video-detail.tsx`: nút "Chuyển cảnh" cạnh `LayoutPicker`, `onChange` gọi `setVideoTransitionAction(video.id, id)` qua `act` hiện có, `disabled={locked}`. `philo-scene-card.tsx`: nút riêng nhận `scene.transition`, `onChange` gọi `setSceneTransitionAction(videoId, scene.id, id)` qua `run`, chỉ render khi `scene.position > 0`, `inheritLabel="Theo video"` và `resolvedName` là tên kiểu của video; thêm props `videoTransition` cho thẻ cảnh. Không import module chạm `node:*` vào file `"use client"`.

- [ ] **Step 4: Chạy lại, typecheck, xem trên trình duyệt**

Run: `npx vitest run src/components/studio/philosophy && npm run typecheck`
Expected: PASS. Sau đó mở trang video thật (restart `web` nếu cần: `docker compose restart web`), kiểm Light/Dark và rộng 375px: hộp thoại mở, cuộn được, không tràn ngang.

- [ ] **Step 5: Commit**

```bash
git add src/components/studio/philosophy
git commit -m "feat(studio): add transition picker to philosophy video and scenes"
```

---

## Task 8: Script clip xem trước và route phục vụ

**Files:**
- Create: `scripts/render-transition-previews.ts`
- Create: `src/modules/studio/philosophy/transition-previews.ts` (đường dẫn và kiểm id dùng chung)
- Create: `src/app/api/studio/transition-previews/[id]/route.ts`
- Modify: `package.json` (script `studio:transition-previews`)
- Test: `src/modules/studio/philosophy/transition-previews.test.ts`, `src/app/api/studio/transition-previews/[id]/route.test.ts`

**Interfaces:**
- Consumes: `storageRoot()` (`src/modules/studio/storage.ts`), `TRANSITION_IDS`/`parseTransition` (Task 2), `getStudioUser` (`@/modules/studio/access`), `parseRange` (`@/modules/studio/range`), `PHILO_COMPOSITION_ID`, `buildPhiloInputProps`-kiểu props (Task 4/5).
- Produces:
  - `transitionPreviewDir(): string` = `<storageRoot()>/previews/transitions`; `transitionPreviewPath(id: string): string | null` (null nếu `id` không thuộc `TRANSITION_IDS`; không bao giờ nối chuỗi chưa kiểm vào đường dẫn).
  - Route `GET /api/studio/transition-previews/[id]`: chưa đăng nhập hoặc id lạ hoặc file thiếu → 404; có file → 200 `video/mp4` kèm `Accept-Ranges: bytes`, hỗ trợ `Range` (206/416) theo mẫu `src/app/api/studio/music/[id]/route.ts`.
  - Script `npm run studio:transition-previews -- --video <videoId> [--only <id>]`.

- [ ] **Step 1: Viết test thất bại**

`transition-previews.test.ts`: `transitionPreviewPath("iris")` kết thúc bằng `previews/transitions/iris.mp4` dưới `storageRoot()`; `"../etc/passwd"`, `"bogus"`, `""` → `null`.
`route.test.ts` (mock `getStudioUser` và `STUDIO_STORAGE_DIR` trỏ tới thư mục tạm có `iris.mp4` nhỏ): chưa đăng nhập → 404; `bogus` → 404; `dissolve` chưa có file → 404; `iris` → 200 và `Content-Type: video/mp4`; `Range: bytes=0-9` → 206 với `Content-Range` đúng; `Range` ngoài kích thước → 416.

- [ ] **Step 2: Chạy để thấy thất bại**

Run: `npx vitest run src/modules/studio/philosophy/transition-previews.test.ts "src/app/api/studio/transition-previews"`
Expected: FAIL.

- [ ] **Step 3: Cài `transition-previews.ts` và route**

Route theo mẫu route nhạc; đọc file bằng `fs.createReadStream`/`stat` như `startEphemeralAssetServer` trong `render.ts`, không đọc cả file vào bộ nhớ.

- [ ] **Step 4: Chạy lại test**

Run: lệnh ở Step 2.
Expected: PASS.

- [ ] **Step 5: Viết script `render-transition-previews.ts`**

Nạp `import "dotenv/config"` ở dòng đầu (bài học `memory.md`). Luồng: đọc video `--video` từ DB, lấy `imageAssetId` của 4 cảnh đầu (có `position` nhỏ nhất, phải có ảnh, nếu thiếu thì thoát mã 1 và nói rõ); sao chép 4 file ảnh từ `assetPath(userId, assetId)` vào `<dir>/_source/1.<ext>…4.<ext>`; dựng một server loopback nhỏ phục vụ thư mục `_source` (chỉ GET, đường dẫn đã kiểm); với mỗi id (hoặc chỉ `--only`): dựng `PhilosophyCompositionProps` gồm 4 cảnh `audioUrl: ""`, `durationInFrames: 60`, `cues: []`, `quotes: []`, `motion` mặc định (`DEFAULT_MOTION` trong `script-schema`), mọi cảnh `transition: id`, `layout: "fullbleed"`, `aspect: "9:16"`, `musicUrl: null`, `tickUrl: null`, `logoUrl: null`, không outro; `bundle` một lần dùng chung, `selectComposition` + `renderMedia` (codec h264, kèm `chromiumOptions` mà Task 1 đã xác định nếu có), ghi vào file tạm rồi đổi tên thành `<id>.mp4` (không để lại file dở). Cuối cùng ghi `manifest.json`: `{ sourceVideoId, renderedAt, remotion: "4.0.541", ids: [...] }`. Kiểu nào lỗi thì ghi lỗi, tiếp tục kiểu khác và thoát mã 1 ở cuối.

- [ ] **Step 6: Thêm script npm**

`"studio:transition-previews": "tsx --tsconfig tsconfig.worker.json scripts/render-transition-previews.ts"`.

- [ ] **Step 7: Chạy thật**

Run: `npm run studio:transition-previews -- --video 8063068b-fd9e-4470-8f86-4fdce0dbd5fc --only fade`
Expected: `<storageRoot>/previews/transitions/fade.mp4` và `_source/1..4` tồn tại; `ffprobe` cho 9:16, độ dài ≈ `4*60 - 3*12` khung = 204 khung (~6.8 giây). Rồi chạy đủ 20 kiểu (bỏ `--only`); kiểu `needsHtmlInCanvas` nào không render được thì ghi lại và báo.

- [ ] **Step 8: Commit**

```bash
git add scripts/render-transition-previews.ts src/modules/studio/philosophy/transition-previews.ts src/modules/studio/philosophy/transition-previews.test.ts src/app/api/studio/transition-previews package.json
git commit -m "feat(studio): render and serve transition preview clips from shared storage"
```

---

## Task 9: Tích hợp render thật và nghiệm thu

**Files:**
- Modify: `src/modules/studio/render-job.ts` (chỉ nếu Task 1 yêu cầu `chromiumOptions` để 12 kiểu chạy khi render demo)
- Modify: `src/modules/studio/render-job.test.ts` (nếu sửa trên)

**Interfaces:**
- Consumes: kết luận và `chromiumOptions` của Task 1; clip và route của Task 8.

- [ ] **Step 1: Truyền `chromiumOptions` vào render demo (nếu Task 1 yêu cầu)**

Thêm cùng tùy chọn vào `selectComposition` và `renderMedia` ở `render-job.ts` (dòng ~364 và ~390); test trong `render-job.test.ts` kiểm hai lần gọi nhận cùng `chromiumOptions`. Nếu Task 1 không cần thì bỏ qua và ghi "không cần" vào commit.

- [ ] **Step 2: So sánh Player và demo render trên video thật**

Với video "Vì sao họ làm cho người mới điều mình từng phải xin?": đặt kiểu video `dreamy-zoom` (HTML-in-canvas, nếu hỗ trợ) và cảnh 3 `iris`; xem Player, rồi render demo và xem file; ghi khác biệt nếu có. Video cũ chưa chọn gì: render demo `fade` có cùng số khung hình với snapshot trước đó và cùng `snapshotHash`.

- [ ] **Step 3: Kiểm tra đầy đủ một lần**

Run: `npm run lint && npm test && npm run build`
Expected: lint sạch; test pass (test tích hợp chạy với `DATABASE_URL_TEST`); build thành công. Lỗi có sẵn từ trước (xem `memory.md`: `pipeline.test.ts` "runner settles after abort", `tasks-full-integration`) ghi rõ là lỗi cũ, không tính.

- [ ] **Step 4: Cập nhật graph**

Run (từ `personal-workspace/`): `powershell -NoProfile -File tools/graphify.ps1 update .` hoặc `./tools/graphify.sh update .` nếu wrapper `.sh` có.
Expected: lệnh thành công.

- [ ] **Step 5: Tick nghiệm thu**

Đối chiếu từng dòng mục 9 của spec; dòng nào chưa đạt thì nói rõ. Báo orchestrator cập nhật `context.md`/`memory.md`.

- [ ] **Step 6: Commit**

```bash
git add -A src prisma scripts package.json package-lock.json
git commit -m "feat(studio): finish philosophy transitions integration"
```

---

## Self-review

- **Spec coverage:** dữ liệu (Task 3), danh mục và parse (Task 2), composition (Task 4), snapshot và hash (Task 5), actions (Task 6), UI hai mức và cảnh đầu không có nút (Task 7), script/route/clip ngoài git/manifest (Task 8), cổng HTML-in-canvas (Task 1, 9), nghiệm thu và kiểm tra (Task 9). Không có yêu cầu nào thiếu task.
- **Lệch nhỏ so với spec, cần người duyệt xác nhận:** (1) spec mục 6.4 ghi chuỗi đi qua `lib/i18n.ts`, nhưng `LayoutPicker` hiện viết tiếng Việt thẳng và chuỗi Philosophy chưa qua i18n; plan theo `LayoutPicker`. (2) `audioUrl: ""` = cảnh không tiếng (cho clip xem trước), spec chưa nói rõ.
- **Nhất quán tên:** `TransitionId`, `parseTransition`, `resolveSceneTransitions`, `getPresentation`, `selectableTransitions`, `HTML_IN_CANVAS`, `setVideoTransitionAction`, `setSceneTransitionAction`, `transitionPreviewPath` dùng thống nhất giữa các task.
