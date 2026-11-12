# Cấu hình Muse trên web (YouTube Studio)

Ngày: 2026-11-09. Trạng thái: phần 1 (cài đặt AI, thư viện, kịch bản, duyệt cảnh) đã triển khai theo `../../../docs/superpowers/plans/2026-11-09-youtube-studio-muse-part-1-script.md`; phần Muse và ghép/render vẫn đang bàn.

File bàn riêng phần cấu hình của pipeline AI / Muse, pipeline đầu tiên đã chốt. Kế hoạch chung ở `youtube-studio-platform-plan.md` (mục 4.1 và nhật ký mục 10). Căn cứ: đã đọc `../../../youtube-channel/remotion/pipeline/ai-muse/muse_video.py`, `script/example-morning.json` và composition `src/videos/ai/hide-and-seek-by-log/Composition.tsx` ngày 2026-11-09.

Đã chốt liên quan: mọi cấu hình theo từng tài khoản web; mỗi người tự thêm API key; `youtube-channel` là lab, code chạy thật nằm trong `personal-workspace`; tạm chạy trên máy hiện tại, chưa cần truy cập từ xa.

Cột "Hiện tại" là thực trạng code ở lab. Cột "Trạng thái": **đề xuất** (Claude đưa ra, chờ duyệt), **đã chốt** (người dùng xác nhận).

## 0. Chọn loại pipeline (bước đầu tiên)

Yêu cầu của người dùng: trước mọi cấu hình, có một lựa chọn **làm loại pipeline nào**. Chọn xong mới hiện các cấu hình riêng của loại đó (file này là phần của AI / Muse).

| Lựa chọn | Nội dung | Trạng thái |
|---|---|---|
| AI / Muse | Tạo clip bằng Muse theo cảnh rồi ghép Remotion | Đã chốt làm trước |
| Vietsub / thuyết minh | Phụ đề, dịch, lồng tiếng video có sẵn (mục 4.2 kế hoạch chung) | Làm sau |
| Tin tức | Bài báo → kịch bản → giọng → video chữ/hình (mục 4.3) | Làm sau |
| Blender 3D | Mẫu 3D đã hỗ trợ → render (mục 4.4) | Làm sau |

Đề xuất: lựa chọn này nằm ở bước "Tạo video mới"; loại pipeline gắn với video và không đổi sau khi tạo, vì mỗi loại có dữ liệu cảnh khác nhau. Muốn làm loại khác thì tạo video mới.

Các loại chưa làm **hiện mờ, ghi "sắp có"**, không bấm chọn được (đã chốt).

## 1. Đăng nhập Muse (nhiều tài khoản)

Yêu cầu của người dùng: đăng nhập Muse và **đăng nhập được nhiều tài khoản**; bấm đăng nhập thì mở Chrome, login xong thì lưu cấu hình đó.

| Config / thao tác | Ghi chú | Hiện tại | Trạng thái |
|---|---|---|---|
| Danh sách tài khoản Muse của tôi | Mỗi tài khoản web có thể thêm nhiều tài khoản Muse; mỗi cái có tên gợi nhớ do người dùng đặt | Một profile chung `claude-storage-local/muse-profile` | Đã chốt |
| Nút "Thêm / đăng nhập lại" | Worker mở cửa sổ Chrome thật trên máy chạy worker với profile riêng của tài khoản Muse đó; người dùng đăng nhập Meta, đóng cửa sổ là phiên được lưu | Có lệnh `login` (chờ đóng cả trình duyệt) | Đã chốt |
| Trạng thái phiên | Đã đăng nhập / hết phiên / chưa kiểm tra, kèm thời điểm kiểm tra gần nhất; nút "Kiểm tra" mở ẩn và xem còn đăng nhập không | Chưa có | Đã chốt |
| Xóa tài khoản Muse | Xóa thư mục profile, có xác nhận | Chưa có | Đã chốt |
| Tài khoản mặc định | Dùng khi tạo clip nếu không chọn khác | Chưa có | Đã chốt |

Cách lưu (đề xuất): mỗi tài khoản Muse là một thư mục profile Chrome riêng ngoài Git, ví dụ `claude-storage-local/muse-profiles/<user-id>/<muse-account-id>/`. Web không lưu mật khẩu Meta, chỉ có cookie trong profile; không cho tải hay xem profile qua web. Mỗi profile chỉ một job dùng tại một thời điểm (khóa profile), vì hai Chrome cùng mở một profile sẽ lỗi.

Giới hạn: cửa sổ đăng nhập mở trên màn hình của máy chạy worker, nên người dùng phải ngồi ở máy đó. Hợp với quyết định chưa cần truy cập từ xa; khi cần truy cập từ xa thì bàn lại (phiên trình duyệt từ xa có xác thực).

Mục đích (đã chốt): nhiều tài khoản để **xoay vòng dự phòng**; mỗi video chọn **một** tài khoản để chạy (mặc định là tài khoản mặc định).

Lưu ý khi đổi tài khoản giữa chừng: tài khoản mới là cuộc chat mới, nên ảnh mẫu nhân vật/bối cảnh phải đính kèm lại ở cảnh đầu tiên chạy bằng tài khoản đó (code lab chỉ gửi ảnh một lần mỗi lượt chạy). Khi Muse báo "Delivery not confirmed", code lab dừng hẳn để tránh bị khóa; chuyển ngay sang tài khoản khác gửi tiếp có thể làm cả hai tài khoản bị đánh dấu.

Khi tài khoản đang chạy lỗi (hết lượt, hết phiên, bị chặn, hoặc gửi 3 lần không ra video): **worker tự chuyển sang tài khoản kế tiếp; hết tài khoản thì dừng hẳn job** (đã chốt). Cảnh lỗi được gửi lại bằng tài khoản mới, các cảnh đã xong giữ nguyên.

Claude tự quyết (sửa nếu muốn khác): thứ tự chuyển là tài khoản đã chọn cho video, rồi các tài khoản còn lại theo thứ tự trong danh sách; tài khoản đã lỗi không được dùng lại trong cùng job; job ghi lại từng lần chuyển (tài khoản nào, lý do) để xem trên web; tài khoản lỗi vì hết phiên được đánh dấu "hết phiên" ở mục trạng thái.

## 2. Cài đặt chung của tài khoản

| Config | Ghi chú | Hiện tại | Trạng thái |
|---|---|---|---|
| Ngôn ngữ thoại mặc định | Ô select vi / en; chọn sẵn khi tạo video mới, đổi được ở từng video | `--lang` | Đã chốt |
| Thời gian chờ tối đa mỗi clip | Mặc định **3 phút**. Chỉ là mức trần: clip xong lúc nào lấy ngay lúc đó (kiểm tra mỗi 5 giây). Quá giờ thì tải lại trang, gửi lại, tối đa 3 lần | `--timeout`, mặc định 10 phút | Đã chốt |

Người dùng chưa biết Muse tạo một clip mất bao lâu. Claude tự quyết: worker ghi thời gian tạo của từng clip và hiện trên trang job; sau vài video thật thì xem lại mức 3 phút.

## 3. Thư viện nhân vật và bối cảnh

| Config | Ghi chú | Hiện tại | Trạng thái |
|---|---|---|---|
| Nhân vật: tên, mô tả, ảnh mẫu | Thêm/sửa/xóa, dùng lại cho nhiều video | File `characters/<id>.txt` + ảnh cùng tên | Đã chốt |
| Bối cảnh: tên, mô tả, ảnh mẫu | Như nhân vật | File `scenes/<id>.txt` | Đã chốt |
| Danh sách xem lại | Hai danh sách Nhân vật / Bối cảnh, mỗi dòng có ảnh mẫu thu nhỏ, tên, đầu mô tả; bấm vào để xem đủ và sửa | Chưa có (chỉ xem được bằng thư mục file) | Đã chốt |

Đề xuất thêm: mỗi dòng ghi đang dùng trong bao nhiêu video, và chặn xóa khi còn video dùng. Lab hiện có sẵn 7 nhân vật có ảnh (mèo đen, thỏ nâu, chuột hamster, khỉ, đàn kiến đỏ, hải cẩu, rùa bán dưa); người dùng trả lời "ok": Claude hiểu là nhập sẵn các nhân vật/bối cảnh của lab vào thư viện tài khoản của người dùng (chép file, lab giữ nguyên), và đồng ý hai đề xuất trên. Người dùng đã xác nhận cách hiểu này (đã chốt).

## 4. Mỗi video (kịch bản)

| Config | Ghi chú | Hiện tại | Trạng thái |
|---|---|---|---|
| Tên video | Tự đặt `video-muse-ai-{index}`, không trùng; index là số kế tiếp trong tài khoản | `ten` | Đã chốt |
| Nội dung cần làm | Người dùng viết ý tưởng; AI viết kịch bản (cảnh, lời thoại) bằng API key của tài khoản | Viết tay file JSON | Đã chốt |
| Phong cách chung | Một ô nhập, áp cho mọi cảnh (ví dụ "hoạt hình 3D, màu ấm") | `phong_cach` | Đã chốt |
| Tỷ lệ khung | Chọn cho từng video: 16:9 / 9:16 | Viết cứng 1280×720 trong composition | Đã chốt |
| Tài khoản Muse dùng | Ô select một tài khoản từ danh sách mục 1 | Chưa có | Đã chốt |

## 5. Mỗi cảnh

Đã chốt (2026-11-09): cảnh do AI viết từ nội dung người dùng nhập ở mục 4, gọi qua API key người dùng tự thêm. Nhà cung cấp (đã chốt): một endpoint tương thích OpenAI (`POST <base URL>/chat/completions`). Người dùng đang dùng `https://api.shopaikey.com/v1`, model `gpt-5`. Trong cài đặt tài khoản có ba ô: base URL, model, API key. Key chỉ lưu ở backend (mã hóa), web chỉ hiện vài ký tự cuối, không ghi vào Git, manifest hay log.

Cách gọi shopaikey (đọc `https://shopaikey.com/docs/openai-format` ngày 2026-11-09): header `Authorization: Bearer <key>`, body chuẩn OpenAI (`model`, `messages`), có stream, tool calling và ảnh đầu vào (`image_url`, nhận cả data URL base64). Trang không nói gì về `response_format`/JSON schema, nên adapter phải tự kiểm tra JSON AI trả về (sai thì báo lỗi, không lưu). Ví dụ trên trang dùng `gpt-5-mini`; `gpt-5` cần thử bằng `GET /v1/models`. Trang không có giới hạn tốc độ, mã lỗi hay giá (ở `/docs/troubleshooting` và bảng giá, chưa đọc). Bước duyệt (đã chốt): AI viết xong thì dừng ở trạng thái "chờ duyệt"; người dùng đọc, sửa từng cảnh (thứ tự, hành động, nhân vật/bối cảnh, lời thoại, xem prompt cuối) rồi mới bấm gửi Muse. Không có chế độ tự gửi.

| Config | Ghi chú | Hiện tại | Trạng thái |
|---|---|---|---|
| Thứ tự | Kéo thả | Thứ tự trong `canh` | Đã chốt |
| Hành động | Câu chính gửi Muse | `hanh_dong` | Đã chốt |
| Nhân vật, bối cảnh | Chọn từ thư viện | `nhan_vat`, `boi_canh` | Đã chốt |
| Lời thoại | Ai nói, câu vi/en; 1–2 câu ngắn mỗi cảnh | `loi_thoai` | Đã chốt |
| Xem prompt cuối | Chỉ đọc, trước khi gửi | Code tự ghép, chưa có chỗ xem | Đã chốt |
| Tạo / tạo lại cảnh | Tạo lại giữ bản cũ để so | Phải xóa file để tạo lại | Đã chốt |
| Chọn clip dùng để ghép | Khi một cảnh có nhiều bản, chọn một bản; mặc định là bản mới nhất | Chưa có | Đã chốt |

## 6. Ghép video (Remotion)

Phần này là xây mới: hiện mỗi video có composition viết tay; cần một composition mẫu chung đọc dữ liệu cảnh.

| Config | Ghi chú | Hiện tại | Trạng thái |
|---|---|---|---|
| Cắt đầu / cuối clip (từ giây – đến giây) | Ví dụ chỉ lấy 5 giây đầu | Viết cứng `sec` | Đã chốt (tạm) |
| Âm lượng clip | Từng clip, có nút tắt tiếng | Chỉ tiếng clip, không chỉnh | Đã chốt (tạm) |
| Khung hình | Phóng to, dịch khung | Chưa có | Đã chốt (tạm) |
| Phụ đề: chữ + mốc giờ | Sửa trên web | Viết cứng `subs` | Đã chốt (tạm) |
| Chuyển cảnh | Cắt thẳng hoặc hòa mờ, kèm độ dài | `FADE` 0,5 giây cố định | Đã chốt (tạm) |
| Tốc độ | Nhanh/chậm từng clip | Chưa có | Đã chốt (tạm) |
| Kiểu phụ đề | Hiện ô chọn: font, cỡ, màu, nền, vị trí | Viết cứng, Be Vietnam Pro | Đã chốt |
| Nhạc nền | Hiện ô chọn: một file nhạc, âm lượng riêng | Chưa có | Đã chốt |

Người dùng hỏi (2026-11-09): có màn hình để tự sửa clip kiểu FFmpeg không. Đề xuất: không mở lệnh FFmpeg trên web (nhận lệnh tùy ý là lỗ hổng); thay bằng màn hình sửa clip có thao tác cụ thể, xem ngay trên Remotion Player, lưu thành thông số (không cắt đè file gốc). Bản xuất cuối do Remotion render, FFmpeg chỉ chạy bên trong worker khi cần. Người dùng đồng ý dùng Remotion Player để xem và sửa (đã chốt). Người dùng tạm chốt 6 thao tác: cắt đầu/cuối, âm lượng clip, khung hình, phụ đề, chuyển cảnh, tốc độ.

## 7. Không đưa lên web

- Selector giao diện Muse, thời gian chờ 15/30/90 giây, số lần thử lại: chỉnh sai dễ bị Muse chặn tài khoản. Để trong code hoặc trang admin.
- Ô "thời lượng clip": Muse luôn trả khoảng 10 giây; `thoi_luong` và `noi_tiep` hiện chỉ là ghi chú, không điều khiển được. Muốn ngắn hơn thì dùng "cắt clip" ở mục 6.

## 8. Nhật ký

| Ngày | Nội dung | Trạng thái |
|---|---|---|
| 2026-11-09 | Lập danh sách config từ code lab | Đề xuất |
| 2026-11-09 | Đăng nhập Muse nhiều tài khoản: mở Chrome, login xong lưu cấu hình | Đã chốt |
| 2026-11-09 | Ngôn ngữ thoại là ô select; thời gian chờ tối đa mặc định 3 phút. Cần đo thời gian Muse tạo một clip thật: nếu thường quá 3 phút thì mỗi lần quá giờ sẽ gửi lại prompt, có thể tốn thêm lượt Muse | Đã chốt; cần đo |
| 2026-11-09 | Thư viện nhân vật/bối cảnh (tên, mô tả, ảnh mẫu) có danh sách xem lại | Đã chốt |
| 2026-11-09 | Nhiều tài khoản Muse để xoay vòng dự phòng; mỗi video chọn một tài khoản để chạy | Đã chốt |
| 2026-11-09 | Sửa clip trên web bằng màn hình có thao tác cụ thể, xem trên Remotion Player, lưu thành thông số; không mở lệnh FFmpeg | Đã chốt; danh sách thao tác còn bàn |
| 2026-11-09 | Tài khoản lỗi thì tự chuyển sang tài khoản kế tiếp; hết tài khoản thì dừng hẳn | Đã chốt |
| 2026-11-09 | Nhập sẵn nhân vật/bối cảnh từ lab; hiện số video đang dùng, chặn xóa khi còn dùng | Cách hiểu của Claude từ câu "ok" |
| 2026-11-09 | Bước đầu tiên là chọn loại pipeline, rồi mới hiện cấu hình của loại đó | Đã chốt; loại chưa làm hiện mờ ghi "sắp có" |
| 2026-11-09 | Sáu thao tác sửa clip: cắt đầu/cuối, âm lượng, khung hình (phóng to/dịch), phụ đề, chuyển cảnh (cắt thẳng/hòa mờ + độ dài), tốc độ | Đã chốt (tạm) |
| 2026-11-09 | AI viết kịch bản từ nội dung người dùng nhập (API key); tên tự đặt `video-muse-ai-{index}`; tỷ lệ khung chọn theo video; kiểu phụ đề và nhạc nền có ô chọn; xác nhận cách hiểu về lab và thư viện | Đã chốt |
| 2026-11-09 | AI viết kịch bản qua endpoint tương thích OpenAI; cài đặt tài khoản có base URL, model, API key (lưu mã hóa ở backend) | Đã chốt |
| 2026-11-09 | AI viết kịch bản xong thì chờ người dùng duyệt và sửa cảnh, rồi mới gửi Muse | Đã chốt |
| 2026-11-09 | Tạo lại cảnh giữ bản cũ; mỗi cảnh chọn một bản để ghép (mặc định bản mới nhất là Claude tự quyết) | Đã chốt |
| 2026-11-09 | Trạng thái phiên Muse, xóa tài khoản Muse (có xác nhận), tài khoản mặc định, ô phong cách chung | Đã chốt |
| 2026-11-09 | "Delivery not confirmed": dừng hẳn job, không tự chuyển; chạy lại không được thì người dùng tự chọn tài khoản khác. Cảnh gửi 3 lần không ra video: đánh dấu "cần sửa", không chuyển tài khoản. Kịch bản có thoại theo mốc giây cho từng cảnh. Thay cho quy tắc chuyển tài khoản ở mục 1 với hai lỗi này. Chi tiết trong `../../../docs/superpowers/specs/2026-11-09-youtube-studio-muse-pipeline-design.md` | Đã chốt |
| 2026-11-09 | Chưa biết Muse tạo clip mất bao lâu; worker ghi thời gian từng clip để xem lại mức 3 phút | Claude tự quyết |
| 2026-11-10 | Triển khai xong phần 1 (`2026-11-09-youtube-studio-muse-part-1-script.md`): schema + kho lưu ngoài Git, mã hóa API key AES-256-GCM, cài đặt AI + kiểm tra kết nối, thư viện nhân vật/bối cảnh + nhập từ lab, tạo video 16:9/9:16, worker `ai_script` + màn hình duyệt/sửa cảnh, kiểm thử cô lập dữ liệu và chặn rò key | Phần 1 xong |
