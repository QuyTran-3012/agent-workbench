# Kế hoạch sửa bổ sung Muse sau kiểm tra video 107 và 108

Ngày: 2026-11-17 (Asia/Saigon). Trạng thái: đề xuất, chưa triển khai trong lần lập kế hoạch này.

Kế hoạch này bổ sung cho `studio-scene-prompts-improvement-plan.md`, tập trung các lỗi thực tế vừa phát hiện. Giữ các thay đổi giai đoạn A đã có; đọc lại diff và tình trạng DB trước khi sửa, không làm lại phần đã hoàn thành hoặc ghi đè việc của phiên khác. Không dùng trạng thái cũ trong kế hoạch tổng để suy ra DB hiện tại.

## Căn cứ đã kiểm tra

- Video `video-muse-ai-107`: 6 scene, mỗi scene 10 giây, tổng 60 giây; có continuity đầu/cuối, style và tỷ lệ trong prompt mới. Tại lần kiểm tra có 1 clip ở scene 1; cả 6 scene dialogue rỗng trong khi museNoVoice và museVoiceMerge đều bật.
- Prompt job của 107 yêu cầu dialogue chỉ khi nhân vật nói, không quy định Narrator khi không có nhân vật. Vì vậy phim tài liệu được sinh bằng hình và overlay, không có lời dẫn.
- Prompt 107 cảnh 1/6 yêu cầu nhạc, nhưng builder đồng thời yêu cầu chỉ âm thanh môi trường tự nhiên; các cảnh có chỉ dẫn chữ overlay. Một số đầu cảnh đổi ngay cỡ cảnh trong khi worker ép bắt đầu đúng khung cuối.
- Prompt 108 ghép nguyên mô tả nhân vật tiếng Việt từ thư viện vào phần Character. Chỉ nội dung thoại tiếng Việt là đúng ngôn ngữ mong muốn; phần hướng dẫn tạo hình cần tiếng Anh.
- Hai ảnh nhân vật 108 có MIME image/png trong DB và chữ ký PNG hợp lệ trên đĩa. Tên lưu trữ chỉ có UUID; `automation/muse/session.py` truyền danh sách đường dẫn thẳng vào set_input_files. Ảnh người dùng cung cấp cho thấy Muse hiển thị hai attachment BIN tương ứng các UUID này.

## Quy tắc chung

1. Kịch bản và cách phát giọng là hai phần riêng: tạo/lưu lời trước; sau đó chọn Muse đọc, TTS đọc hoặc không phát lời.
2. Với đầu vào idea, mặc định tạo lời phù hợp; scene im lặng là khoảng nghỉ có chủ đích. Narrator không phải nhân vật hình ảnh và không cần slug/thư viện.
3. Với script hoàn chỉnh hoặc yêu cầu rõ không lời, giữ ý định và nội dung gốc; không tự thêm lời dẫn.
4. Mọi chỉ dẫn generation bằng tiếng Anh; lời thoại/lời dẫn giữ đúng ngôn ngữ video. Không dịch lời hoặc tên riêng một cách tùy tiện.
5. Không tự gửi lại Muse, tạo TTS, render hoặc tạo lại media cũ khi triển khai code/migration. Việc kiểm thử bằng mock không chứng minh chất lượng đầu ra Muse thật.

## T1. Mặc định sinh lời dẫn/lời thoại trong JSON

- [ ] Sửa prompt gốc muse_script trong DB: dialogue bao gồm cả lời nhân vật và lời dẫn ngoài hình. Khi không có nhân vật nói nhưng nội dung cần kể/giải thích, dùng speaker Narrator; không thêm Narrator vào characters hoặc thư viện.
- [ ] Yêu cầu start/end phù hợp duration và độ dài câu, giữ các giới hạn hiện có. Không ép mọi scene đều có lời nếu cần nhịp nghỉ; không để toàn bộ video idea tự mất lời khi chưa yêu cầu video không lời.
- [ ] Giữ lời khi Muse không phát tiếng hoặc dùng TTS. Không dùng museNoVoice như điều kiện yêu cầu AI sinh dialogue rỗng.
- [ ] Dùng script cập nhật prompt có kiểm tra phiên bản/nội dung cũ, backup bản DB ngay trước cập nhật ngoài public và ngoài git. Không sửa migration đã chạy hoặc ghi đè backup đầu tiên.

Vị trí: `app/src/modules/studio/script-prompt.ts`, `muse-script-request.ts`, `script-prompt-store.ts`, `script-job.ts`, `app/scripts/update-script-prompts.ts` và file nguồn prompt mà script hiện sử dụng. DB là nguồn chuẩn.

Đạt khi: idea phim tài liệu không chọn cast vẫn có Narrator hợp lệ; truyện hai nhân vật có thể có lời nhân vật; script nguyên bản và yêu cầu không lời được bảo toàn. Kiểm tra bằng fixture đầu ra và pipeline lưu scene, không chỉ tìm chuỗi trong template.

## T2. Tách lời kịch bản với lựa chọn âm thanh

- [ ] Rà New/Detail/action/builder để không xóa dialogue khi đổi noVoice, voiceMerge hoặc subtitles.
- [ ] Muse đọc: đưa lời và mốc thời gian vào prompt clip. Muse không đọc: bỏ lời khỏi prompt gửi Muse, giữ nguyên dialogue trong DB cho TTS/phụ đề.
- [ ] Diễn giải rõ No voice là không để Muse phát lời; CIT voice merge dùng lời đã lưu. Kiểm tra tổ hợp Muse có tiếng + ghép TTS để cảnh báo/không vô tình chồng hai giọng theo quy tắc hiện có.
- [ ] TTS ghép nhiều câu hiện chạy thành một audio và offset theo câu đầu; giữ giới hạn này rõ ràng. Không hứa hỗ trợ chính xác mọi khoảng nghỉ từng câu chỉ bằng sửa prompt.

Vị trí: `app/src/components/studio/muse-audio-toggles.tsx`, `scene-dialogue-modal.tsx`, `new-video-form.tsx`; `app/src/modules/studio/scene-actions.ts`, `prompt.ts`, `muse/voice-text.ts`, `philosophy/tts-actions.ts`, `philosophy/tts-job.ts`, `snapshot.ts` và action cập nhật tùy chọn hiện dùng.

Đạt khi: cùng dữ liệu scene, bật/tắt phát lời chỉ đổi request/output audio, không đổi văn bản kịch bản.

## T3. Loại mâu thuẫn nhạc và âm thanh môi trường

- [ ] Chốt mặc định: Muse tạo âm thanh môi trường phù hợp cảnh; nhạc nền thêm ở hậu kỳ. Giữ khả năng dùng quy trình nhạc khác nếu người dùng yêu cầu rõ.
- [ ] Prompt sinh scene không thêm musical flourish/music cue khi chế độ âm thanh chỉ cho phép ambient. Không ghép một action yêu cầu nhạc với câu keep only natural ambient sound.
- [ ] Truyền/chốt chính sách âm thanh ở đầu vào và request nếu cần; kiểm tra mâu thuẫn trước gửi. Không dùng regex xóa tùy tiện từ music khỏi action vì có thể làm hỏng ý nghĩa/kịch bản người dùng.

Vị trí: prompt DB, `muse-script-request.ts`, `script-prompt.ts`, `prompt.ts`, `muse/clips-job.ts`, form và action nếu bổ sung cấu hình.

Đạt khi: prompt scene 1/6 của fixture 107 không chứa hai yêu cầu âm thanh đối nghịch.

## T4. Tách chữ overlay sang hậu kỳ và giữ nguyên nội dung

- [ ] Mặc định cấm model video vẽ chữ, tiêu đề, nhãn khoa học, watermark; phân biệt với phụ đề lời nói đang dựng bằng Remotion.
- [ ] Thêm contract overlay riêng cho scene (ví dụ text/start/end/position), JSON schema, lưu trữ, editor và render; mốc hợp lệ trong duration. Không chỉ xóa chữ khỏi action rồi làm mất thông tin.
- [ ] Giới hạn độ dài/số lớp chữ, vùng an toàn và font theo style hiện có; chữ đúng ngôn ngữ người dùng. Không ghi cứng nội dung riêng của 107 vào renderer.
- [ ] Khi gửi Muse, overlay không được chèn lại vào action. Snapshot/hash phải phản ánh thay đổi overlay để báo render cũ, không tự làm clip hình cũ thành lỗi thời chỉ vì sửa chữ hậu kỳ.

Vị trí: `app/prisma/schema.prisma` và migration cộng thêm nếu cần; `script-schema.ts`, `script-job.ts`, `scene-actions.ts`, `videos.ts`, `snapshot.ts`; components sửa scene và các component/types/render Muse hiện có trong `app/src/modules/studio/remotion/` (xác định chính xác bằng Graphify trước khi sửa).

Đạt khi: chữ mốc thời gian/title của 107 vẫn còn trong dữ liệu và render hậu kỳ, nhưng không còn yêu cầu Muse vẽ chữ; sửa chữ chỉ cần render lại.

## T5. Phân biệt tiếp diễn và cắt cảnh

- [ ] Bổ sung transitionMode continue/cut như kế hoạch tổng; scene cũ giữ mặc định tương thích, scene mới chọn rõ. Đây là cách bắt đầu scene này so với scene trước, không phải hiệu ứng chuyển cảnh Remotion.
- [ ] Continue: action bắt đầu đúng bố cục/cỡ cảnh cuối trước, sau đó chuyển máy dần nếu cần. Cut: không ép bố cục giống khung cuối, vẫn giữ tham chiếu nhận diện.
- [ ] Worker chỉ thêm ảnh cuối và câu start seamlessly khi continue; xử lý rõ khi không có frame tham chiếu.
- [ ] Cập nhật đồng bộ UI, validation, caller, so sánh clip, snapshot và prompt DB; không áp dụng transitionMode của Muse sang Philosophy.

Vị trí: `script-schema.ts`, `prompt.ts`, `muse/clips-job.ts`, `scene-actions.ts`, `clip-actions.ts`, `videos.ts`, `snapshot.ts`, `scene-card.tsx`, `scene-editor.tsx`, Prisma/migration và prompt DB.

Đạt khi: đầu scene 2/5/6 của fixture 107 không vừa yêu cầu giữ đúng frame vừa yêu cầu nhảy ngay cỡ cảnh; cut không gửi ảnh cuối.

## T6. Kiểm tra lời trống và độ dài TTS

- [ ] Bật voiceMerge nhưng toàn bộ lời trống: cảnh báo rõ ở Detail và chặn thao tác tạo giọng không có đầu vào với lỗi nghiệp vụ dễ hiểu. Không chặn mọi scene im lặng hợp lệ hoặc tự thêm lời.
- [ ] Hiển thị số scene có lời cần đọc; không đếm các scene trống như cảnh phải tạo TTS. Kiểm tra cả request hàng loạt và từng scene.
- [ ] Sau TTS, so thời lượng audio + offset với clip thật/duration được dùng; cảnh báo hoặc chặn render khi vượt, đưa lựa chọn sửa lời/tốc độ/tăng clip. Không âm thầm cắt hoặc tăng tốc audio.
- [ ] Nếu người dùng chọn video không lời, vẫn render được theo cấu hình hợp lệ.

Vị trí: `muse-audio-toggles.tsx`, `philosophy/tts-actions.ts`, `philosophy/tts-job.ts`, `snapshot.ts`, phần hiển thị lỗi render và số lượng scene cần audio.

Đạt khi: cấu hình voiceMerge của 107 không tạo job đọc toàn lời trống; khoảng nghỉ hợp lệ không bị báo lỗi; audio quá dài được phát hiện.

## T7. Mô tả generation tiếng Anh cho nhân vật và bối cảnh

- [ ] Giữ description gốc cho thư viện/UI; bổ sung mô tả generation tiếng Anh đã chuẩn bị, ví dụ descriptionEn và dấu vết nguồn/version. Chốt schema nullable tương thích mục cũ.
- [ ] Chuẩn bị bản tiếng Anh một lần cho mỗi phiên bản mô tả bằng provider đã cấu hình hoặc bản người dùng nhập; không gọi dịch riêng cho từng scene hoặc trong render React.
- [ ] Khi sửa mô tả gốc, đánh dấu bản generation cần cập nhật; nếu thiếu thì báo cần chuẩn bị trước khi gửi, không lặng lẽ ghép tiếng Việt vào prompt.
- [ ] Preview, worker, chọn clip và snapshot dùng cùng bản tiếng Anh; giữ ánh xạ rõ tên/slug nhân vật với ảnh tham chiếu. Chỉ nội dung thoại tiếng Việt được giữ tiếng Việt trong generation prompt; bảo toàn tên riêng theo contract.
- [ ] So sánh clip nhận biết phiên bản mô tả thay đổi; không tự dịch và tạo lại hàng loạt clip cũ.

Vị trí: Prisma/migration; `app/src/modules/studio/library.ts` và các action/form thư viện được xác định trước sửa; `prompt.ts`, `muse/clips-job.ts`, `videos.ts`, `clip-actions.ts`, `snapshot.ts`, `scene-card.tsx`.

Đạt khi: prompt 108 có mô tả mèo/thỏ/bối cảnh bằng tiếng Anh; câu thoại “Ôi, cậu vừa mọc ria kìa!” vẫn nguyên tiếng Việt; không dịch lại mỗi lần chạy scene.

## T8. Upload ảnh tham chiếu đúng định dạng, không thành BIN

- [ ] Trong Python, chuẩn bị upload payload có name, mimeType và buffer theo API Playwright đang cài; tên có đuôi đúng png/jpg/webp. Xác định MIME bằng chữ ký byte, đối chiếu metadata khi có; không chỉ gắn .png cho mọi file.
- [ ] Có tên ASCII ổn định và thứ tự ánh xạ ảnh → nhân vật/bối cảnh rõ; không đổi hoặc di chuyển asset gốc đang dùng trong app.
- [ ] Áp dụng cho cả ảnh thư viện không đuôi và khung cuối scene trước; kiểm tra file tồn tại, định dạng và giới hạn dung lượng. Không đọc ngoài các đường dẫn asset được worker cung cấp.
- [ ] Chờ tín hiệu upload hoàn thành/ảnh đính kèm hợp lệ trên giao diện trước khi bấm gửi. Timeout/ảnh lỗi phải báo lỗi rõ và không tiếp tục gửi prompt thiếu tham chiếu.
- [ ] Trạng thái sentInCurrentSession chỉ coi ảnh đã sẵn sàng sau xác nhận upload/gửi phù hợp; retry/reload/chat mới phải khôi phục ảnh cần thiết. Nếu đã gửi nhưng chưa rõ kết quả, không retry mù gây tạo trùng.
- [ ] Bổ sung regression test MIME/tên file/bytes/thứ tự và trường hợp ảnh đầu tiên thành công, ảnh sau lỗi; test bằng fake page, không phát sinh lượt Muse thật.

Vị trí: `automation/muse/session.py`, `automation/muse/tests/test_session.py`, `app/src/modules/studio/muse/clips-job.ts`, `types.ts`, `python-bridge.ts` và test nếu cần đổi giao thức. Ưu tiên xử lý trong Python bằng bytes hiện có, không mở rộng giao thức nếu không cần.

Đạt khi: hai PNG của 108 được upload với MIME image/png và filename có đuôi ảnh; Muse hiển thị attachment ảnh thay vì BIN khi kiểm tra thật; lỗi upload không dẫn tới gửi prompt.

## Xử lý dữ liệu 107/108 sau sửa code

- [ ] Đọc lại trạng thái hiện tại và tạo backup scene/config/request liên quan ngoài git trước khi cập nhật; dùng transaction và kiểm tra phiên bản/thời điểm cập nhật, không ghi đè chỉnh sửa mới của người dùng.
- [ ] 107: soạn và bổ sung Narrator tiếng Anh cho 6 scene phù hợp mục tiêu 60 giây; chuyển overlay sang dữ liệu hậu kỳ; rà âm thanh và điểm nối. Không thay scene ID, không xóa clip hoặc audio hiện có.
- [ ] 108: chuẩn bị mô tả generation tiếng Anh của mèo/thỏ và bối cảnh liên quan, giữ nội dung thoại; sửa luồng upload. Clip tạo từ lượt BIN chưa được coi là đã kiểm chứng đúng nhận diện.
- [ ] Hiển thị chính xác cảnh nào cần tạo clip lại, cảnh nào chỉ cần TTS/render lại. Việc đổi mô tả/ảnh/action có thể làm clip cũ lỗi thời; không tự gửi lại Muse sau migration.
- [ ] Lời bổ sung trong chế độ noVoice không làm prompt hình thay đổi, nên không tự buộc tạo lại clip chỉ vì thêm Narrator. Thay action/transition/reference phải được đánh giá riêng.

## Thứ tự triển khai và kiểm chứng

1. Chụp trạng thái code/DB hiện tại, xác định phần A đã có, backup prompt/dữ liệu cần sửa; chốt contract T1–T8 và test.
2. Ưu tiên T8: sửa attachment BIN để ngừng gửi sai ảnh tham chiếu.
3. T1–T2–T6: sinh/lưu lời, tách cách phát giọng, kiểm tra lời trống và audio quá dài.
4. T7: bản mô tả generation tiếng Anh và ánh xạ ảnh/nhân vật nhất quán.
5. T3–T4–T5: chính sách âm thanh, overlay hậu kỳ, tiếp diễn/cắt cảnh; migration cộng thêm rồi mới cập nhật prompt yêu cầu field mới.
6. Đối chiếu với giai đoạn B của kế hoạch tổng: dùng chung dữ liệu provenance/history; không thêm hệ thống lưu lịch sử song song. SentPrompt, lịch sử ảnh và tính ảnh cũ vẫn làm theo kế hoạch tổng, không tuyên bố đã xong trong T1–T8.
7. Chuẩn bị patch dữ liệu 107/108 và review diff trước áp dụng; kiểm tra media thật tách riêng khỏi chạy unit/integration.

Gates: test đúng phần sửa + typecheck khi làm; full lint/test/build trước bàn giao, Node 22. Python chạy test session và đường retry/upload bị ảnh hưởng bằng môi trường project hiện có. Integration chỉ `personal_workspace_test`, không fallback DB dev. Sau sửa code chạy Graphify update qua wrapper. Kiểm tra UI New/Detail: xem/copy prompt, chuyển audio mode, thiếu lời, thiếu bản mô tả tiếng Anh, ảnh upload lỗi, clip cũ và overlay. Báo rõ kiểm tra mock/DB/UI/Muse thật đã chạy đến đâu.

## Theo dõi

| Mục | Trạng thái | Ghi chú |
|---|---|---|
| Kế hoạch bổ sung | Đã soạn | Chưa triển khai |
| T1–T2: lời trong JSON và cách phát giọng | Chưa làm | |
| T3: âm thanh | Chưa làm | |
| T4: overlay | Chưa làm | |
| T5: tiếp diễn/cắt cảnh | Chưa làm | |
| T6: kiểm tra lời/TTS | Chưa làm | |
| T7: mô tả generation tiếng Anh | Chưa làm | |
| T8: upload ảnh tham chiếu | Chưa làm | |
| Dữ liệu 107/108 | Chưa chỉnh | |
| Kiểm chứng thực thi | Chưa chạy | |
