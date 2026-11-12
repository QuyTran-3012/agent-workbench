# Thiết kế: pipeline AI / Muse trên web (YouTube Studio)

Ngày: 2026-11-09. Trạng thái: phần 1 đã triển khai (2026-11-10) theo `../plans/2026-11-09-youtube-studio-muse-part-1-script.md`; mục 5.3, 8, 9.1, 9.2 (Muse, ghép, render) chưa có plan.

Nguồn: các quyết định trong `personal-workspace/docs/youtube-studio/youtube-studio-muse-config.md` (file bàn, có nhật ký) và `personal-workspace/docs/youtube-studio/youtube-studio-platform-plan.md`. Code lab đọc ngày 2026-11-09: `youtube-channel/remotion/pipeline/ai-muse/muse_video.py`, `script/example-morning.json`, `src/videos/ai/hide-and-seek-by-log/Composition.tsx`.

Quy ước: "người dùng chốt" là điều người dùng đã nói; "Claude tự quyết" là lựa chọn của Claude, người dùng sửa được; "để builder" là chi tiết builder tự chọn.

## 1. Mục đích

Người dùng đang làm video hoạt hình ngắn bằng tay ở lab `youtube-channel/remotion`: viết file JSON cảnh, chạy `muse_video.py` để Muse (muse.ai của Meta, không có API) tạo từng clip khoảng 10 giây, rồi viết riêng một composition Remotion cho mỗi video để ghép clip và phụ đề. Mỗi video phải sửa code.

Mục tiêu: làm trọn một video từ web Personal Workspace, không sửa file code: viết ý tưởng → AI viết kịch bản → duyệt và sửa cảnh → Muse tạo clip → sửa và ghép trên Remotion Player → render video cuối → tải về.

## 2. Mục tiêu, ngoài phạm vi, điều cấm

**Mục tiêu**

- Bước đầu tiên khi tạo video là chọn loại pipeline; chỉ AI / Muse bấm được.
- Mỗi tài khoản web có cấu hình riêng: API key AI, nhiều tài khoản Muse, thư viện nhân vật/bối cảnh, mặc định.
- Worker chạy Muse trong nền, tự xoay tài khoản Muse khi lỗi, ghi log và thời gian từng clip.
- Màn hình ghép video có 6 thao tác sửa clip, phụ đề, nhạc nền, xem ngay trên Remotion Player; bản cuối do Remotion render.

**Ngoài phạm vi lần này**

- Ba pipeline Vietsub, Tin tức, Blender (chỉ hiện mờ "sắp có").
- Truy cập từ xa, chạy 24/7, máy chủ riêng: tạm chạy trên máy hiện tại, người dùng ngồi tại máy khi đăng nhập Muse.
- Giọng đọc AI, Gemini tạo ảnh, ngân sách/giới hạn chi phí, thời hạn lưu và backup: người dùng sẽ xem sau trong platform plan.
- Workspace/nhiều thành viên cùng một video.

**Điều cấm (thất bại dù chạy được)**

- Upload, đăng, lên lịch đăng hay bình luận YouTube thay người dùng. Người dùng tự tải video về.
- Web nhận lệnh shell, filter FFmpeg, đường dẫn hay code tùy ý.
- API key, cookie hay profile Muse lộ ra: trong Git, manifest, props của Player, log, response API hoặc cho người dùng khác.
- Gửi Muse khi người dùng chưa duyệt kịch bản.
- Cắt đè hay xóa clip gốc khi sửa hoặc tạo lại.

## 3. Ràng buộc

- Web: `personal-workspace/app` (Next.js 16, React 19, TypeScript, Better Auth, Prisma 7.10.1, PostgreSQL 17 local, Node 22). Module nghiệp vụ ở `src/modules/<tên>/`, hạ tầng ở `src/server/`, không tạo `index.ts` gom export. Kiểm quyền ở server page/action. UI vi/en, sáng/tối, theo `personal-workspace/design-system.md`; kiểm tra bằng Playwright desktop + mobile, sáng + tối.
- Quyền module: theo `src/modules/access/`, YouTube là module admin cấp. Dữ liệu Muse của mỗi người chỉ người đó thấy.
- `youtube-channel` là lab (người dùng chốt). Code chạy thật nằm trong `personal-workspace`; phần đã ổn ở lab thì **chép** sang, không import chéo, không sửa lab.
- File nặng và bí mật ở ngoài Git, dưới `D:\claude-storage-local\` (cạnh repo); đường dẫn tính từ vị trí repo.
- Tên file/thư mục tiếng Anh kebab-case.
- Muse: điều khiển giao diện web bằng Playwright, Chrome persistent profile. Một profile chỉ một Chrome mở tại một thời điểm. Muse luôn trả clip khoảng 10 giây; gặp "Delivery not confirmed" thì phải dừng (dấu hiệu bị hạn chế).
- Remotion: Player trên web và renderer trong worker phải dùng **cùng** code composition và cùng phiên bản gói Remotion.

## 4. Luồng người dùng

1. **Tạo video mới** → chọn loại pipeline (AI / Muse; ba loại khác mờ, "sắp có"). Loại gắn với video, không đổi sau khi tạo (Claude tự quyết).
2. **Thông tin video**: tên tự đặt, ý tưởng, phong cách chung, tỷ lệ khung, ngôn ngữ thoại, tài khoản Muse.
3. **AI viết kịch bản** (job nền) → video sang trạng thái **chờ duyệt**.
4. **Duyệt cảnh**: sửa thứ tự (kéo thả), hành động, nhân vật/bối cảnh, lời thoại; xem prompt cuối (chỉ đọc). Bấm "Gửi Muse". Không có chế độ tự gửi.
5. **Tạo clip** (job nền): từng cảnh có trạng thái, thời gian tạo, log chuyển tài khoản. Tạo lại một cảnh giữ bản cũ; mỗi cảnh chọn một bản (mặc định bản mới nhất, Claude tự quyết).
6. **Ghép**: Remotion Player + 6 thao tác (mục 8), phụ đề, nhạc nền. Lưu thành thông số.
7. **Render** (job nền) → xem video đã render trong tab "Video đã render" → tải về.

Trạng thái video (Claude tự quyết, builder có thể đổi tên): `draft` → `writing_script` → `awaiting_review` → `generating_clips` → `editing` → `rendering` → `rendered`; kèm `failed` theo từng job, không làm mất dữ liệu đã có. Sửa cảnh sau khi đã có clip vẫn được; chỉ cảnh bị sửa cần tạo lại.

## 5. Cài đặt theo tài khoản web

### 5.1 AI viết kịch bản (người dùng chốt)

- Ba ô: **base URL**, **model**, **API key**. Người dùng đang dùng `https://api.shopaikey.com/v1`, model `gpt-5`.
- Gọi chuẩn OpenAI: `POST <base URL>/chat/completions`, header `Authorization: Bearer <key>`, body `model` + `messages`. Theo tài liệu shopaikey (đọc 2026-11-09): có stream, tool calling, ảnh đầu vào `image_url` (nhận data URL base64); **không nói gì về `response_format`/JSON schema**. Ví dụ trên trang dùng `gpt-5-mini`.
- Nút "Kiểm tra kết nối": gọi `GET <base URL>/models` hoặc một câu ngắn, báo model có tồn tại không (Claude tự quyết).
- Key lưu mã hóa ở database bằng một khóa riêng trong biến môi trường (không dùng `BETTER_AUTH_SECRET`); web chỉ hiện 4 ký tự cuối; chỉ worker giải mã khi gọi. Không trả key qua API, không ghi log.

### 5.2 Mặc định

- Ngôn ngữ thoại: select vi / en, chọn sẵn khi tạo video, đổi được ở từng video (người dùng chốt).
- Thời gian chờ tối đa mỗi clip: mặc định **3 phút** (người dùng chốt). Là mức trần: clip xong lúc nào lấy ngay (kiểm tra mỗi 5 giây). Quá giờ thì tải lại trang, gửi lại, tối đa 3 lần. Người dùng chưa biết Muse thường mất bao lâu, nên worker ghi thời gian từng clip để xem lại mức này.
- Tài khoản Muse mặc định (người dùng chốt).

### 5.3 Tài khoản Muse (người dùng chốt)

- Danh sách nhiều tài khoản Muse, mỗi cái có tên gợi nhớ.
- **Thêm / đăng nhập lại**: worker mở cửa sổ Chrome thật trên máy chạy worker với profile riêng; người dùng đăng nhập Meta; đóng cửa sổ là lưu phiên. Web hiện "đang chờ đăng nhập trên máy chủ".
- **Trạng thái phiên**: đã đăng nhập / hết phiên / chưa kiểm tra + thời điểm kiểm tra. Nút "Kiểm tra" mở Chrome ẩn xem còn đăng nhập không.
- **Xóa**: có xác nhận, xóa luôn thư mục profile. Không cho xóa khi profile đang bị một job dùng.
- Profile ở `D:\claude-storage-local\muse-profiles\<user-id>\<muse-account-id>\` (Claude tự quyết). Không lưu mật khẩu Meta; không cho xem hay tải profile qua web.
- Khóa profile: một profile chỉ một job/phiên đăng nhập tại một thời điểm.

## 6. Thư viện nhân vật và bối cảnh (người dùng chốt)

- Hai danh sách: Nhân vật, Bối cảnh. Mỗi mục: tên, mô tả, ảnh mẫu (tùy chọn). Thêm/sửa/xóa.
- Danh sách có ảnh thu nhỏ, tên, đầu mô tả, số video đang dùng; bấm vào xem đủ và sửa. Chặn xóa khi còn video dùng.
- Lần đầu: nhập sẵn nhân vật/bối cảnh từ lab vào thư viện của người dùng (chép file, lab giữ nguyên). Lab có `characters/<id>.txt` + ảnh cùng tên (7 nhân vật có ảnh) và `scenes/<id>.txt`. Cách nhập (script một lần hay nút trên web) để builder; chỉ người dùng hiện tại được nhập, không nhập cho mọi tài khoản.
- Ảnh upload: kiểm loại (png/jpeg/webp), dung lượng, lưu ngoài Git theo asset ID, phục vụ qua route có kiểm quyền.

## 7. Video và cảnh

### 7.1 Mỗi video

| Trường | Quy tắc |
|---|---|
| Tên | Tự đặt `video-muse-ai-{index}`, index là số kế tiếp trong tài khoản, không trùng (unique theo user). Không cho đổi tên lần này (Claude tự quyết) |
| Ý tưởng | Người dùng viết tự do; là đầu vào cho AI |
| Phong cách chung | Một ô nhập, áp cho mọi cảnh (ví dụ "hoạt hình 3D, màu ấm") |
| Tỷ lệ khung | Chọn cho từng video: 16:9 hoặc 9:16 |
| Ngôn ngữ thoại | vi / en |
| Tài khoản Muse | Select một tài khoản; mặc định là tài khoản mặc định |

### 7.2 AI viết kịch bản

- Prompt gửi AI gồm: ý tưởng, phong cách, ngôn ngữ, danh sách nhân vật/bối cảnh trong thư viện (id, tên, mô tả). AI trả JSON theo cấu trúc cảnh dưới; chỉ được dùng id có trong thư viện.
- Vì shopaikey không cam kết JSON schema: adapter tự parse và validate (ví dụ bằng zod). Sai cấu trúc thì thử lại tối đa 1 lần (Claude tự quyết) rồi báo lỗi; không lưu nửa vời. Id lạ thì bỏ và báo cho người dùng ở màn hình duyệt.
- Ghi lại số token (nếu response có `usage`) cho mỗi lần gọi, để sau này tính chi phí.

### 7.3 Mỗi cảnh

Cấu trúc theo JSON của lab, đổi tên trường sang tiếng Anh trong code (để builder):

- thứ tự; hành động (câu chính gửi Muse); nhân vật (nhiều id); bối cảnh (một id); lời thoại 1–2 câu ngắn, mỗi câu có người nói, chữ theo ngôn ngữ của video và **mốc giây bắt đầu – kết thúc** trong clip khoảng 10 giây (người dùng chốt: ở bước kịch bản, mỗi cảnh phải có thoại theo từng giây để sau ghép lại). AI viết sẵn mốc giây, người dùng sửa ở màn hình duyệt. Mốc giây được validate: trong 0–10 giây, bắt đầu < kết thúc, các câu không chồng nhau.
- `thoi_luong` và `noi_tiep` của lab **không** đưa lên web: Muse luôn trả khoảng 10 giây; muốn ngắn hơn thì cắt ở bước ghép.
- **Prompt cuối**: server ghép từ phong cách + mô tả nhân vật/bối cảnh + hành động + lời thoại, đúng cách `muse_video.py` đang ghép (chép logic sang, có test). Màn hình duyệt hiện đúng chuỗi sẽ gửi.
- **Hướng khung** (Claude tự quyết, sau builder check): Muse chọn ngang/dọc theo prompt (lab đã thấy khi ghi "dọc 9:16"). Server tự thêm một câu hướng khung theo tỷ lệ của video vào prompt; câu này hiện trong prompt cuối. Clip về sai hướng thì vẫn nhận, đánh dấu cảnh báo ở cảnh đó để người dùng tạo lại hoặc chỉnh khung; không tính là lỗi để xoay tài khoản.
- **Phiên bản clip**: mỗi lần tạo cho một cảnh là một bản mới (không ghi đè file). Cảnh có một "bản được chọn"; mặc định bản mới nhất thành công.

## 8. Ghép video (Remotion)

Một composition mẫu chung (thay cho composition viết tay từng video), nhận props đã validate. Player trên web và render trong worker dùng cùng composition này.

Sáu thao tác sửa từng clip (người dùng chốt tạm):

| Thao tác | Thông số |
|---|---|
| Cắt đầu / cuối | từ giây – đến giây, trong độ dài thật của clip |
| Âm lượng | 0–100%, nút tắt tiếng |
| Khung hình | phóng to, dịch khung (x, y) |
| Phụ đề | danh sách câu: chữ + mốc bắt đầu/kết thúc |
| Chuyển cảnh | cắt thẳng hoặc hòa mờ + độ dài |
| Tốc độ | nhanh/chậm; giới hạn trong khoảng builder chọn (ví dụ 0,5×–2×) |

Toàn video:

- **Kiểu phụ đề**: ô chọn font (danh sách font đã cài, mặc định Be Vietnam Pro), cỡ, màu, nền, vị trí.
- **Nhạc nền**: chọn một file nhạc đã upload, âm lượng riêng.
- **Tỷ lệ khung**: 16:9 → 1280×720 như lab; 9:16 → 720×1280 (Claude tự quyết). FPS 30 như lab.
- Phụ đề tạo sẵn từ lời thoại và mốc giây của kịch bản, rồi tự dời theo cắt đầu/cuối và tốc độ của clip; người dùng sửa chữ và mốc giờ ở bước ghép. Dữ liệu thoại theo giây giữ nguyên để sau này thêm track giọng cho từng câu (Claude tự quyết, theo câu trả lời của người dùng).

Thông số lưu ở database theo revision; sửa tạo revision mới, render luôn tham chiếu một revision cụ thể. Clip gốc không bị đụng. Web không có ô lệnh FFmpeg; FFmpeg (nếu cần) chỉ chạy trong worker với tham số cố định.

Xem trước: hai tab "Bản dựng" (Player) và "Video đã render", theo `personal-workspace/docs/youtube-studio/youtube-studio-platform-plan.md` mục 11. File clip phục vụ qua route có kiểm quyền, hỗ trợ tua (HTTP Range).

## 9. Worker và job

- Web chỉ ghi job vào database; tác vụ dài không chạy trong request web.
- Một worker tin cậy chạy trên máy hiện tại. Loại job: `ai_script`, `muse_login`, `muse_check`, `muse_clips` (một video, nhiều cảnh), `render`.
- Hai làn chạy song song (Claude tự quyết, sau builder check): làn đăng nhập (`muse_login`, `muse_check`) và làn chính (các job còn lại, tuần tự). Hai làn chỉ chặn nhau qua khóa profile, nên một cửa sổ đăng nhập đang mở không làm kẹt render hay AI. Cửa sổ đăng nhập tự đóng sau 10 phút nếu người dùng không đóng, rồi kiểm tra phiên.
- Nhận job nguyên tử (ví dụ `UPDATE ... WHERE status='queued' ... RETURNING` hoặc `FOR UPDATE SKIP LOCKED`), heartbeat, job treo quá hạn thì trả về hàng đợi hoặc báo lỗi; khởi động lại worker không chạy trùng.
- Hủy job: người dùng bấm hủy, worker dừng ở mốc an toàn (giữa hai cảnh), đóng Chrome.
- Log tóm tắt theo job hiện trên web; không có key, cookie, đường dẫn profile.

### 9.1 Job tạo clip Muse

Chép và chỉnh logic từ `muse_video.py`:

- Mở Chrome persistent profile của tài khoản Muse đang dùng; khóa profile.
- Đính kèm ảnh mẫu nhân vật/bối cảnh ở cảnh đầu tiên của mỗi phiên chat (mỗi lần đổi tài khoản là chat mới, phải đính kèm lại).
- Giữ các mốc của lab trong code, không đưa lên web: poll 5 giây, chờ đầu 15 giây, giữa hai cảnh 30 giây, bỏ cuộc khi không có gì 90 giây, gửi lại tối đa 3 lần, selector giao diện Muse.
- Chỉ chạy các cảnh chưa có bản được chọn hoặc người dùng bấm tạo lại.
- Ghi thời gian tạo của từng clip.
- **Xoay tài khoản** (người dùng chốt): khi tài khoản đang dùng lỗi (hết lượt, hết phiên, bị chặn), tự chuyển sang tài khoản kế tiếp; hết tài khoản thì dừng hẳn job. Cảnh lỗi gửi lại bằng tài khoản mới; cảnh xong giữ nguyên. Thứ tự: tài khoản đã chọn, rồi các tài khoản còn lại theo thứ tự danh sách; tài khoản đã lỗi không dùng lại trong cùng job; ghi log mỗi lần chuyển (tài khoản, lý do); lỗi hết phiên thì đánh dấu "hết phiên" (Claude tự quyết).
- **"Delivery not confirmed"** (người dùng chốt): dừng hẳn job như lab, không tự chuyển tài khoản. Tài khoản đó được đánh dấu "bị hạn chế". Người dùng chạy lại sau với cùng tài khoản; nếu vẫn không được thì người dùng tự chọn tài khoản khác cho video rồi chạy tiếp (các cảnh đã xong giữ nguyên).
- **Cảnh gửi 3 lần không ra video** (người dùng chốt): không chuyển tài khoản. Cảnh được đánh dấu "cần sửa", job chạy tiếp các cảnh còn lại; người dùng viết lại hành động rồi tạo lại cảnh đó. Lý do: theo `youtube-channel/memory.md` lỗi này thường do prompt.

### 9.2 Job render

- Đọc revision, kiểm tra mọi clip được chọn còn tồn tại, render bằng renderer Remotion với cùng composition, ghi file ra kho ngoài Git theo video/revision, không ghi đè bản render cũ.

## 10. Lưu trữ

Ngoài Git, dưới `D:\claude-storage-local\` (Claude tự quyết tên thư mục, builder có thể đổi):

- `muse-profiles/<user-id>/<muse-account-id>/`
- `studio/<user-id>/library/` (ảnh nhân vật/bối cảnh, nhạc)
- `studio/<user-id>/videos/<video-id>/clips/<scene-id>/<version>.mp4`
- `studio/<user-id>/videos/<video-id>/renders/<revision>.mp4`

Database chỉ giữ metadata và asset ID; đường dẫn thật không lộ ra web.

## 11. Để builder quyết

- Schema Prisma cụ thể, tên bảng/trường, cách lưu revision (bảng riêng hay JSON có version).
- Worker viết bằng Node/TypeScript (Playwright Node) hay Python (chép gần nguyên `muse_video.py`); cách worker đọc database và gọi renderer.
- Vị trí composition đã chốt ngày 2026-11-11: `personal-workspace/remotion/`, cùng cấp `app/` và `crawlers/`; cách chia sẻ cho Player và worker (cùng package, khóa phiên bản) còn để builder quyết. Chưa di chuyển lab cũ.
- Thư viện kéo thả, component UI (theo shadcn base-nova và design-system).
- Thư viện mã hóa key (ví dụ AES-256-GCM của Node `crypto`).
- Cách web nhận cập nhật tiến độ (poll vài giây là đủ).

## 12. Câu hỏi còn mở

Ba câu sau builder check đã được người dùng trả lời ngày 2026-11-09 (mục 7.3 và 9.1). Còn một điểm phải xem trên Muse thật:

- Muse hiện gì khi tài khoản hết lượt hoặc bị chặn: chưa có mẫu, lab chỉ nhận ra "Delivery not confirmed" và "3 lần không ra video". Builder chụp màn hình thật khi gặp; trước đó chỉ hai dấu hiệu này kích hoạt xử lý lỗi, còn "hết phiên" nhận ra qua bước kiểm tra đăng nhập.
- Muse có đọc thoại trong clip không: nếu không, bản đầu chỉ có phụ đề; dữ liệu thoại theo giây đã sẵn cho track giọng sau này.

## 13. Nghiệm thu

- Từ một tài khoản web mới được cấp module YouTube: thêm API key, thêm hai tài khoản Muse, nhập thư viện từ lab, tạo một video 16:9 và một video 9:16 đến bước render, không sửa file code nào.
- Kịch bản AI trả sai JSON thì báo lỗi rõ, không lưu nửa vời.
- Đặt tài khoản Muse đầu tiên hết phiên: job tự chuyển sang tài khoản thứ hai, log ghi lý do; cả hai lỗi thì job dừng hẳn.
- Tạo lại một cảnh: bản cũ còn, chọn được bản nào để ghép.
- Player và video render khớp nhau (cắt, tốc độ, phụ đề, chuyển cảnh, nhạc).
- Người dùng khác không thấy được video, thư viện, tài khoản Muse, file hay key của người kia (test tích hợp trên `personal_workspace_test`).
- Key không xuất hiện trong response API, props Player, log hay Git.
- typecheck, lint, build, test pass; ảnh Playwright desktop/mobile, sáng/tối.
