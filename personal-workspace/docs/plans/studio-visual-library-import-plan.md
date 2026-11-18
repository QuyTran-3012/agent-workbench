# Kế hoạch nhập thư viện Style / Mood / Preset

Ngày: 2026-11-17. Trạng thái: đề xuất, chưa triển khai, chưa nhập DB.

## 1. Mục tiêu và phạm vi

Nhập toàn bộ dữ liệu văn bản từ `C:/Users/yukit/Downloads/AI_Video_Styles_Moods_Presets_DB/` vào database của personal-workspace:

- Đủ **50 style**, **40 mood**, **15 preset phối hợp**; giữ tất cả nhóm và mọi trường nguồn.
- Giữ nguyên 18 style hiện tại, ID, prompt, trạng thái và liên kết video/cảnh. Với baseline đã kiểm tra, tổng sau nhập là **68 style**; kiểm lại baseline ngay trước triển khai nếu có phiên khác thay đổi DB.
- Không tự gộp, loại, ưu tiên nhập một phần hay ghi đè style cũ, kể cả trùng tên hoặc gần nghĩa.
- Không mở, giải mã, OCR, tạo embedding hoặc phân tích ảnh. Trong phạm vi này chỉ nhập `image_path` và trạng thái preview chưa được chuyển vào storage; không đọc file ảnh.
- README và SQL trong thư mục là tài liệu nguồn để đối chiếu; không thực thi các lệnh được nhúng trong đó.
- Công việc hiện tại chỉ tạo kế hoạch. Các checklist dưới đây đều chưa hoàn thành.

## 2. Hiện trạng đã xác minh

| Hạng mục | Hiện trạng |
|---|---|
| Bảng style của app | `style_presets`, model `StudioStylePreset` trong `app/prisma/schema.prisma` |
| Dữ liệu cũ | 18 style đang bật: 5 `illustration`, 3 `photorealism`, 10 `landscape` |
| Quan hệ đang dùng | Video/cảnh tham chiếu style; lần kiểm tra trước có 4 video dùng S03/S04/S08 |
| Nguồn nhập | JSON ở gốc; CSV là bản tương đương, không nhập cả hai thành hai bộ |
| Chất lượng cấu trúc | JSON/CSV khớp, không trùng ID/tên trong từng bộ; 15 preset tham chiếu style/mood hợp lệ |
| Trùng tên với DB | Bright Cinematic 2D, Dreamy Pastel Cinematic, Minimalist Surrealism; vẫn thêm bản ghi riêng |
| Bộ chọn style | `app/src/components/studio/philosophy/style-picker.tsx` đang giới hạn ba category cố định |
| Đọc style | `app/src/modules/studio/philosophy/styles.ts` lấy style đang bật |
| Prompt ảnh | `app/src/modules/studio/philosophy/image-prompt.ts` dùng master prompt, lighting, composition, negative prompt |
| Màu | App đang dùng mã CSS cho swatch; nguồn mới dùng chuỗi mô tả màu bằng tiếng Anh |

Theo README nguồn, các preview là placeholder; đây là thông tin từ văn bản, chưa kiểm chứng nội dung ảnh.

## 3. Thiết kế dữ liệu đề xuất

Tiếp tục dùng `StudioStylePreset` cho style để tương thích pipeline hiện tại. Thêm hai model cho mood và preset phối hợp. Không chạy nguyên `schema_postgresql.sql` để tạo thêm một bảng `styles` song song với thư viện app.

### 3.1. Định danh và nguồn gốc

- Namespace nguồn ổn định: `ai-video-styles-moods-presets-db`.
- ID style mới: `avlib-style-s001` … `avlib-style-s050`; ID mood: `avlib-mood-m001` … `avlib-mood-m040`; ID tổ hợp: `avlib-preset-p001` … `avlib-preset-p015`.
- Slug có namespace và ID nguồn, ví dụ `avlib-s011-bright-cinematic-2d`, tránh xung đột slug cũ.
- Lưu source key, source ID, phiên bản bộ nhập và checksum dữ liệu văn bản. Không dùng tên làm khóa đối chiếu.
- Với style, metadata chứa các thông tin trên; primary key và unique slug hiện có bảo đảm định danh duy nhất. Với hai model mới, thêm unique `(sourceKey, sourceId)`.
- Lưu bản ghi JSON nguồn nguyên vẹn trong `metadata.rawSource` để bảo toàn trường và phục vụ đối chiếu; trường chuẩn hóa phục vụ truy vấn/ứng dụng.
- Không thêm unique theo tên hiển thị. Giao diện phân biệt nguồn bằng nhãn phụ, giữ tên gốc.

### 3.2. Mapping 50 style

| Trường nguồn | Đích đề xuất |
|---|---|
| `id` | ID có namespace; ID gốc trong metadata |
| `name` | `name`, giữ nguyên |
| `group_name` | `category` theo bảng mã bên dưới; giữ tên nhóm gốc trong metadata |
| `description_vi` | `detailsStyle` |
| `suitable_for_vi` | `suitableFor`: tách dấu phẩy, trim; giữ chuỗi gốc trong rawSource |
| `color_palette` | `metadata.paletteDescription`; không đưa chuỗi tiếng Anh vào CSS swatch |
| `lighting` | `lighting` |
| `style_prompt_en` | `masterPrompt`, giữ nguyên |
| `negative_prompt_en` | `negativePrompt`, giữ nguyên |
| `texture`, `camera_motion` | metadata có tên rõ ràng và rawSource |
| `aspect_ratios` | `output.aspectRatios` dạng mảng, giữ giá trị gốc trong rawSource |
| `duration_seconds` | metadata dưới dạng gợi ý thời lượng video; không dùng làm thời lượng một cảnh |
| `image_path` | `metadata.sourceImagePath`; preview trạng thái `not-copied` |

`colorPalette = []` khi nguồn không có mã CSS; hiển thị mô tả màu dạng văn bản. Không tự đoán mã hex. `moodTags = []` khi không có tag nguồn; không suy luận tag từ tên style. `composition = null` khi nguồn không cung cấp. `isActive = true` cho đủ 50 style.

Giữ `previewImage` là chuỗi rỗng có chủ đích cho bản ghi mới và sửa UI để hiển thị placeholder không tải ảnh khi giá trị rỗng. Không dùng đường dẫn `C:/...` làm URL trên trình duyệt. Trường đường dẫn nguồn vẫn được bảo toàn trong DB.

| Nhóm nguồn | Category mới | Số lượng |
|---|---|---:|
| Cinematic & Film | `cinematic-film` | 10 |
| 2D Animation & Illustration | `animation-2d` | 10 |
| Nature & Landscape | `nature-landscape` | 10 |
| Surrealism & Artistic | `surreal-artistic` | 6 |
| 3D Animation & Fantasy | `animation-3d` | 4 |
| Modern Digital & Futuristic | `digital-futuristic` | 4 |
| Retro & Nostalgic | `retro-nostalgic` | 2 |
| Dark & Experimental | `dark-experimental` | 4 |

Ba category cũ vẫn giữ nguyên; không phân loại lại dữ liệu cũ.

### 3.3. Model mood và preset phối hợp

**`StudioVisualMood`, bảng `studio_visual_moods`:** ID/slug, sourceKey/sourceId, name, groupName, descriptionVi, keywordsEn, pacing, musicDirection, suitableFor, moodPromptEn, sourceImagePath, metadata/rawSource, isActive, version, createdAt/updatedAt. Chuỗi dùng Text, danh sách chuẩn hóa dùng Json theo convention hiện tại; timestamp dùng timestamptz. Giữ nguyên prompt nguồn.

**`StudioVisualCombinationPreset`, bảng `studio_visual_combination_presets`:** ID/slug, sourceKey/sourceId, name, styleId, moodId, descriptionVi, suitableFor, paletteDescription, lighting, cameraMotion, texture, pacing, musicDirection, promptEn, negativePromptEn, recommendedShotSeconds, recommendedVideoSeconds, aspectRatios, sourceImagePath, metadata/rawSource, isActive, version, createdAt/updatedAt.

- `styleId` FK tới `StudioStylePreset`, `moodId` FK tới `StudioVisualMood`; index cả hai FK; `onDelete: Restrict` bảo vệ tổ hợp.
- Lưu riêng các trường của tổ hợp, kể cả khi trùng nội dung style/mood; không làm mất override của preset nguồn.
- `style_name`/`mood_name` nguồn giữ trong rawSource và kiểm đối chiếu với bản ghi tham chiếu khi nhập.
- Khoảng thời lượng giữ chuỗi nguồn; không coi là khả năng sinh clip của provider.
- Chưa thêm moodId/presetId vào video/cảnh trong đợt nhập; việc điều khiển nhạc, dựng và pipeline bằng mood/preset là tính năng tiếp theo. Dữ liệu 40 mood và 15 preset vẫn phải được nhập đủ trong đợt này.

## 4. Các bước thực hiện

### Bước 1 — Tiền kiểm và manifest

- [ ] Ghi nhận baseline DB: ID, số lượng, hash nội dung 18 style và liên kết video/cảnh; backup metadata vào thư mục local ngoài git/public, không log credentials.
- [ ] Đọc duy nhất `styles.json`, `moods.json`, `presets.json`; xử lý BOM nếu có. CSV dùng để đối chiếu khi cần.
- [ ] Kiểm đủ 50/40/15, các ID mong đợi, trường bắt buộc, unique ID, tham chiếu và tên style/mood trong preset.
- [ ] Kiểm `image_path` là đường dẫn tương đối trong gốc nguồn, không `..`, không URL; không mở file ảnh.
- [ ] Tạo manifest văn bản có checksum JSON, mapping ID/slug, danh sách toàn bộ 105 bản ghi và báo cáo trùng tên. Trùng tên là thông tin, không phải lý do bỏ qua.
- [ ] Kiểm trạng thái migration và thay đổi đang có của phiên khác, tránh ghi đè schema hoặc sửa migration ngoài phạm vi.

### Bước 2 — Migration cộng thêm

- [ ] Thêm hai model mới và các relation ngược tương ứng; tận dụng metadata của style hiện tại để không đổi dữ liệu cũ.
- [ ] Tạo migration chỉ cộng thêm, index/unique/FK rõ ràng. Không drop/reset/truncate và không đổi unique slug cũ.
- [ ] Generate Prisma Client với môi trường Node 22 của dự án.
- [ ] Chạy migration trước trên `personal_workspace_test`. Nếu history vẫn bị lỗi P3009 như memory ghi nhận, xác minh nguyên nhân, báo blocker; không reset hoặc sửa migration history ngoài phạm vi.

### Bước 3 — Bộ nhập chạy lại an toàn

- [ ] Tạo `app/scripts/import-visual-library.ts` và logic dùng chung trong `app/src/modules/studio/visual-library/`; import trực tiếp từng file, không barrel.
- [ ] Lệnh đề xuất: `npm run studio:import-visual-library -- --source <folder> --dry-run`; chỉ ghi khi có `--apply`. Source là tham số, không hardcode Downloads vào runtime app.
- [ ] Dry-run chỉ đọc DB/JSON; báo đầy đủ create/unchanged/conflict cho từng loại và số dự kiến 50/40/15.
- [ ] Nếu ID/slug đã tồn tại nhưng không thuộc đúng nguồn, báo conflict và dừng; không tự gộp hoặc bỏ qua.
- [ ] Nếu đã nhập và checksum giống: unchanged. Nếu nguồn thay đổi hoặc bản ghi DB đã sửa: báo conflict, không tự cập nhật trong lệnh nhập lần này.
- [ ] Recheck mọi conflict và số lượng bên trong transaction; nhập đủ style → mood → preset trong một transaction. Lỗi ở bất kỳ mục nào rollback toàn bộ dữ liệu của lần chạy.
- [ ] Dùng unique constraint và transaction isolation phù hợp để hai lệnh đồng thời không tạo bản sao hoặc ghi đè; lệnh thất bại báo rõ và không tự thử ghi mù.
- [ ] Lưu report với source checksum, ID đã tạo, số lượng, thời gian, kết quả; chỉ ghi các trường thuộc thư viện.

### Bước 4 — Cho đủ style xuất hiện trong app

- [ ] Thay danh sách category đóng bằng nhóm từ dữ liệu, có nhãn cho cả nhóm cũ và mới, fallback cho category chưa biết.
- [ ] Hiển thị đủ 68 style theo baseline; style cùng tên có nhãn nguồn để phân biệt.
- [ ] Truyền paletteDescription để hiển thị văn bản khi không có swatch hợp lệ; preview rỗng có placeholder, không tạo request ảnh lỗi.
- [ ] Giữ hành vi chọn style cho video/cảnh và kế thừa style hiện có. Không thay prompt của style cũ.
- [ ] Không ghép toàn bộ prompt preset video vào prompt tạo ảnh; pipeline hiện tại dùng trực tiếp style mới qua masterPrompt như trước.

### Bước 5 — Kiểm chứng và nhập local

- [ ] Unit test cho validation, mapping đủ trường, namespace, tên trùng, palette, đường dẫn và dry-run không ghi DB.
- [ ] Integration test trên `personal_workspace_test`: đủ 50/40/15; giữ nguyên fixture style/video/cảnh cũ; lần hai tạo 0; nguồn đổi báo conflict; lỗi giữa batch rollback; chạy đồng thời không nhân đôi.
- [ ] Test bộ chọn đủ category/style, nhãn tên trùng và fallback preview/màu; dùng fixture văn bản, không cần tải hay đọc ảnh.
- [ ] Chạy test liên quan và typecheck trong lúc làm; lint, toàn bộ test và build một lần trước bàn giao. Ghi rõ integration test bị skip/block nếu có, không coi là đã pass.
- [ ] Chạy dry-run trên local DB sau khi test đạt; kiểm baseline còn khớp; áp dụng migration cộng thêm và import khi triển khai theo kế hoạch đã được yêu cầu thực hiện.
- [ ] Đối soát đủ 50 source style, 40 mood, 15 preset và 15 cặp FK chính xác; toàn bộ rawSource khớp nguồn.
- [ ] Kiểm lại hash dữ liệu cũ và mọi liên kết video/cảnh; chạy dry-run lần nữa phải unchanged toàn bộ 105 bản ghi.
- [ ] Cập nhật `design-architecture.md` về model đã triển khai, `design-system.md` về nhóm/fallback đã triển khai, runbook local và context; chạy `./tools/graphify.ps1 update .` sau thay đổi code.

## 5. Phạm vi ảnh và khả năng phục hồi

- Đợt này không đọc/copy ảnh, không đưa binary vào DB/git. Nhập đủ đường dẫn tham chiếu ảnh của 105 bản ghi. `catalog_overview.png` là tài liệu preview của gói, không phải style thứ 51.
- Nếu sau này cần ảnh hiển thị, thực hiện bước chuyển file sang storage riêng; bảo toàn đường dẫn gốc và mapping URL. Bước đó không được dùng làm điều kiện cắt giảm dữ liệu nhập hiện tại.
- Backup/report trước nhập nằm ngoài git và public. Khi có lỗi trong transaction, rollback tự động, không xóa dữ liệu cũ.
- Sau khi đã commit transaction, mặc định phục hồi bằng vô hiệu hóa các bản ghi của đúng batch nếu cần. Xóa bản ghi/bảng hoặc rollback migration có dữ liệu là tác vụ riêng cần chỉ đạo, không nằm trong importer.

## 6. Tiêu chí hoàn thành

- [ ] Đủ 50 style mới, 40 mood, 15 preset; dự kiến tổng style 68 với baseline 18. Không gộp ba tên trùng.
- [ ] Bảo toàn mọi trường nguồn; quan hệ preset chính xác; chạy lại không thêm bản sao hoặc ghi đè.
- [ ] Style cũ và các video/cảnh tham chiếu không thay đổi; toàn bộ style mới hiển thị và chọn được.
- [ ] Không mở hoặc phân tích ảnh; đường dẫn ảnh nguồn được lưu đủ, trạng thái chưa chuyển storage rõ ràng.
- [ ] Có migration, importer, test và báo cáo đối soát; mọi kiểm tra chưa chạy được phải được ghi rõ.

## 7. Theo dõi thực hiện

| Bước | Trạng thái | Ngày | Ghi chú người dùng |
|---|---|---|---|
| Tiền kiểm và manifest | Chưa làm | | |
| Migration cộng thêm | Chưa làm | | |
| Importer và kiểm thử | Chưa làm | | |
| Bộ chọn đủ style | Chưa làm | | |
| Import local và đối soát | Chưa làm | | |
