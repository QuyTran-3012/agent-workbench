# Kế hoạch YouTube Studio: cấu hình trên web, xử lý và lưu trữ tại nhà

Ngày: 2026-11-09. Trạng thái: **đang bàn, chưa duyệt triển khai**.

Đây là file làm việc chung: các lần bàn tiếp cập nhật vào đây, phân biệt yêu cầu đã xác nhận, đề xuất và điểm chưa chốt. Không cài công cụ, di chuyển code, đổi database hoặc tick roadmap từ tài liệu này.

## 1. Yêu cầu đã xác nhận

- Người dùng cấu hình quy trình trên web: mô tả → gọi AI bằng API key → tạo và sửa kịch bản; chọn giọng/font; nhập URL, upload ảnh nhân vật/bối cảnh hoặc yêu cầu Gemini tạo ảnh.
- Có nút đăng nhập Muse và quản lý quá trình tạo clip từ web.
- Xem quy trình, cảnh, bản dựng và demo; người dùng chốt rồi mới xuất video cuối.
- Remotion nhận dữ liệu và tài nguyên đã chuẩn bị để dựng/render; các tác vụ AI, tải nguồn, tạo giọng, OCR, Blender do adapter/worker chuyên biệt thực hiện.
- Có kho lưu trữ local. Đang xem xét máy dual Xeon, RAM 32 GB chạy web, database và toàn bộ xử lý để không thuê VPS.
- Xem được cả bản dựng và video đầu ra; chi tiết ở mục 11.

Chưa chốt hệ điều hành, cấu hình CPU/GPU/ổ, cách truy cập từ xa, monorepo hay hai dự án độc lập, ngân sách API và pipeline triển khai đầu tiên.

## 2. Căn cứ khảo sát pipeline hiện tại

Đã đọc README/roadmap của cả bốn pipeline và đối chiếu mã nguồn ngày 2026-11-09; chỉ đọc, chưa chạy thử pipeline trên máy chủ dự kiến.

| Nguồn trong `../../../youtube-channel/remotion/` | Hiện trạng đọc từ code |
|---|---|
| `pipeline/ai-muse/muse_video.py` | Lệnh login/make/script; JSON cảnh, mô tả và ảnh mẫu; vi/en; timeout; Chrome persistent profile; bỏ qua clip đã tồn tại |
| `pipeline/vietsub/vietsub.py` | Nhận URL/file; tải tối đa 720p; VTT hoặc Whisper CPU; OCR; dịch; burn; thuyết minh. Nhiều tham số vẫn cố định |
| `pipeline/news-review/README.md`, `roadmap.md` | Lấy bài bằng công cụ riêng; soát và viết kịch bản còn thủ công; composition riêng từng video |
| `scripts/gen-voice-script.py` | Nhận Markdown, tên video, giọng, tốc độ; xuất giọng từng cảnh và durations.json |
| `scripts/gen-voice.py` | Nội dung, giọng, tốc độ, thư mục đầu ra gắn với một video cụ thể |
| `pipeline/3d-blender/lu-ban-lock/blender/` | params/model/check/animate/render theo một cơ cấu cụ thể; render có stills/draft/final |
| `src/font.ts`, `src/videos/` | Font chung cố định; clip, chữ, phụ đề, chuyển cảnh và kích thước phần lớn nằm trong composition riêng |

Chưa có adapter API sinh kịch bản/Gemini tạo ảnh trong tập pipeline đã khảo sát. Những khả năng đó là phần xây mới, không phải chỉ thêm ô cấu hình vào script hiện có. Tài liệu pipeline có chỗ cũ hơn code: khi triển khai ưu tiên kiểm tra lại mã và đầu ra thực tế.

## 3. Cấu hình chung nên đưa lên web

| Nhóm | Trường/thao tác đề xuất | Việc cần bổ sung |
|---|---|---|
| Dự án | Tên, loại pipeline, ngôn ngữ, thời lượng mong muốn, tỷ lệ khung hình | ID ổn định, bản lưu theo phiên bản; tên file ASCII kebab-case |
| AI kịch bản | Mô tả, nguồn tham khảo, phong cách, provider/model, key đã lưu, giới hạn chi phí | Adapter AI, kết quả có cấu trúc cảnh, sửa và duyệt thủ công |
| Cảnh | Thứ tự, hành động, lời đọc/thoại, chữ màn hình, nhân vật, bối cảnh, clip và thời lượng | Mẫu composition nhận dữ liệu, không sinh code tùy ý từ nội dung |
| Giọng | Provider, giọng, ngôn ngữ, tốc độ; nghe thử một câu/một cảnh; tạo lại cảnh chọn | Adapter giọng chung, đo độ dài thật và tính lại timeline |
| Font và phụ đề | Font được cấp phép, weight, cỡ, màu, viền/nền, vị trí, lề an toàn; sửa chữ/mốc giờ | Hiện font và style cố định; cần tham số hóa và nạp font nhất quán khi preview/render |
| Âm thanh | Tiếng clip, giọng, nhạc nền/SFX, mức âm lượng và fade | Không giả định script thuyết minh hiện tại giữ được nhạc gốc |
| Tài nguyên | Upload file, nhập URL, thư viện ảnh/clip, prompt tạo ảnh Gemini, chọn phiên bản và nguồn | Upload/download có kiểm quyền; adapter tạo ảnh và quản lý chi phí |
| Xuất | Preset demo/final, tỷ lệ, độ phân giải, FPS, định dạng trong danh sách hỗ trợ | Chỉ hiện tổ hợp đã kiểm tra; đổi tỷ lệ chưa có nghĩa bố cục tự phù hợp |
| Quy trình | Chạy từng bước, trạng thái, log tóm tắt, lỗi, thử lại/hủy, duyệt cảnh và chốt bản cuối | Job có phiên bản đầu vào và xử lý dừng tiến trình con |

Key nhập ở trang cài đặt có kiểm quyền, hiển thị dạng che; backend/adapter mới nhận secret. Composition, Player, file manifest và log không chứa key. Cần chốt key dùng chung do admin quản lý hay từng người tự cung cấp; không dùng secret Better Auth làm khóa mã hóa key.

## 4. Cấu hình theo từng pipeline

### 4.1 AI / Muse

Danh sách cấu hình chi tiết đang bàn ở `youtube-studio-muse-config.md`.

**Nên có trên web:** thư viện nhân vật/bối cảnh (mô tả + ảnh), phong cách, danh sách cảnh, hành động, lời thoại vi/en, ghi chú nối cảnh, xem prompt cuối trước gửi; tạo cảnh chọn, xem clip, giữ bản cũ khi tạo lại, chọn clip dùng để ghép.

**Đã có nền:** JSON `phong_cach`, `canh`, `hanh_dong`, `nhan_vat`, `boi_canh`, `loi_thoai`; ảnh mẫu tự đính kèm; CLI có timeout và ngôn ngữ.

**Cần sửa trước khi bọc lên web:** prompt hiện yêu cầu cố định video 10 giây; `thoi_luong` và `noi_tiep` chưa điều khiển generation; composition có thể vẫn trỏ cố định thư mục `vi`. Không hiển thị tùy chọn thời lượng như một bảo đảm dịch vụ sẽ làm đúng. Thay cơ chế xóa clip để làm lại bằng phiên bản mới; khóa một profile cho một phiên login/generation.

**Login:** nút web yêu cầu mở phiên Chrome của worker. Cùng máy có thể đăng nhập trực tiếp; từ máy khác cần phiên trình duyệt từ xa có xác thực. Mở Muse trên trình duyệt của khách không đăng nhập được profile của worker. Cookie/profile chỉ lưu local ngoài Git, không cho tải xuống hoặc xem trên web. Chỉ hiển thị trạng thái đăng nhập đã kiểm chứng; timeout đóng cửa sổ login phải được xử lý.

Adapter hiện dùng Playwright điều khiển giao diện, không phải API đã xác nhận. Cần xác minh dịch vụ/tài khoản đang dùng, khả năng API chính thức và điều kiện sử dụng trước khi triển khai. Không coi tự động hóa này ổn định tương đương API; có trạng thái yêu cầu người dùng xử lý lại phiên.

### 4.2 Vietsub / thuyết minh

**Nên có trên web:** URL hoặc upload; chọn lấy VTT/nghe Whisper/đọc OCR; ngôn ngữ nguồn; xem vùng crop OCR trên ảnh; bảng thuật ngữ; sửa phụ đề theo thời gian; nghe giọng; kiểu phụ đề; chọn tiếng nền và âm lượng; demo trước khi xuất.

**Nâng cao:** giới hạn ký tự/thời lượng mỗi cue; OCR fps/ngưỡng tin cậy; model nhận dạng trong danh sách đã cài; chế độ dịch và provider; dịch theo khối có đối chiếu số cue/mốc giờ.

**Hiện trạng cần lưu ý:** tải giới hạn 720p; Whisper `large-v3-turbo` CPU INT8; OCR mặc định vùng 0.68–0.88, 4 fps, confidence 0.5 và ghi cố định `video.zh.srt`; dịch đích cố định tiếng Việt; style burn cố định Be Vietnam Pro trắng viền đen; thuyết minh tốc độ cố định +10%, giọng mặc định HoaiMy. `ocr()` có fps/conf ở hàm nhưng CLI positional hiện chỉ thuận tiện cho top/bottom.

Cache OCR hiện không tự vô hiệu khi đổi vùng crop/fps/video; phải thêm khóa cache theo đầu vào và cấu hình. Bộ làm sạch OCR có quy tắc riêng cho tiếng Trung, không áp dụng nguyên xi cho mọi ngôn ngữ. Thuyết minh hiện dùng `nen.wav` nếu có, không tự tách giọng; xử lý câu dài/chồng tiếng cần kiểm tra. Các mục này phải sửa adapter trước khi cho người dùng lựa chọn tổng quát.

### 4.3 Tin tức / news-review

**Nên có trên web:** URL bài hoặc nội dung nhập tay; xem/sửa nội dung trích xuất; tên nguồn, ngày, link; ý chính; mục tiêu thời lượng; bảng cảnh gồm lời đọc/chữ/hình; chọn giọng/tốc độ/font; chọn ảnh được phép dùng; duyệt nội dung trước tạo demo.

**Cần xây:** adapter lấy bài và AI tóm tắt/kịch bản; mẫu composition chung nhận scene data. `gen-voice-script.py` đã nhận giọng/tốc độ, nhưng các đồ họa và câu chữ composition hiện viết riêng. Chưa thể chỉ thay Markdown rồi có video mới đầy đủ. Không tự dùng ảnh báo chỉ vì tải được; lưu nguồn và quyền sử dụng, cho chọn đồ họa hoặc ảnh tự tạo thay thế.

### 4.4 Blender 3D

**Nên có trên web ban đầu:** chọn mẫu 3D đã hỗ trợ, kịch bản/lời đọc, giọng/font, preview ảnh mốc, render nháp và video cuối; SFX bật/tắt và chọn nguồn đã có.

**Sau khi tham số hóa mẫu:** vật liệu, màu, camera và timeline trong phạm vi mẫu cho phép. `render.py` hiện có `--stills` (8 ảnh mốc), `--draft` (540×960, 8 samples), final (1080×1920, 64 samples), EEVEE; đây là thông số mẫu đang có, không phải lựa chọn đã kiểm tra trên máy dual Xeon.

`params.json` là hình học/cơ cấu riêng khóa Lỗ Ban, kèm kiểm va chạm và animation. Không đưa toàn bộ tọa độ, boolean hoặc script bpy thành form chung. Đổi cơ cấu cần thiết kế, kiểm tra và duyệt riêng; bản mẫu hiện còn mục làm lại theo ảnh, chưa coi là template đã nghiệm thu. Không hứa nhập mô tả bất kỳ là tự dựng 3D chính xác.

## 5. Phần để ở cài đặt quản trị máy chủ

- Đường dẫn Node/Python/Chrome/FFmpeg/Blender, thư mục model, thư mục kho file và profile Muse.
- Giới hạn CPU/RAM, số job đồng thời, timeout/retry có giới hạn, dung lượng và lịch dọn file tạm.
- Trạng thái công cụ, model đã cài, dung lượng trống, lịch và kết quả backup.
- Chỉ cung cấp giá trị được validate; không nhận chuỗi shell, filter FFmpeg tùy ý, đường dẫn tùy ý hoặc upload code chạy trực tiếp.

URL đầu vào là URL media/bài viết được phép, không phải URL tùy ý cho worker truy cập mạng nội bộ. File được quản lý bằng asset ID; kiểm tra loại, dung lượng, đường dẫn và quyền ở server.

## 6. Kiến trúc đề xuất trên PC tại nhà

```text
Trình duyệt → Web/API có xác thực → Database và danh sách job
                    ↓                        ↓
              Kho file local      Worker điều phối có giới hạn
                                    ├─ AI / tạo ảnh / giọng
                                    ├─ Muse (Chrome/profile riêng)
                                    ├─ OCR / dịch / FFmpeg / Blender
                                    └─ Remotion render
```

Web quản lý thao tác và quyền; tác vụ dài không chạy trong request web. Ban đầu một worker xử lý job nặng tuần tự, database lưu trạng thái; chưa bắt buộc Redis. Cần cơ chế nhận việc nguyên tử, heartbeat, phục hồi sau reboot và chống thực thi trùng. Retry bước gọi API trả phí phải đối soát trước để tránh tính phí lặp.

Remotion nhận manifest đã validate: template/version, cảnh, asset ID, giọng đã tạo, timing, font/style và preset xuất. Provider key không nằm trong manifest. Sửa dữ liệu tạo revision mới; preview, demo và final luôn tham chiếu revision cụ thể. Sửa sau duyệt làm bản mới chưa duyệt; final cũ vẫn được giữ.

Chốt vị trí mã nguồn ngày 2026-11-11: `personal-workspace/app/` chứa web và worker, `personal-workspace/remotion/` chứa composition dùng chung cho Player/renderer, `personal-workspace/crawlers/` chứa adapter Python. Ba thư mục cùng cấp. Đây là vị trí mục tiêu; chưa tạo Remotion mới hay di chuyển lab `youtube-channel/remotion/`. Cách đóng gói/chia sẻ composition và khóa phiên bản vẫn cần triển khai, chưa tự chuyển monorepo.

Trạng thái đề xuất: nháp → duyệt kịch bản → chuẩn bị tài nguyên → xem bản dựng → render demo → duyệt demo → xuất cuối → kiểm tra kết quả. Lỗi/hủy lưu riêng theo từng job, không tự đánh dấu video đã hoàn thành.

## 7. Kho lưu trữ local và máy chủ

Đề xuất kho ngoài Git với các nhóm `uploads/`, `generated/`, `audio/`, `previews/`, `exports/`, `temporary/`; lưu theo project ID/revision/job để không ghi đè. Database giữ metadata/hash/nguồn; web phục vụ file có kiểm quyền và hỗ trợ tua video. Font/model đã cài được quản lý riêng.

Chưa chốt đường dẫn tuyệt đối hoặc hệ điều hành của máy dual Xeon. Đề xuất SSD cho OS/database/file tạm và ổ dung lượng lớn cho media; backup sang ổ/máy khác, thử restore cả database lẫn file. Không dùng RAID thay cho backup. Không tự xóa đầu ra đã duyệt khi dọn cache.

32 GB RAM là căn cứ lập thử nghiệm, chưa đủ để cam kết tốc độ. Cần mã CPU, GPU/VRAM và khả năng đồ họa, ổ, hệ điều hành, tốc độ upload, nhu cầu truy cập ngoài nhà. Chạy benchmark một video thật cho từng pipeline trước khi chốt concurrency; Blender EEVEE cần xác minh môi trường đồ họa phù hợp, không suy ra có hai CPU là render nhanh.

Không cần thuê VPS trong phương án đầu nếu máy đáp ứng thử nghiệm và có thể chạy khi cần. Truy cập LAN trước, chọn phương án từ xa sau. Mất điện/mạng hoặc tắt máy sẽ làm web/job gián đoạn; cần startup tự động và phục hồi job. Muse hiện mở Chrome có giao diện nên thiết kế phiên desktop riêng nếu máy chủ chạy headless. Chưa cài OS/hypervisor, mở cổng hoặc đổi cấu hình máy.

## 8. Thứ tự triển khai đề xuất

- [ ] Chốt máy chủ, truy cập, kho file, quyền và key dùng chung/cá nhân.
- [ ] Chốt hợp đồng scene/asset/revision/job, preset giọng/font và một pipeline đầu tiên.
- [ ] Làm một luồng mẫu: **kịch bản nhập tay → giọng → composition mẫu → preview → demo → duyệt → final**. Đề xuất dùng mẫu tin tức dạng chữ/hình để tránh phụ thuộc phiên Muse ở bước đầu; cần xác nhận lại lựa chọn.
- [ ] Bổ sung AI tạo kịch bản, thư viện tài nguyên và Gemini tạo ảnh; báo giá/giới hạn trước tác vụ trả phí.
- [ ] Tích hợp Muse: login, profile lock, tạo lại từng cảnh, xử lý hết phiên và phiên trình duyệt từ xa nếu cần.
- [ ] Tích hợp vietsub/OCR/dịch/thuyết minh sau khi sửa các giới hạn ở mục 4.2.
- [ ] Tích hợp Blender theo template đã nghiệm thu; mở rộng mẫu riêng sau.
- [ ] Đo tải, backup/restore, phục hồi job; hoàn thiện vận hành và tài liệu.

## 9. Nghiệm thu và điểm cần duyệt tiếp

**Nghiệm thu:** cấu hình một video hoàn toàn từ web; không phải sửa file code cho các trường đã công bố hỗ trợ; xem preview và demo đúng revision; final chỉ xuất sau thao tác chốt; có thể phục hồi sau lỗi; tài nguyên/key/profile không lộ cho người không có quyền. Kiểm tra mobile, song ngữ, theme, typecheck/lint/build và test quyền/job quan trọng; integration chỉ chạy trên database test riêng.

**Còn bàn:** cấu hình máy, chạy 24/7 hay theo nhu cầu, người dùng nào được chạy job, provider/model/giọng, ngân sách, giới hạn độ dài/độ phân giải, upload tối đa, thời hạn lưu, backup, pipeline đầu tiên, cách chia source và login Muse từ xa. Chi phí Remotion/provider/Muse phải xác minh theo điều kiện hiện hành trước khi triển khai; chưa có báo giá tổng.

Không tự đăng, upload, lên lịch đăng hoặc bình luận YouTube. Người dùng tự thực hiện sau khi xem và tải video cuối.

## 10. Nhật ký bàn bạc

| Ngày | Nội dung | Trạng thái |
|---|---|---|
| 2026-11-09 | Mọi cấu hình sản xuất thao tác trên web; Remotion nhận dữ liệu để dựng/render; preview/demo trước khi xuất cuối | Nhu cầu đã xác nhận |
| 2026-11-09 | Kho local và PC dual Xeon 32 GB thay VPS thuê | Phương án cần khảo sát phần cứng |
| 2026-11-09 | Đối chiếu bốn pipeline; phân cấu hình web, quản trị và phần cần sửa/xây mới | Đề xuất chờ duyệt |
| 2026-11-09 | Pipeline đầu tiên: AI / Muse (thay đề xuất tin tức ở mục 8) | Đã xác nhận |
| 2026-11-09 | Tạm chạy trên máy hiện tại (Windows dev); chưa chốt máy dual Xeon | Đã xác nhận |
| 2026-11-09 | Chưa cần chạy 24/7 hay truy cập từ xa | Đã xác nhận |
| 2026-11-09 | API key: mỗi người tự thêm key của mình | Đã xác nhận |
| 2026-11-09 | Mọi cấu hình theo từng tài khoản, kể cả đăng nhập Muse (mỗi tài khoản một profile Chrome riêng; hiện code dùng một profile chung `claude-storage-local/muse-profile`) | Đã xác nhận |
| 2026-11-09 | `youtube-channel` là phòng lab, được thử tự do. Code chạy thật (worker, adapter Muse, composition mẫu) đặt trong `personal-workspace`; phần nào đã ổn ở lab thì chép sang, không import chéo. Thay cho đoạn "chưa quyết định di chuyển thư mục" ở mục 6 | Đã chốt |

## 11. Xem trước video (gộp từ `youtube-studio-preview-plan.md` ngày 2026-11-10)

Người dùng đã xác nhận cần xem cả bản dựng và video đầu ra; phương án triển khai còn chờ duyệt. Đây là module của Personal Workspace, không phải YouTube Studio của Google. Spec Muse mục 8 đã chọn hai tab "Bản dựng" (Player) và "Video đã render".

### 11.1 Yêu cầu

Trang chi tiết video cần có khu vực Preview ngay trong web, với hai chế độ:

| Chế độ | Nội dung muốn xem | Hướng tích hợp đề xuất |
|---|---|---|
| Bản dựng | Cảnh, chữ, âm thanh và chuyển động trước khi render | Remotion Player với composition được chọn |
| Video đầu ra | File video đã render hoặc xử lý qua quy trình Remotion/FFmpeg | Trình phát video của trình duyệt |

FFmpeg là công cụ xử lý video được nhắc tới trong cuộc trao đổi. Yêu cầu này không có nghĩa phải chạy FFmpeg trong trình duyệt. Cần kiểm tra pipeline thực tế trước khi chọn cách kết nối.

### 11.2 Trải nghiệm đề xuất

- Hai tab: **Bản dựng** và **Video đã render**, tên được dịch theo ngôn ngữ của app.
- Có phát/tạm dừng, tua, thời lượng và điều chỉnh âm lượng; toàn màn hình khi trình duyệt hỗ trợ.
- Hiển thị rõ phiên bản đầu vào của bản dựng và phiên bản video đầu ra; cảnh báo khi video đầu ra thuộc bản cũ.
- Có trạng thái chưa có bản dựng, chưa render, đang tải và lỗi tải; không tự tạo dữ liệu hoặc tiến độ giả.
- Bản đầu chỉ xem trước, chưa bao gồm trình chỉnh sửa timeline hoặc nút chạy render trên web.

### 11.3 Các bước sau khi duyệt

- [ ] Khảo sát composition, props, font, âm thanh, phụ đề và file đầu ra đang có trong `youtube-channel`; đọc quy tắc và skill Remotion trước khi khảo sát kỹ thuật.
- [ ] Kiểm tra tài liệu Remotion Player hiện hành, tương thích React/Next.js và giấy phép theo cách sử dụng thực tế.
- [ ] Chọn một video mẫu và xác định composition có chạy được trong Player hay cần tách phần phụ thuộc môi trường render.
- [ ] Chốt nơi lưu/cấp quyền truy cập tài nguyên và video; không giả định website từ xa đọc được đường dẫn local.
- [ ] Chốt cách nhận diện phiên bản, cách đưa bản dựng và file đã render vào trang chi tiết video.
- [ ] Triển khai hai chế độ xem và xử lý lỗi; kiểm tra desktop/mobile, bàn phím, tiếng Việt/Anh và Light/Dark.
- [ ] Đối chiếu hình, thời điểm chuyển cảnh, phụ đề và âm thanh giữa bản xem trước và video đầu ra; ghi rõ khác biệt nếu có.

### 11.4 Điểm còn bàn

| Điểm cần chốt | Các lựa chọn cần đánh giá |
|---|---|
| Nơi dùng web | Chỉ máy cá nhân hay truy cập từ xa |
| Tài nguyên | File local qua dịch vụ có kiểm quyền, upload thủ công hoặc kho file riêng tư |
| Composition | Chọn một số composition đã kiểm tra hay hỗ trợ nhiều dự án |
| Cập nhật | Nhập từng phiên bản thủ công hay tự động đồng bộ |
| Render | Tiếp tục chạy ngoài web; nếu cần nút render trên web thì lập phạm vi worker riêng |
| Chi phí | Giấy phép Remotion theo điều kiện hiện hành, lưu trữ/băng thông và máy render nếu bổ sung |

Không khẳng định bản xem trước giống tuyệt đối video render trước khi kiểm tra với pipeline thực tế. Không chạy code composition tùy ý có quyền truy cập secret hoặc dữ liệu thật.

### 11.5 Tiêu chí nghiệm thu

- Mở một video mẫu và xem được cả bản dựng lẫn file đầu ra trong trang chi tiết.
- Tua và phát âm thanh hoạt động; kiểm tra phụ đề, font và tỷ lệ khung hình.
- Tải lỗi hoặc thiếu file có thông báo và cách thử lại.
- Người không có quyền không truy cập được tài nguyên/video qua URL trực tiếp.
- Ghi rõ phiên bản đang xem; có thể phân biệt bản dựng mới với video đầu ra cũ.
- Mobile không tràn ngang; nội dung quản lý video vẫn dùng được khi player lỗi.
