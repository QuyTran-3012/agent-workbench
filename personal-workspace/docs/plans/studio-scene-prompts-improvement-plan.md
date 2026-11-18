# Kế hoạch cải thiện prompt kịch bản và từng cảnh Studio

Kế hoạch bổ sung từ lỗi thực tế video 107/108: [studio-muse-follow-up-fixes-plan.md](studio-muse-follow-up-fixes-plan.md). Bao gồm lời dẫn mặc định trong JSON, tách cách phát giọng, mâu thuẫn âm thanh, overlay hậu kỳ, đầu cảnh, kiểm tra TTS, mô tả generation tiếng Anh và upload PNG bị nhận thành BIN. Đọc cùng kế hoạch này; không đánh dấu hoàn tất các mục mới chỉ vì giai đoạn A đã sửa builder.

Ngày: 2026-11-16 (Asia/Saigon). Trạng thái: đề xuất; mới lập kế hoạch, chưa triển khai.

Cập nhật 2026-11-17: đã xem trực tiếp New của hai pipeline, Detail Muse, Detail Philosophy chưa có media và một video Philosophy có ảnh/audio/lịch sử/render; đối chiếu code form, action, worker, builder, timing và dữ liệu view. Chưa chạy tạo media hoặc sửa dữ liệu nghiệp vụ. Thứ tự ưu tiên bên dưới thay thế thứ tự migration-trước của bản kế hoạch ban đầu.

Cập nhật 2026-11-17 (lần 2): đối chiếu lại toàn bộ phát hiện với code, gồm cả thay đổi chưa commit; các dòng P0/P1 cũ đúng với code. Bổ sung các dòng đánh dấu "(bổ sung)" trong bảng phát hiện và các mục liên quan bên dưới. Chỉ đọc code, chưa chạy app hoặc test.

Cập nhật triển khai 2026-11-17: giai đoạn A/B/C của bản kế hoạch người dùng cung cấp đã được triển khai và kiểm bằng test. Hai prompt DB local đã cập nhật có kiểm nội dung cũ, sao lưu ngoài git; lịch sử ảnh/clip và continue/cut đã có migration cộng thêm. Xem [biên bản kiểm chứng](../youtube-studio/studio-scene-prompts-verification.md) cho kết quả và giới hạn: full test/build còn lỗi AI Office ngoài phạm vi; chưa kiểm bấm/copy trực tiếp hoặc chất lượng media thật. Các ghi chú “chưa triển khai/chờ duyệt” bên dưới là mốc lịch sử trước lần cập nhật này; bảng Theo dõi giữ nguyên để người dùng cập nhật.

## Mục tiêu

Prompt viết kịch bản tạo dữ liệu phù hợp sản xuất; prompt từng cảnh giữ đủ thông tin; trang chi tiết phân biệt bản xem trước với prompt thực tế đã tạo ảnh/clip. Các mục bên dưới là thay đổi đề xuất, không phải tính năng đã có.

## Kết quả rà soát luồng New/Detail ngày 2026-11-17

### Luồng hiện có cần giữ

| Giai đoạn | Muse | Philosophy |
|---|---|---|
| New | Idea/script, thời lượng tùy chọn, style/mood, tỷ lệ, ngôn ngữ, thư viện nhân vật/bối cảnh, tài khoản Muse; xem/sửa prompt | Idea/script, tỷ lệ, ngôn ngữ, giọng tùy chọn; xem/sửa prompt. Không có picker style, nhân vật hoặc mục tiêu thời lượng |
| Submit | Lưu video, đưa prompt form vào payload job, queue ai_script, chuyển Detail | Lưu video, queue philo_script; chỉ đưa prompt vào payload nếu là bản sửa tay. Bản tự động được worker dựng lại từ DB |
| Sinh scene | Worker nhận JSON Muse, lưu action/slug/duration/dialogue/continuity, về awaiting_review | Worker nhận JSON Philosophy gồm narration/visual/quotes/motion và metadata caption/nhạc, về editing |
| Detail | Chỉnh/lưu cả bộ scene, gán cast/setting, xem prompt, chọn phiên bản clip, gửi Muse các scene thiếu hoặc lỗi thời, tùy chọn âm thanh/phụ đề, preview/render | Chọn style ảnh chung hoặc từng scene, layout, giọng/tốc độ; sửa/lưu riêng từng scene; tạo ảnh hoặc upload, TTS, lịch sử ảnh, nhạc/outro/caption, preview/render |
| Thời lượng thực | Scene có duration yêu cầu; render còn đo thời lượng file clip thật | sceneFrames dùng audioDurationMs + lead + tail; tổng còn tính fade và outro. Cột duration mặc định trong DB không quyết định thời lượng video triết lý |

### Các phát hiện ưu tiên và hướng sửa

| Mức | Phát hiện có căn cứ trong code | Hướng phù hợp |
|---|---|---|
| P0 | New dùng chung customPrompt/customBasis; changePipeline chỉ đổi pipeline/tỷ lệ; promptStale chỉ cảnh báo, submit vẫn gửi bản cũ | Giữ draft prompt theo từng pipeline; khi đổi input làm bản sửa tay lỗi thời, cho xem lại/giữ bản đã rà hoặc dựng lại trước submit. Không mang JSON Muse sang job Philosophy |
| P0 | Muse lần New gửi prompt form nhưng Rewrite không có payload prompt, rơi về buildScriptMessages viết tay trong ai-client.ts: khác DB, ngôn ngữ action, thời lượng và phạm vi thư viện | Một đường dựng prompt từ DB + dữ liệu được chọn cho New, preview, fallback và Rewrite; Rewrite dựng từ cấu hình video hiện tại, không dùng mù bản New cũ |
| P0 | Philosophy preview dựng trên form nhưng bản tự động không được đóng vào payload, worker đọc template DB lần nữa; custom prompt lại gửi thành một user message | Đóng băng request sinh scene tại submit cho cả hai pipeline; giữ nhất quán cách gửi nội dung/roles/schema giữa preview và execution. Không chỉ so chuỗi nếu role system/user khác nhau |
| P0 | Muse parse title/style nhưng script-job.ts không lưu hai giá trị này; builder scene chỉ lấy video.style. Khi để style trống và AI tự chọn style, chỉ dẫn chung có thể bị mất | Chốt rõ giá trị hiệu lực: cấu hình người dùng ưu tiên; style/title AI hợp lệ được lưu khi được phép. Giữ giới hạn field và kiểm tra đúng style được truyền xuống prompt từng scene |
| P1 | Philosophy image-stale.ts chỉ so styleId/imageStyleKey; sửa visual hoặc sửa nội dung preset giữ nguyên ID không được nhận diện | Dùng dấu vết đầu vào tạo ảnh (visual, preset/version hoặc prompt chuẩn hóa, tỷ lệ/layout liên quan); ảnh AI khác đầu vào hiện tại được đánh dấu cần tạo lại, ảnh upload giữ quy tắc riêng. Dùng dữ liệu prompt lịch sử ở giai đoạn B, tránh thêm hai cơ chế trùng nhau |
| P1 | Stage ready và player hiện dựa trên ảnh tồn tại + audio còn mới; imageStale chỉ phục vụ nút tạo lại ảnh | Khi thêm nhận diện ảnh cũ, đồng bộ stage/render validation/cảnh báo; không vừa báo cần tạo lại vừa gọi video sẵn sàng một cách mâu thuẫn. Hành vi chặn render hay cho phép dùng ảnh cũ phải được trình bày rõ |
| P1 | Muse bật CIT voice merge thì TTS ghép các câu thành một chuỗi; snapshot đặt audio vào start câu đầu, cue theo audio, không tái tạo toàn bộ khoảng nghỉ start/end của từng câu | Prompt thời gian cho Muse chỉ áp dụng lời Muse nói khi noVoice=false. Không quảng cáo sửa prompt sẽ sửa đồng bộ từng câu TTS; giữ quy trình merge hiện tại và kiểm tra độ dài audio so clip, tách nâng cấp timing TTS thành scope riêng |
| P1 | Philosophy visual ghép cùng preset sau khi sinh scene; UI mới và prompt helper còn nhắc AI Muse/thư viện hoặc sai quy tắc ngôn ngữ | Visual mô tả nội dung/bố cục cụ thể, preset quyết định thẩm mỹ tại Detail; chỉnh nhãn theo pipeline và giải thích đúng ngôn ngữ từng trường |
| P0 (bổ sung) | Backup `app/public/prompt/muse-script.md`, `philosophy-system.md` nằm trong thư mục Next phục vụ tĩnh; matcher `src/proxy.ts:17` bỏ qua mọi đường dẫn có dấu chấm, nên `/prompt/*.md` mở được không cần đăng nhập, kể cả từ LAN khi chạy cổng 3010. Thư mục đang untracked, sẽ vào git nếu commit | Chuyển backup ra khỏi `public/` và ra ngoài git (đúng yêu cầu "lưu bản khôi phục ngoài git" ở mục 1), xóa bản trong `public/`. Làm trước mọi việc khác |
| P1 (bổ sung) | Clip Muse lỗi thời được xác định bằng so chuỗi `samePromptIgnoringContinuity` (`prompt.ts:95`, dùng ở `clips.ts:29`, `muse/clips-job.ts:383,766`); regex bỏ continuity dựa vào thứ tự `Dialogue in \| Style: \| Vertical/Horizontal`. Thêm start/end thoại, continuity hiện tại hoặc lưu style AI ở giai đoạn A đều đổi chuỗi | Mọi clip đã tạo sẽ bị báo lỗi thời một lần và lệnh gửi scene lỗi thời sẽ tạo lại clip trên tài khoản Muse (tốn phí). Chốt trước: chấp nhận một lần và cảnh báo rõ trước khi gửi, hoặc so theo phiên bản builder. Cập nhật regex và thêm test khi đổi cấu trúc prompt |
| P1 (bổ sung) | Prompt kịch bản có năm bản: dòng DB, hằng số `SCRIPT_PROMPT_TEMPLATE` (`script-prompt.ts:7`) và `PHILO_SYSTEM_PROMPT` (`philosophy/prompt.ts:12`) làm tham số mặc định của builder, migration seed `20261116180000_seed_studio_script_prompts`, backup, và prompt viết tay `buildScriptMessages` trong `ai-client.ts` | Ghi rõ DB là nguồn chuẩn; hằng số trong code chỉ dùng cho test hoặc bỏ tham số mặc định để không có đường nào âm thầm dùng bản khác; khi cải thiện prompt chỉ cập nhật DB bằng script, không sửa migration đã chạy |
| P1 (bổ sung) | Ba quy tắc thời lượng cảnh Muse khác nhau: template DB số nguyên 8–15 giây (commit `ac74036` T1, có chủ đích), schema `SCENE_SECONDS_MIN/MAX` 5–15 mặc định `CLIP_SECONDS` 10, fallback `ai-client.ts` chỉ 5/10/15; `memory.md` (2026-11-10) vẫn ghi 5/10/15 | Xác minh adapter Muse nhận gì, chốt một tập giá trị cho template, schema và retry; sửa `memory.md` nếu ghi chú cũ sai |
| P1 (bổ sung) | Mẫu JSON của fallback `buildScriptMessages` không có `continuity`, `title`, `style`; Rewrite đi đường này nên scene tạo lại không có continuity để nối cảnh | Hệ quả cụ thể của P0 Rewrite; được giải quyết khi Rewrite dùng chung prompt DB. Test Rewrite phải kiểm tra continuity được lưu |
| P2 (bổ sung) | `saveScriptPromptAction` (`script-prompt-actions.ts`) không còn UI nào gọi vì Settings chỉ xem, nhưng vẫn là endpoint admin; `saveScriptPrompt` dùng `upsert` ghi đè, không kiểm tra bản cũ | Xóa action, hoặc giữ và thêm kiểm tra `updatedAt` để không ghi đè bản mới hơn |
| P2 (bổ sung) | `isImageStale` còn dùng ở `image-actions.ts:44` khi tạo ảnh hàng loạt, không chỉ ở nút tạo lại. Ảnh outro (`image-job.ts:33`) gọi `buildImagePrompt` không có `frameRatio` và không có lịch sử ảnh | Khi đổi logic ảnh cũ, kiểm tra lệnh tạo hàng loạt; nói rõ outro có nằm trong phạm vi mục 3–4 hay không |

Vị trí bằng chứng: `new-video-form.tsx`, `script-prompt-editor.tsx`, `video-actions.ts`, `scene-actions.ts`, `script-job.ts`, `ai-client.ts`, `philosophy/script-job.ts`, `philosophy/player-data.ts`, `philosophy/image-stale.ts`, `muse/voice-text.ts`, `snapshot.ts`, `remotion/philosophy-timing.ts` (đường dẫn tương đối dưới `app/src/components/studio/` hoặc `app/src/modules/studio/`).

### Chốt hướng theo pipeline

- Muse: duy trì việc chọn cast/setting/style từ New và duyệt scene tại Detail; sửa đường truyền prompt và style trước, sau đó bổ sung thời điểm thoại/trạng thái cuối bằng dữ liệu hiện có. Rewrite toàn bộ hiện bị chặn khi có clip, phải giữ ranh giới này trong thay đổi lần đầu.
- Philosophy: duy trì New gọn và chọn preset tại Detail; không ép thêm duration mỗi scene, transitionMode hoặc cast picker của Muse. Thời lượng theo audio thật; visual tự đủ thông tin và lặp mô tả nhận diện nếu có nhân vật lặp lại. Không yêu cầu người dùng phải tạo nhân vật cho video phong cảnh/ẩn dụ.
- Hiện AI sinh 4–12 scene Philosophy không đồng nghĩa giới hạn editor chỉ được 12 scene: Detail vẫn có thêm cảnh thủ công. Nếu mở rộng video dài, chốt lại giới hạn sinh scene riêng, không vô tình khóa editor theo schema đầu ra AI.
- Chưa thêm quy trình Character Bible hoặc ảnh tham chiếu bắt buộc vào cả hai pipeline. Đây là mở rộng sau khi đầu vào, UI và provider hỗ trợ được xác minh.
- Giai đoạn A ưu tiên sửa sai lệch hiện có với schema hiện tại; giai đoạn B mới thêm trường lưu request/prompt ảnh-clip và nhận diện ảnh cũ; giai đoạn C thêm lựa chọn continue/cut cho Muse. Các mục 1–6 dưới đây là phạm vi công việc tổng, thực hiện theo thứ tự giai đoạn này.

## Bằng chứng hiện trạng

- Hai prompt gốc nằm trong `studio_script_prompts`: `muse_script`, `philosophy_system`.
- Muse dùng `app/src/modules/studio/prompt.ts`. Builder ghép action, mô tả nhân vật/bối cảnh, continuity cảnh trước, thoại, style, tỷ lệ và duration; bỏ mốc start/end của thoại.
- `muse/clips-job.ts` bổ sung chỉ dẫn ảnh tham chiếu, khung cuối và tên chat khi gửi. `StudioClip.prompt` hiện chỉ lưu prompt cơ sở, không phải toàn bộ chuỗi đã gửi.
- Worker sử dụng khung cuối khi có clip trước, chưa có lựa chọn cắt cảnh/tiếp diễn rõ ràng. Trường continuity hiện mô tả điều cần truyền sang cảnh sau.
- Philosophy dùng `philosophy/image-prompt.ts` cho cả xem trước và gửi ảnh. Builder chưa dùng `style_presets.composition`, chưa luôn thêm tỷ lệ thành một chỉ dẫn độc lập.
- `StyleView` ở `philosophy/styles.ts` cũng chưa truyền composition ra giao diện.
- Prompt dưới ảnh được dựng lại từ visual/preset hiện tại. Ảnh hiện tại và lịch sử chưa lưu prompt gốc; restore hiện chỉ hoán đổi asset và styleKey.
- Repo đang có nhiều thay đổi chưa commit của phiên khác. Trước triển khai phải đọc diff các file liên quan; giữ nguyên phần việc khác.

## 1. Cải thiện prompt sinh và phân cảnh cho hai pipeline

Đầu ra của hai prompt là bộ dữ liệu scene hoàn chỉnh theo schema của từng pipeline, không chỉ là bài kịch bản dạng văn bản. Phải tách hai chế độ đầu vào:

| Đầu vào | Cách xử lý | Yêu cầu bảo toàn |
|---|---|---|
| `idea` — ý tưởng | Tự phát triển câu chuyện, chọn nhân vật/bối cảnh phù hợp trong dữ liệu được cung cấp, chia cảnh và viết đầy đủ dữ liệu từng scene | Bám ý tưởng, phong cách, ngôn ngữ, tỷ lệ và thời lượng được truyền; không bịa slug thư viện |
| `script` — kịch bản hoàn chỉnh | Giữ nội dung, thứ tự và lời thoại/lời dẫn; phân cảnh và bổ sung chỉ dẫn hình ảnh, chuyển động phù hợp | Không tự thêm hook/twist, đổi tên người nói, dịch hoặc cắt lời; tách thêm cảnh khi cần |

- [x] Với Muse, sinh từng scene có hành động chính, góc máy, duration phù hợp, nhân vật/bối cảnh bằng slug hợp lệ, trạng thái bắt đầu và kết thúc; có thoại thì đủ speaker/text/start/end. Sau khi schema ở mục 2 hỗ trợ, sinh rõ `transitionMode` cho mỗi scene, phân biệt tiếp diễn và cắt cảnh; scene đầu không phụ thuộc cảnh trước.
- [x] Với Philosophy, sinh từng scene có name/narration/visual/quotes/motion theo schema hiện có. Visual phải đủ chi tiết để tạo ảnh độc lập, lặp nhận diện cốt lõi khi cùng nhân vật xuất hiện nhiều cảnh; hình ảnh và chuyển động ảnh phục vụ một câu chuyện/thông điệp nhất quán.
- [ ] Kiểm tra toàn bộ bộ scene về diễn biến, nhận diện, đạo cụ, bối cảnh và thời lượng khi có mục tiêu. Không ép số cảnh cố định ngoài giới hạn schema hoặc tự mặc định mục tiêu thời lượng chưa được cung cấp.
- [x] Đồng bộ hợp đồng dữ liệu giữa lớp sinh scene và lớp ghép prompt: mục 1 tạo đủ dữ liệu cần dùng; mục 2–3 chuyển dữ liệu đó thành prompt gửi Muse/model ảnh. Builder không tự bịa hành động, nhận diện hoặc chuyển cảnh còn thiếu. Trường mới chỉ được yêu cầu sau khi schema, lưu trữ và các caller hỗ trợ.

- [x] `muse_script`: cố định nhận diện, cho phép diễn xuất; mỗi clip một hành động chính/thiết lập máy quay; mô tả đầu/cuối cảnh; thoại có thời gian đọc; hook và kết quả theo câu chuyện khi đầu vào là idea.
- [x] Giữ nguyên nội dung, thứ tự, ngôn ngữ và tên người nói của kịch bản hoàn chỉnh; chia cảnh thay vì cắt lời khi vượt giới hạn.
- [ ] Chuẩn hóa thời lượng giữa template DB, đường dự phòng và retry. Xác minh khả năng thực tế của adapter Muse trước khi chọn tập thời lượng; không dựa riêng vào ghi chú cũ hoặc sửa âm thầm duration scene đã có. Chốt theo `memory.md` (2026-11-10): Muse chỉ nhận 5/10/15 giây; template, schema AI và retry đều dùng `MUSE_SCENE_SECONDS`. Cảnh nhập tay vẫn 5–15 (chưa kiểm trên Muse thật).
- [x] `philosophy_system`: một thông điệp/câu chuyện; hook gần gũi; visual tự đủ thông tin, mô tả nhận diện lặp lại; hình ảnh bổ sung lời kể; tuân theo tỷ lệ được truyền; nhạc/trích dẫn không bịa nguồn.
- [x] Tự kiểm tra kết quả trong phạm vi schema; không xuất thêm trường chưa được hỗ trợ.
- [x] Soạn bản trước/sau cho hai dòng DB. Khi triển khai dùng script cập nhật có kiểm tra bản cũ trong transaction, lưu bản khôi phục ngoài git; không sửa migration đã chạy hoặc ghi đè bản admin sửa mới hơn. (Đã soạn bản mới và script cập nhật có kiểm tra bản cũ, commit `62b04c8`; mới chạy dry-run, **chưa áp dụng vào DB**, `--apply` chờ người dùng duyệt.)

Vị trí: `app/src/modules/studio/script-prompt.ts`, `script-prompt-store.ts`, `script-job.ts`, `ai-client.ts`, `philosophy/prompt.ts`; tài liệu template tương ứng và script cập nhật mới trong `app/scripts/`.

### Các file quản lý hai prompt chính

| File | Phạm vi trong kế hoạch |
|---|---|
| `app/src/modules/studio/script-prompt-store.ts` | Đọc/lưu hai key trong DB; nguồn dùng chung cho New, Rewrite và worker dự phòng. Giữ lỗi rõ khi thiếu prompt, không âm thầm dùng template khác |
| `app/src/modules/studio/script-prompt-actions.ts` | Rà soát validation key, nội dung, placeholder và quyền admin khi contract prompt thay đổi; giữ các kiểm tra phía server. Chỉ sửa khi thay đổi contract thực sự yêu cầu |
| `app/src/components/studio/script-prompt-settings.tsx` | Hiện trạng kiểm tra ngày 2026-11-17: Settings chỉ xem, không phải editor. Giữ chế độ này; cập nhật mô tả nơi sử dụng cho đúng New/Rewrite/pipeline nếu cần, không tự mở lại chức năng sửa trên web |

- [x] Kiểm tra sự đồng bộ giữa store, action và Settings khi thay đổi hai prompt chính; không xem danh sách file là yêu cầu bắt buộc sửa mọi file.
- [x] Bản backup trước cải tiến đã lưu nguyên văn từ DB tại `app/public/prompt/muse-script.md` và `app/public/prompt/philosophy-system.md` (khớp migration seed). Vị trí này đang được web phục vụ công khai: chuyển ra ngoài `public/` và ngoài git trước, rồi giữ làm mốc đối chiếu/khôi phục, không ghi đè bằng nội dung mới. (Đã chuyển ra khỏi `public/` ở `6492dd7`.)
- [x] Chốt DB là nguồn chuẩn duy nhất cho hai prompt: quyết định giữ hằng số `SCRIPT_PROMPT_TEMPLATE`/`PHILO_SYSTEM_PROMPT` chỉ cho test hay bỏ tham số mặc định của `buildScriptPrompt`/`buildPhiloScriptMessages`; bỏ prompt viết tay trong `ai-client.ts` khi Rewrite đã dùng prompt DB. (`bfea73e`.)
- [x] Quyết định số phận `saveScriptPromptAction`: xóa vì không có UI, hoặc thêm kiểm tra bản cũ. (Đã xóa action, `bfea73e`.)

## 2. Sửa prompt Muse từng scene và cách nối cảnh

- [x] `buildScenePrompt`: giữ speaker và nội dung; thêm mốc start/end vào từng câu thoại; noVoice tiếp tục bỏ lời nói và dùng âm thanh phù hợp cảnh thay cho ví dụ tiếng sóng mặc định. (`cb7612c`; chỉ kiểm bằng unit test, chưa gửi Muse thật.)
- [x] Truyền continuity hiện tại vào prompt như trạng thái kết thúc cần đạt; continuity cảnh trước vẫn là trạng thái đầu vào. Không tạo một trường endState trùng nghĩa. (`cb7612c`.)
- [x] Thêm `transitionMode` cho scene Muse: `continue` hoặc `cut`, chỉ việc bắt đầu scene này so với scene trước. Scene cũ mặc định continue để giữ hành vi; prompt mới yêu cầu chọn rõ. Scene đầu không dùng ảnh nối.
- [x] `continue`: gửi khung cuối nếu có và yêu cầu tiếp diễn. `cut`: giữ ảnh tham chiếu nhân vật/bối cảnh, bỏ khung cuối và câu ép giữ nguyên bố cục/ánh sáng. Không đoán kiểu chuyển cảnh bằng regex trên action.
- [x] Đồng bộ mọi chỗ gọi builder: UI, worker, chọn clip, dữ liệu trang chi tiết và snapshot.
- [x] Cập nhật kiểm tra clip cũ: đổi action/thoại/mốc thoại/trạng thái cuối/transition phải nhận diện prompt khác; giữ có chủ đích quy tắc bỏ qua continuity đầu vào nếu vẫn cần tránh đánh dấu dây chuyền. Regex trong `samePromptIgnoringContinuity` phụ thuộc thứ tự các phần của prompt, phải sửa cùng builder. Mọi thay đổi chuỗi builder (cả ở giai đoạn A) làm toàn bộ clip cũ bị báo lỗi thời: chốt cách xử lý và cảnh báo người dùng trước khi gửi lại Muse.

Vị trí: `app/src/modules/studio/prompt.ts`, `script-schema.ts`, `script-job.ts`, `scene-actions.ts`, `clip-actions.ts`, `clips.ts`, `videos.ts`, `snapshot.ts`, `muse/clips-job.ts`; `app/src/components/studio/scene-card.tsx`, `scene-editor.tsx`.

## 3. Sửa prompt ảnh Philosophy

- [x] Truyền composition từ preset qua `StyleView` tới builder và UI; thêm bố cục, khoảng an toàn phụ đề khi được cấu hình. (`740d89c`; chưa kiểm chất lượng ảnh thật.)
- [x] Luôn ghi tỷ lệ/vùng ảnh; phân biệt tỷ lệ generator hỗ trợ với vùng sẽ crop khi layout framed. Không yêu cầu API tạo tỷ lệ ngoài khả năng. (`740d89c`.)
- [x] Ghi thứ tự ưu tiên: nội dung/ánh sáng cụ thể của scene, sau đó preset thẩm mỹ; giữ negative prompt và quy tắc không chữ/watermark. (`740d89c`.)
- [x] Dùng chung builder cho preview và worker, kiểm tra cả fullbleed/framed và 9:16/16:9.
- [ ] Khi thêm chỉ dẫn tỷ lệ độc lập, quyết định giữ hay bỏ các regex thay "Khung dọc/ngang" và "vertical/horizontal N:N" trong `buildImagePrompt`, tránh hai chỉ dẫn tỷ lệ mâu thuẫn. Nói rõ ảnh outro (`image-job.ts:33`) có theo cùng quy tắc tỷ lệ và lịch sử hay không.
- [x] Tăng độ cụ thể và tính nhất quán nhận diện trong visual từ prompt gốc. Cơ chế gửi ảnh tham chiếu cho Philosophy là mở rộng riêng: cần kiểm tra image-client/provider trước, không hứa giữ khuôn mặt chỉ bằng câu chữ.

Vị trí: `app/src/modules/studio/philosophy/image-prompt.ts`, `styles.ts`, `image-job.ts`, `prompt.ts`; `app/src/components/studio/philosophy/philo-scene-card.tsx`.

## 4. Lưu đúng prompt thực tế và đi cùng lịch sử ảnh/clip

- [x] Migration chỉ thêm dữ liệu: `StudioScene.transitionMode` (mặc định continue), `StudioScene.imagePrompt` nullable, `StudioSceneImage.prompt` nullable, `StudioClip.sentPrompt` nullable. Chốt tên map và validation trong implementation.
- [x] Muse giữ `StudioClip.prompt` cho so sánh prompt cơ sở, thêm sentPrompt là đúng chuỗi của attempt thành công đã gửi, gồm chỉ dẫn ảnh/khung cuối. Không đưa token, thông tin đăng nhập hoặc đường dẫn máy vào phần hiển thị.
- [x] Philosophy tạo chuỗi prompt một lần trước API call, lưu cùng asset sau khi thành công; không dựng lại prompt bằng preset mới khi ghi kết quả.
- [x] Tạo lại/upload/restore phải hoán đổi đúng bộ asset + styleKey + prompt. Ảnh tải tay và ảnh/clip cũ không có prompt gốc giữ null, hiển thị chưa ghi nhận, không suy diễn lịch sử.
- [x] Metadata được ghi cùng transaction hiện có; giữ cơ chế dọn file sau commit và quyền owner.

Vị trí: `app/prisma/schema.prisma`, migration mới; `muse/clips-job.ts`, `videos.ts`; `philosophy/image-job.ts`, `image-history.ts`, `media-actions.ts`, `player-data.ts`.

## 5. Hiển thị đúng trong trang chi tiết

- [x] Muse: phân biệt prompt dự kiến của scene hiện tại và prompt thực tế của phiên bản clip đã tạo; trước chạy chỉ giải thích phần bổ sung phụ thuộc ảnh/session, không gọi bản preview là toàn bộ chuỗi sẽ gửi.
- [x] Philosophy: xem prompt dự kiến ngay khi scene chưa có ảnh; khi có ảnh phân biệt prompt tạo ảnh hiện tại với preview mới. Bản lịch sử hiển thị prompt đi cùng đúng phiên bản.
- [x] Có thao tác sao chép và trạng thái thiếu prompt cũ; theo component/token song ngữ sẵn có.
- [x] Sau khi đổi preset/visual rồi restore ảnh cũ, prompt lịch sử vẫn chính xác; không tự sửa visual hiện tại thành nội dung cũ.

Vị trí: `app/src/components/studio/scene-prompt-modal.tsx`, `scene-card.tsx`, `scene-clips.tsx` nếu cần chọn phiên bản; `philosophy/philo-scene-card.tsx` và các kiểu dữ liệu view liên quan.

## 6. Kiểm chứng và bàn giao

- [x] Unit: dialogue timestamp/noVoice; continuity đầu/cuối; continue/cut; duration thống nhất; dữ liệu thiếu và kịch bản gốc.
- [x] Hồi quy P0 New: sửa prompt Muse → đổi sang Philosophy → submit thì payload `philo_script` không chứa prompt Muse; kiểm tra cả chiều ngược lại. (Unit test `prompt-drafts.test.ts`, `philosophy/prompt.test.ts`; chưa kiểm tay trên UI.)
- [ ] Hồi quy Rewrite: request dùng prompt DB với cấu hình video hiện tại, scene tạo lại có continuity; `samePromptIgnoringContinuity` vẫn bỏ đúng continuity sau khi đổi cấu trúc prompt.
- [ ] Kiểm tra `/prompt/*.md` không còn tải được sau khi chuyển backup.
- [x] Kiểm tra riêng hai chế độ `idea`/`script` ở cả hai pipeline: tự sinh scene đủ dữ liệu từ ý tưởng; phân cảnh kịch bản hoàn chỉnh giữ nội dung và thứ tự; dữ liệu scene được truyền đúng sang builder, không chỉ kiểm tra chuỗi template.
- [x] Worker với mock: fullPrompt lưu đúng attempt thành công; cut không gửi ảnh cuối; retry/chuyển session vẫn xử lý ảnh tham chiếu đúng; không gọi dịch vụ AI thật.
- [x] Ảnh: composition, tỷ lệ/crop, ưu tiên ánh sáng; preview khớp request; preset thay đổi không làm sai prompt lịch sử.
- [x] Integration trên `personal_workspace_test`: migration cộng thêm, generate/upload/restore hoán đổi đúng prompt, không lộ dữ liệu owner khác.
- [ ] Chạy test đúng phần sửa + typecheck trong lúc làm; full lint/test/build một lượt trước bàn giao, Node 22 đúng môi trường. Không cho test rơi về DB dev; ghi rõ checks bị chặn hoặc skip.
- [ ] Kiểm tra UI xem/copy prompt, ảnh chưa tạo, ảnh lịch sử và clip cũ; nếu cần test sinh media thật có phí thì báo riêng, không coi mock là kiểm chứng chất lượng ảnh/video.
- [x] Cập nhật Graphify bằng `./tools/graphify.ps1 update .` sau sửa code, cập nhật tài liệu và lessons có giá trị mới.

## Thứ tự thực hiện

0. Chuyển backup prompt ra khỏi `app/public/` và ngoài git. Điều kiện trước giai đoạn A: các file `script-prompt-store.ts`, `script-prompt-actions.ts`, `script-prompt-settings.tsx` và test đi kèm (đang untracked, việc của phiên khác) đã được commit hoặc chốt.
1. Đọc diff hiện có, chốt contract và regression tests cho các lỗi P0; bảo vệ các thay đổi của phiên khác. Chốt cách xử lý clip Muse bị báo lỗi thời khi builder đổi.
2. Giai đoạn A: tách draft theo pipeline, đóng băng request tại submit, hợp nhất New/Rewrite/fallback theo prompt DB, lưu style/title hiệu lực; sửa builder Muse và ảnh Philosophy trong schema hiện có. Cải thiện hai prompt gốc chỉ với trường đang được hỗ trợ.
3. Kiểm chứng luồng New → scene → Detail → request worker bằng mock và các test thích hợp; review kết quả giai đoạn A trước khi mở rộng schema.
4. Giai đoạn B: migration cộng thêm cho prompt đã gửi/lịch sử ảnh-clip; nhận diện ảnh cần tạo lại dựa trên đầu vào; cập nhật stage/render validation và UI hiện tại/dự kiến/lịch sử. Dữ liệu cũ không tự tạo lại.
5. Giai đoạn C: thêm transitionMode cho Muse, cập nhật schema/UI/worker/caller và prompt DB đồng bộ; kiểm tra ảnh nối, retry và phiên bản clip. Không áp dụng sang Philosophy.
6. Chạy gate phù hợp từng giai đoạn; full lint/test/build trước bàn giao code, Graphify sau sửa code. Hiện mới rà soát và cập nhật kế hoạch, chưa thực hiện giai đoạn A/B/C.

## Ranh giới

Kế hoạch này không bao gồm tự tạo lại toàn bộ media cũ, đăng YouTube, thay provider, triển khai mô hình nhận diện khuôn mặt hoặc viết lại pipeline TTS/render. Việc truyền style/thời lượng mới vào khâu viết triết lý sẽ được rà soát với form hiện tại; chỉ thêm nếu đầu vào thực sự tồn tại, không đặt mục tiêu giả trong prompt.

## Theo dõi

| Hạng mục | Trạng thái | Ghi chú |
|---|---|---|
| Kế hoạch | Đã soạn | Giai đoạn A đã code trên nhánh `feat/studio-prompts-phase-a`, chưa merge |
| Rà soát New/Detail | Đã thực hiện | 2026-11-17, UI + code; không chạy sinh media |
| Đối chiếu code lần 2 | Đã thực hiện | 2026-11-17, chỉ đọc code; chưa đọc `remotion/philosophy-timing.ts` |
| Chuyển backup khỏi `public/` | Đã làm | `6492dd7` |
| Giai đoạn A: draft/đóng băng request/prompt DB | Đã code | Unit test; chưa kiểm tay trên UI |
| Giai đoạn A: builder cảnh Muse, prompt ảnh Philosophy | Đã code | Unit test; chưa kiểm chất lượng ảnh thật, chưa render Muse thật |
| Giai đoạn A: prompt gốc mới trong DB | Chưa áp dụng | Script mới dry-run; `--apply` chờ người dùng duyệt |
| Giai đoạn A: thời lượng Muse | Chưa xác minh | Muse chỉ nhận 5/10/15 giây (theo memory.md); chưa kiểm trên Muse thật |
| Giai đoạn B, C (migration, lịch sử, transitionMode) | Chưa làm | |
| Kiểm chứng | Chưa xong | Gate cuối 2026-11-17 chưa xanh (1 test `scene-actions.test.ts` cũ theo builder Muse, build lỗi ai-office-clone); chưa kiểm tay UI; chưa sinh media thật |
