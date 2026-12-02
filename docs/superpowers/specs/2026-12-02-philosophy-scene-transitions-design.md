# Thiết kế: chuyển cảnh cho video Philosophy

Ngày: 2026-12-02. Trạng thái: **chờ duyệt**. Phạm vi: `personal-workspace/app`, pipeline Philosophy của YouTube Studio.

## 1. Mục đích

Hiện mọi cảnh Philosophy chuyển bằng một kiểu duy nhất: mờ dần (`opacity`, 12 khung hình). Người dùng muốn chọn kiểu chuyển cảnh cho video, theo hai mức:

- **Cho cả video**: một kiểu áp cho mọi chỗ nối cảnh.
- **Cho từng cảnh**: ghi đè riêng từng chỗ nối.

Cách chọn giống nút "Bố cục" ở trang chi tiết video: bấm nút, mở hộp thoại có danh sách, mỗi kiểu có clip xem trước 3–5 cảnh, bấm "Chọn".

## 2. Mục tiêu, không mục tiêu, điều phải tránh

**Mục tiêu**
- Đủ 20 kiểu của `@remotion/transitions@4.0.541` (không tính `none`).
- Chọn ở hai mức (video và cảnh); cảnh không chọn riêng thì theo video.
- Clip xem trước cho từng kiểu, lưu trong storage chung (ngoài git), phát được trong hộp thoại chọn.
- Player và render dùng cùng một cách dựng, kết quả giống nhau.

**Không làm trong vòng này**
- Đổi độ dài chuyển cảnh theo kiểu hoặc cho người dùng chỉnh độ dài (cố định 12 khung hình).
- Chuyển cảnh cho pipeline Muse (`MuseStitchedComposition`).
- Chuyển clip xem trước cũ của "Bố cục" ra storage (để nguyên, làm riêng nếu cần).
- Kiểu chuyển cảnh tự viết.

**Điều phải tránh (thất bại dù code chạy)**
- Làm lệch mốc phụ đề, giọng, tick hoặc tổng thời lượng.
- Làm mọi snapshot và demo cũ báo "lỗi thời" hàng loạt.
- Hộp chọn hiện kiểu mà Player hoặc render không dựng được.

## 3. Hiện trạng liên quan

- `PhilosophyComposition.tsx`: mỗi `Scene` tự tính `fadeIn`/`fadeOut` bằng `opacity`; các `Sequence` chồng nhau `FADE = 12` khung (`philosophy-timing.ts`: `sceneStarts`, `totalFrames`). `Outro` có fade riêng. Giọng, tick và phụ đề nằm trong từng `Scene`.
- Bố cục: `LayoutPicker` (`components/studio/philosophy/layout-picker.tsx`) + `setVideoLayoutAction` (`media-actions.ts`) + cột `StudioVideo.layout` + `snapshot.ts` (`parseLayout`). Clip xem trước tĩnh ở `public/layout-previews/*.mp4`.
- `StudioScene` chưa có cột chuyển cảnh (cột `transitionMode` hiện có là của Muse, "continue" hay không, **không dùng lại**).
- `storageRoot()` (`STUDIO_STORAGE_DIR`) nằm ngoài git; asset của người dùng phục vụ qua route có kiểm quyền; render dùng server cục bộ phục vụ asset cho Chrome headless (`render.ts`).

## 4. Ràng buộc đã kiểm

Đã tải `@remotion/transitions@4.0.541` vào thư mục tạm và đọc:

- Có đủ 20 kiểu: `fade`, `dissolve`, `slide`, `wipe`, `flip`, `clock-wipe`, `iris`, `cube`, `book-flip`, `swap`, `push-cut`, `blur-slide`, `linear-blur`, `zoom-blur`, `zoom-in-out`, `cross-zoom`, `dreamy-zoom`, `crosswarp`, `ripple`, `film-burn`. Phụ thuộc: `remotion`, `@remotion/shapes`, `@remotion/paths` cùng phiên bản.
- **12 kiểu dùng HTML-in-canvas** (`canvas.drawElementImage`, `layoutSubtree`): `book-flip`, `cross-zoom`, `crosswarp`, `dissolve`, `dreamy-zoom`, `swap`, `ripple`, `film-burn`, `blur-slide`, `zoom-blur`, `linear-blur`, `zoom-in-out`. Thiếu tính năng này thì gói ném lỗi "HTML-in-canvas is not available" hoặc hiện khung "Transition is not visible"; Remotion nhắc tới cờ `chrome://flags/#canvas-draw-element`.
- 8 kiểu còn lại (`fade`, `slide`, `wipe`, `flip`, `clock-wipe`, `iris`, `cube`, `push-cut`) chạy bằng React/CSS thuần.

**Chưa biết:** Chrome headless của worker render và Chrome của người dùng (Player) có chạy được 12 kiểu trên không. Việc này quyết định phạm vi thật, nên là cổng kiểm tra đầu tiên (mục 8).

## 5. Các hướng đã cân nhắc

**Cách dựng**
- **A (chọn): `TransitionSeries` của `@remotion/transitions`, độ dài cố định 12 khung hình.** Thời gian giữ nguyên vì `sceneStarts` đã trừ đúng 12 khung. Gỡ fade tay trong `Scene` và `Outro`.
- B: tự viết 20 hiệu ứng. Loại vì tốn công và khó đạt chất lượng của gói chính thức.

**Clip xem trước lấy từ đâu** (người dùng chọn)
- Cảnh giả sinh bằng script: tạo lại được nhưng khó thấy khác biệt giữa kiểu gần nhau.
- **Ảnh từ video thật (chọn):** video "Vì sao họ làm cho người mới điều mình từng phải xin?" (Philosophy, 9:16, 6 cảnh), dùng 4 cảnh đầu → mỗi clip có 3 lần chuyển cảnh.
- Bộ ảnh mẫu trong repo: loại vì phải thêm ảnh vào git.

**Nơi lưu clip xem trước** (người dùng chọn): storage chung, không phải `public/`, để không thêm ~8 MB (20 clip × ~400 KB) vào git và lịch sử.

## 6. Thiết kế

### 6.1 Dữ liệu
- `StudioVideo.transition` (Text, mặc định `"fade"`).
- `StudioScene.transition` (Text, nullable; `null` = theo video). Ý nghĩa: kiểu chuyển **từ cảnh trước vào cảnh này**; cảnh đầu không dùng giá trị này. Cảnh kết (outro) lấy kiểu chuyển của cảnh cuối nội dung.
- Một migration cộng thêm hai cột. Áp lên DB dev **và** DB test (`personal_workspace_test`), theo bài học trong `memory.md`.
- Danh sách id hợp lệ nằm ở một file duy nhất, ví dụ `modules/studio/remotion/transitions.ts` (id, tên hiển thị, mô tả, cờ `needsHtmlInCanvas`), dùng chung cho action kiểm tra đầu vào, hộp chọn, composition và script sinh clip. Giá trị lạ khi đọc DB thì `parseTransition` trả `fade`.

### 6.2 Composition
- Thay các `Sequence` chồng nhau bằng `TransitionSeries`; mỗi chỗ nối dùng `linearTiming({ durationInFrames: FADE })` với presentation theo kiểu đã chọn (cảnh `transition ?? video.transition`).
- Bỏ `fadeIn`/`fadeOut` trong `Scene` và fade-in của `Outro`; vẫn giữ hiệu ứng riêng của outro (chữ hiện dần).
- Âm nhạc nền, tick, giọng và phụ đề giữ nguyên chỗ. `philosophy-timing.ts` không đổi công thức; thêm test chứng minh tổng thời lượng và `sceneStarts` trùng bản cũ.
- Props mới: mỗi `PhiloCompositionScene` nhận `transition` đã resolve; `PhilosophyCompositionProps` nhận mặc định không cần (đã resolve trước).

### 6.3 Snapshot và hash
- `snapshot.ts` thêm `transition` của video và của từng cảnh vào manifest, **chỉ khi khác `fade`/`null`**, để hash của snapshot cũ không đổi và demo cũ không bị báo lỗi thời hàng loạt. Đổi kiểu chuyển cảnh thì hash đổi, đúng ý "áp dụng cho lần render sau".

### 6.4 Giao diện
- Trang chi tiết video ([philo-video-detail.tsx](../../../personal-workspace/app/src/components/studio/philosophy/philo-video-detail.tsx)) thêm nút "Chuyển cảnh" cạnh nút Bố cục, tạo bằng `TransitionPicker` (cùng khung với `LayoutPicker`, lưới nhiều cột vì có 20 kiểu, cuộn được).
- Thẻ cảnh ([philo-scene-card.tsx](../../../personal-workspace/app/src/components/studio/philosophy/philo-scene-card.tsx)) có nút chọn riêng, thêm mục đầu "Theo video"; không hiện ở cảnh đầu.
- Hai server action: `setVideoTransitionAction(videoId, id)` và `setSceneTransitionAction(sceneId, id | null)`, kiểm quyền, khóa video như `setVideoLayoutAction`, từ chối khi video đang bị khóa.
- Chuỗi hiển thị qua `lib/i18n.ts` (vi/en), mô tả mỗi kiểu một dòng.
- Kiểu cần HTML-in-canvas mà môi trường hiện tại không hỗ trợ: xử lý theo kết quả cổng kiểm tra (mục 8).

### 6.5 Clip xem trước
- Script `scripts/render-transition-previews.ts` (chạy tay, `npm run` riêng): lấy 4 ảnh cảnh đầu của video nguồn, **sao chép** vào `<storageRoot>/previews/transitions/_source/` (để lần render sau không phụ thuộc video còn tồn tại), rồi render 20 clip qua chính `PhilosophyComposition` (không giọng đọc, không nhạc, mỗi cảnh ~2 giây, 3 lần chuyển), xuất `<storageRoot>/previews/transitions/<id>.mp4`.
- Route `GET /api/studio/transition-previews/<id>` chỉ cần đăng nhập, kiểm `id` thuộc danh sách, hỗ trợ Range (tái dùng `parseRange`). Thiếu file thì 404; hộp chọn hiện "Chưa có clip xem trước" thay vì lỗi.
- Ghi file `manifest.json` cùng thư mục: id video nguồn, ngày, phiên bản Remotion, để biết khi nào cần render lại.

## 7. Phần để người xây quyết (đã đề xuất)

- Chọn 4 ảnh/cảnh nào, độ dài ~2 giây mỗi cảnh: tùy người xây, miễn đủ thấy chuyển cảnh.
- Tên tiếng Việt của 20 kiểu và mô tả ngắn.
- Số cột lưới, cách cuộn hộp thoại trên mobile.

**Quyết định do tôi (Claude) đề xuất, người duyệt xem lại:** độ dài cố định 12 khung hình; chỉ ghi `transition` vào snapshot khi khác mặc định; outro dùng kiểu của cảnh cuối nội dung; sao chép ảnh nguồn sang storage; script chạy tay thay vì tự chạy khi build.

## 8. Kiểm tra và thứ tự

1. **Cổng kiểm tra (làm trước, trong thư mục tạm):** cài `@remotion/transitions@4.0.541` (và `shapes`, `paths` cùng phiên bản), render thử một kiểu HTML-in-canvas (ví dụ `dissolve`) bằng cách worker render đang dùng, rồi mở trong Remotion Player ở Chrome của người dùng. Kết quả quyết định:
   - Cả hai chạy: đủ 20 kiểu.
   - Render chạy, Player không: giữ 20 kiểu, Player ghi chú "xem đúng khi render" cho 12 kiểu đó.
   - Render không chạy: chỉ mở 8 kiểu CSS, 12 kiểu còn lại ẩn khỏi danh sách và ghi vào docs.
   **Kết quả cổng (2026-12-02): `HTML_IN_CANVAS = "none"`.** Với Remotion 4.0.541, `dissolve` render server (headless shell mặc định, Chrome 158 hệ thống ở chế độ chrome-for-testing, GL `swangle` và `angle-egl`) ra cắt cứng: khung giữa chuyển cảnh vẫn là cảnh A, từ khung kế là cảnh B. `fade` và `iris` render đúng. Người dùng chọn (2026-12-02): chỉ mở 8 kiểu CSS (fade, slide, wipe, flip, clock-wipe, iris, cube, push-cut); 12 kiểu HTML-in-canvas ẩn khỏi danh sách, chờ Remotion hỗ trợ SSR. Không cần test Player.
2. Migration + `transitions.ts` + `parseTransition` + test.
3. Composition dùng `TransitionSeries` + test timing không đổi (TDD).
4. Snapshot/hash + action + test (hash cũ không đổi khi mặc định).
5. `TransitionPicker`, nút ở video và cảnh, i18n.
6. Script và route clip xem trước; render 20 clip.
7. Kiểm tra: `npx vitest run` các file đụng tới, `npm run typecheck`, lint/test đầy đủ/build một lần cuối; xem trên trình duyệt, Light/Dark và mobile; so một video thật giữa Player và demo render.

## 9. Nghiệm thu

- Chọn được kiểu cho cả video và cho từng cảnh; cảnh "Theo video" đổi theo video; cảnh đầu không có lựa chọn.
- Player và demo render cho cùng kết quả ở các kiểu được hỗ trợ.
- Video cũ chưa chọn gì render y như trước (cùng hash, cùng thời lượng, mốc phụ đề không lệch).
- Hộp chọn hiện đủ kiểu được hỗ trợ với clip xem trước; thiếu clip không làm hỏng giao diện.
- Người chưa đăng nhập không lấy được clip xem trước.
- Không có file mp4 mới trong git.

## 10. Rủi ro

- 12 kiểu phụ thuộc tính năng thử nghiệm của Chrome (mục 4).
- Gỡ fade tay có thể làm khác một vài khung hình ở chỗ nối so với bản cũ; chấp nhận, nhưng test thời lượng và mốc phụ đề vẫn phải khớp.
- Clip xem trước phụ thuộc ảnh của một video người dùng lúc render; đã giảm bằng cách sao chép ảnh nguồn vào storage.
