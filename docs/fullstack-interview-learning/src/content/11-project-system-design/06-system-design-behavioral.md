Bạn có thể dùng một dự án trong CV để mở đầu câu trả lời, rồi chuyển sang đề thiết kế mà người phỏng vấn đưa ra. Bài này luyện hai thiết kế full stack theo domain đã làm, cách trình bày đóng góp cá nhân và cách kể một tình huống behavioral. Hai đề thiết kế dùng giả định riêng để bạn có thể tính tải, chọn cơ chế xử lý lỗi và giải thích các quyết định ngay trên bảng.

## objectives

- Đi từ yêu cầu đến ước lượng, API, mô hình dữ liệu, thành phần, lỗi và observability trong một bài design.
- Ước lượng được peak request, dung lượng kết quả và mức đồng thời của worker từ các giả định có đơn vị.
- Vẽ được kiến trúc đọc dashboard theo cặp tiền tệ và kiến trúc theo dõi job tạo ảnh.
- Trình bày một dự án theo bối cảnh, phần việc, một quyết định và cách xác nhận kết quả thực tế.
- Nói được phần tự giới thiệu 60–90 giây bằng tiếng Việt và tiếng Anh, rồi kể một câu chuyện STAR có bằng chứng.

## vocabulary

| Technical Term | American IPA | Nghĩa tiếng Việt | Ý nghĩa kỹ thuật |
|---|---|---|---|
| functional requirement | /ˈfʌŋkʃənəl rɪˈkwaɪɚmənt/ | yêu cầu chức năng | Hành động và kết quả người dùng cần |
| throughput | /ˈθruˌpʊt/ | thông lượng | Số đơn vị công việc xử lý trong một đơn vị thời gian |
| concurrency | /kənˈkɝənsi/ | mức đồng thời | Lượng công việc đang chạy hoặc đang chờ xử lý cùng lúc, tùy đại lượng đang đo |
| freshness | /ˈfrɛʃnəs/ | độ mới | Khoảng cách giữa thời điểm dữ liệu nguồn và thời điểm người dùng tiêu thụ |
| retention | /rɪˈtɛnʃən/ | thời gian lưu | Thời hạn giữ dữ liệu để đọc lại, kiểm tra hoặc khôi phục |
| snapshot | /ˈsnæpˌʃɑt/ | ảnh chụp trạng thái | Dữ liệu được cố định theo một mốc hoặc version |
| backpressure | /ˈbækˌprɛʃɚ/ | hãm tải | Hạn chế tốc độ nhận hoặc phát việc khi phía tiêu thụ bão hòa |
| retry | /ˌriˈtraɪ/ | thử lại | Thực hiện lại một thao tác theo chính sách có giới hạn |
| observability | /əbˌzɝvəˈbɪləti/ | khả năng quan sát | Suy ra trạng thái hệ thống từ tín hiệu như metrics, logs và traces |
| trade-off | /ˈtreɪdˌɔf/ | đánh đổi | Chi phí và lợi ích khi chọn một phương án kỹ thuật |
| evidence | /ˈɛvədəns/ | bằng chứng | Dữ kiện để kiểm tra một kết quả hoặc phần đóng góp |

## fundamentals

### WHAT: Hai dạng câu hỏi trong buổi phỏng vấn

Trong system design, người phỏng vấn đưa một bài toán và muốn thấy cách bạn chốt yêu cầu, dự báo tải, chọn thiết kế và phản ứng khi giả định đổi. Trong project presentation, họ muốn hiểu dự án thật và phần bạn trực tiếp đóng góp. Với CV này, có thể kể việc xây frontend Smart Exchange và việc làm cả Next.js lẫn NestJS ở Smart Hub. Khi chuyển sang bài toán giả định, nói «Với yêu cầu này, đây là thiết kế tham khảo tôi đề xuất» rồi ghi giả định trên bảng.

### WHY: Ràng buộc quyết định cấu trúc hệ thống

Dashboard có thể cần phản hồi nhanh dù nguồn dữ liệu vừa trễ. Tạo ảnh có thể cần giữ yêu cầu qua lần refresh dù người dùng chấp nhận chờ lâu hơn. Nếu chỉ nêu tên công nghệ, người nghe chưa thấy cam kết bạn đang giữ. Chốt cụ thể như «chỉ hiển thị dữ liệu cũ kèm mốc cập nhật» hoặc «refresh trang vẫn thấy đúng job đã gửi» để làm rõ cách thiết kế đáp ứng yêu cầu.

### HOW: Đi qua bảy bước, rồi diễn tập một lỗi

| Bước | Điều cần làm rõ | Đầu ra để vẽ hoặc nói |
|---|---|---|
| Yêu cầu | Ai dùng, làm gì, chấp nhận trễ bao lâu, dữ liệu nào phải nhất quán? | Hai luồng chính, giới hạn phạm vi, một mục tiêu vận hành giả định |
| Ước lượng | Bao nhiêu người đồng thời, tần suất đọc/ghi, burst, kích thước và retention? | Công thức có đơn vị, một phép kiểm trực giác và một giả định cần đo lại |
| API | Client gửi gì, nhận gì, retry thế nào và theo dõi trạng thái ở đâu? | Một hợp đồng đọc và một hợp đồng ghi, ví dụ status và trường bắt buộc |
| Dữ liệu | Thực thể có khóa và phạm vi nào, quan hệ nào cần nhất quán? | Khóa, trường version hoặc timestamp, nguồn dữ liệu chuẩn |
| Thành phần | Ai phục vụ đường đọc, ai làm tác vụ nền, chỗ nào áp hạn mức? | Sơ đồ luồng chính và ranh giới quyền trên từng lần truy cập |
| Lỗi | Một dependency chậm, process chết hoặc response mất thì dữ liệu và UI ra sao? | Đường phục hồi, điều kiện thử lại, bước xử lý xung đột hoặc giảm tải |
| Quan sát | Tín hiệu gì phân biệt được API chậm với dữ liệu trễ hoặc worker bão hòa? | Metric có đơn vị, log theo mã thao tác và nơi theo dõi cảnh báo |

### Khi nào dùng, khi nào không

- Chọn đường đồng bộ nếu nội dung ngắn và có ngân sách thời gian rõ. Dùng job có trạng thái riêng khi thời gian biến động hoặc cần phục hồi qua mất kết nối. Xem bài 4.7 về hợp đồng REST và xử lý lỗi.
- Chọn module rõ trong một ứng dụng trước khi tách service nếu lưu lượng và ownership chưa đòi hỏi tách. Thêm worker riêng nếu CPU, concurrency hoặc vòng đời công việc cần cách cấp tài nguyên khác với HTTP. Xem bài 6.1 về ranh giới frontend.
- Dùng STAR khi người phỏng vấn hỏi một tình huống đã xảy ra. Với câu hỏi «bạn sẽ làm gì nếu…», nêu giả định và hành động dự kiến, sau đó có thể nối sang kinh nghiệm thật liên quan.

### Hiểu lầm thường gặp

- Số người online, RPS và số job đang chạy có đơn vị khác nhau. Cần tần suất thao tác và thời gian xử lý để chuyển giữa các đại lượng.
- API trả trong 100 ms vẫn có thể phục vụ dữ liệu nguồn đã cũ nhiều phút. Độ mới cần mốc dữ liệu chứ không chỉ latency của request.
- Một kết quả quan sát được có thể là một test, một PR hoặc thay đổi đã được chấp nhận, nếu đó là việc thực sự xảy ra. Khi thiếu đo lường, kể điều có thể xác nhận và phương pháp đo nếu được hỏi.

## internals

### Thiết kế tham khảo 1: Dashboard rủi ro ngoại hối theo cặp tiền tệ

**Liên hệ CV.** Smart Exchange là SaaS quản lý rủi ro ngoại hối cho công ty và ngân hàng Nhật Bản. CV ghi phần frontend Vue 3 và TypeScript với dashboard amCharts, dải dự báo AI-vote và thiết lập lưu theo cặp tiền tệ. Đề dưới đây tập thiết kế đường đọc dữ liệu và lưu thiết lập. Xem bài 11.3 về câu hỏi dự án và cách hiển thị chart.

- **Yêu cầu giả định.** Người dùng trong tổ chức chọn một cặp để xem dải dự báo theo khoảng thời gian và nhớ thiết lập riêng. Tải biểu đồ có thể dùng bản gần nhất khi nguồn tạm chậm. Sau hai phút kể từ `asOf`, UI gắn nhãn dữ liệu cũ. Giả định mục tiêu API đọc ở p95 dưới 300 ms trong điều kiện hoạt động bình thường. Phần sinh dự báo đứng ngoài phạm vi, coi đầu vào là snapshot dùng được và đến theo từng mốc.
- **Ước lượng giả định.** `600` người đồng thời, mỗi người tải trung bình một lần mỗi `15` giây trong giờ cao điểm, khoảng `40` request đọc/giây. Với response dashboard `20 kB`, lưu lượng ra khoảng `800 kB/s` trước nén và overhead. Nếu tất cả polling cùng giây, có thể dồn tới `600` request trong một giây. Thêm lệch ngẫu nhiên và đo peak thực. Giả định một bộ dự báo dùng chung cho `30` cặp, mỗi cặp một snapshot `20 kB` mỗi phút, giữ `7` ngày: `30 × 1.440 × 7 × 20 kB ≈ 6,05 GB` thô, chưa tính index và bản sao. Nếu dự báo khác theo tổ chức, nhân tải ghi và lưu trữ theo số tổ chức thực sự có bộ dự báo riêng.
- **API và dữ liệu.** `GET /forecasts?pair=USD-JPY&range=1d` trả `asOf`, `snapshotId` và các series cùng snapshot. `GET /me/pair-settings/USD-JPY` trả thiết lập hiện tại và version. `PUT /me/pair-settings/USD-JPY` thay toàn bộ thiết lập ở cặp đó. Có thể dùng ETag và `If-Match` để phát hiện hai tab lưu chồng. `ForecastSnapshot(pair, snapshotId, asOf, publishedAt, series)` giữ dữ liệu đã công bố. `PairSetting(orgId, userId, pair, version, options)` có khóa nghiệp vụ `(orgId, userId, pair)`.
- **Thành phần.** Thành phần nhập dự báo kiểm dữ liệu đủ các series rồi cập nhật con trỏ snapshot hiện hành. Cập nhật con trỏ có điều kiện theo `asOf` hoặc thứ tự do nguồn cấp để bản đến muộn không thay bản mới hơn. API kiểm quyền của tổ chức và cặp trước khi trả snapshot. Cache nội bộ theo cặp, khoảng thời gian và phiên bản áp dụng cho snapshot mà các tổ chức được phép xem có cùng nội dung. Với thiết lập cá nhân, giữ cache theo phạm vi tổ chức, người dùng và cặp, hoặc dùng `Cache-Control: private` để cache HTTP dùng chung không lưu response. Tách hai lượt tải ở UI để chart vẫn mở khi chưa lấy được thiết lập. [RFC 9111, private](https://www.rfc-editor.org/rfc/rfc9111.html#section-5.2.2.7)
- **Lỗi.** Nguồn chậm thì tiếp tục trả snapshot gần nhất trong cửa sổ cho phép và hiển thị `asOf`. Sau ngưỡng tối đa do nghiệp vụ định nghĩa, chuyển sang trạng thái không có dữ liệu sử dụng được. Khi `PUT` gặp xung đột version, hiển thị thiết lập mới để người dùng quyết định giữ hay thay. Giữ ETag nhất quán với representation và đánh giá điều kiện ghi tại server. [RFC 9110, If-Match](https://www.rfc-editor.org/rfc/rfc9110.html#section-13.1.1)
- **Quan sát.** Đo p95 latency đường đọc, tuổi snapshot theo cặp, thời gian từ `asOf` đến publish và tỷ lệ không tải được thiết lập. Nếu latency bình thường nhưng tuổi snapshot tăng, kiểm luồng nhập dữ liệu trước. Tránh đưa ID từng người dùng vào nhãn metric để số chuỗi thời gian không tăng theo số user.

### Thiết kế tham khảo 2: Luồng tạo và chỉnh ảnh nội thất bất đồng bộ

**Liên hệ CV.** Smart Hub là nền tảng AI cho thiết kế nội thất tại Nhật Bản. CV ghi ứng viên triển khai luồng tạo ảnh với upload mặt bằng, chỉ định bố trí nội thất và chỉnh ảnh bằng prompt. Đề này tập cấu trúc job và cách khôi phục khi thao tác kéo dài. Xem bài 11.1 về phần việc dự án.

- **Yêu cầu giả định.** Người dùng upload một mặt bằng, chọn vị trí đồ, gửi tác vụ rồi thấy trạng thái sau khi refresh. Chỉnh ảnh tạo tác vụ mới gắn với ảnh nguồn. Phạm vi là nhận yêu cầu và trả kết quả. Hiệu năng tạo ảnh phụ thuộc worker, nên đặt ngân sách thời gian chờ riêng với latency nhận lệnh.
- **Ước lượng giả định.** Ngày thường có `1.000` job, mỗi job thành công tạo một ảnh `4 MB`, giữ `30` ngày. Giả sử tất cả thành công, kết quả chiếm khoảng `120 GB` thô, chưa gồm ảnh nguồn, các phiên bản khác và bản sao. Trong burst, `120 job/phút = 2 job/s`. Nếu mỗi job giữ một slot trung bình `12 s`, tải duy trì ở `2 job/s` chiếm trung bình `24` slot. Kiểm thêm phần đuôi của thời gian xử lý và giới hạn của worker. Với `8` slot, năng lực trung bình khoảng `40 job/phút`, nên burst một phút làm backlog tăng khoảng `80` job nếu worker chạy đủ công suất và API nhận mọi job.
- **API và dữ liệu.** Ví dụ dùng `POST /image-jobs` với `inputAssetId`, bố trí, prompt và một idempotency key do client giữ khi gửi lại cùng ý định. Trả `202 Accepted` sau khi lưu job để xử lý, kèm `jobId` và URL trạng thái trong body. `GET /image-jobs/{id}` trả `queued`, `running`, `succeeded` hoặc `failed` cùng thông tin phù hợp. Job giữ `ownerId`, `inputAssetId`, tham số đã chốt, `status`, `attempt`, `leaseUntil` và `resultAssetId`. `Asset` giữ owner, tham chiếu lưu trữ và metadata. Ràng buộc duy nhất theo `(ownerId, key)` cùng so fingerprint payload giúp phân biệt retry với việc tái sử dụng key cho yêu cầu khác. [RFC 9110, 202 Accepted](https://www.rfc-editor.org/rfc/rfc9110.html#section-15.3.3)
- **Thành phần.** UI upload và lấy `inputAssetId`, sau đó gửi yêu cầu tạo job. API kiểm người dùng có quyền trên asset đầu vào trước khi ghi job và kiểm quyền sở hữu khi đọc trạng thái hoặc cấp quyền đọc ảnh kết quả. Bản đơn giản dùng bảng job bền vững làm nguồn lấy việc. Worker claim job bằng cập nhật có điều kiện trong một transaction ngắn, rồi xử lý ảnh ngoài transaction. Kho đối tượng giữ nội dung ảnh, DB giữ metadata. UI đưa job ID vào route sau `202` để khi reload vẫn tra được trạng thái, poll có backoff và dừng khi job kết thúc. Nếu nhận lại trang trước khi có mã job, UI cần giữ được key của yêu cầu đang gửi để thử lại cùng key. Với hàng đợi tách riêng, có thể ghi sự kiện outbox cùng transaction lưu job để một tiến trình khác gửi lại khi lần gửi trước thất bại. Consumer vẫn cần xử lý bản giao trùng.
- **Lỗi.** Nếu HTTP timeout sau commit, retry cùng key nhận job cũ. Worker mất kết nối có thể để lease hết hạn. Worker sau tiếp quản với `attempt` mới. Chỉ attempt hiện hành có quyền publish kết quả bằng phép ghi có điều kiện. Ghi ảnh theo key riêng của từng attempt và thu dọn ảnh không còn tham chiếu sau một khoảng an toàn. Hai attempt vẫn có thể cùng chạy tính toán, nên cần giới hạn retry và dùng cơ chế dedup phía xử lý nếu dependency hỗ trợ. Khi hàng đợi đầy, chặn nhận thêm theo quota hoặc ngưỡng tải và trả thời gian chờ nếu có căn cứ.
- **Quan sát.** Đo tuổi job lâu nhất còn chờ, số job theo trạng thái, thời gian xử lý p95, tỷ lệ lỗi theo bước và số retry. Theo dõi `jobId` và trace hoặc correlation ID qua API và worker. Dùng metadata đã giảm nhạy cảm, tránh đưa prompt, nội dung ảnh và URL truy cập tạm thời vào log.

### Mô hình đơn giản hóa và implementation thực tế

Các số ở trên là đầu vào cho bài phỏng vấn. Phép chia và nhân giả định tốc độ trung bình trong từng khoảng. Hệ thống thực cần đo phân phối, burst, tải nền, chi phí serialization và dung lượng thực tế. `202` theo HTTP có nghĩa yêu cầu đã được chấp nhận để xử lý. Cam kết «job đã tồn tại bền vững» là hợp đồng do thiết kế này chọn. Tương tự, lease là cơ chế ứng dụng và kho dữ liệu phải thực thi phép ghi có điều kiện. Bản demo trong bộ nhớ giúp tập trung vào điều kiện đúng hoặc sai, còn crash recovery cần kiểm với kho bền vững. [RFC 9110, 202 Accepted](https://www.rfc-editor.org/rfc/rfc9110.html#section-15.3.3)

## workflow

```graph
title: Thiết kế tham khảo cho dashboard ngoại hối
row: ui[Dashboard và settings]
row: api[API kiểm quyền]
row: data[Snapshot công bố] | settings[Thiết lập cá nhân]
row: ingest[Thành phần nhập dữ liệu]
ui -> api: tải chart và settings riêng
api -> data: lấy snapshot theo cặp
api -> settings: đọc hoặc cập nhật có điều kiện
ingest -> data: công bố snapshot hoàn chỉnh
```

Đọc từ UI xuống API. Đường bên trái đọc snapshot, đường bên phải tải thiết lập trong scope người dùng. Mũi tên từ thành phần nhập dữ liệu đi riêng. Vì vậy, khi dữ liệu nguồn trễ, đường đọc có thể phản hồi nhanh và vẫn báo đúng tuổi dữ liệu.

```seq
title: Thiết kế tham khảo cho tạo ảnh nội thất
actors: Web UI | API | Job Store | Worker | Asset Store
Web UI -> API: Gửi asset ID và idempotency key
API -> Job Store: Lưu job đã xác thực
Job Store --> API: Commit và trả job ID
API --> Web UI: 202 với URL trạng thái
Worker -> Job Store: Claim job với attempt mới
Worker -> Asset Store: Lưu ảnh kết quả của attempt
Worker -> Job Store: Chốt kết quả nếu attempt còn hợp lệ
Web UI -> API: Poll trạng thái bằng job ID
API --> Web UI: Trả trạng thái và kết quả nếu thành công
```

Lần theo job ID từ lần nhận yêu cầu đến poll. Vẽ thêm hai nhánh khi luyện: response `202` bị mất trên đường về và worker cũ hoàn thành sau khi job được giao cho worker khác. Chỉ rõ khóa và điều kiện ghi ở từng nhánh.

### Cách trình bày dự án trong khoảng hai phút

| Thời lượng tập | Nội dung | Dữ kiện có thể dùng |
|---|---|---|
| 20 giây | Domain, thời gian và team | Smart Hub là nền tảng AI cho thiết kế nội thất tại Nhật Bản, từ 07/2025 đến 04/2026. Team gồm 2 frontend, 2 backend, 2 QC |
| 30 giây | Vai trò và phần trực tiếp làm | Frontend/backend developer và frontend reviewer. Thiết lập Next.js monorepo, xây UI hiển thị polygon và NestJS API cho tìm kiếm sản phẩm bằng ảnh |
| 45 giây | Một quyết định mình tham gia, phương án cân nhắc và cách kiểm | Chọn một điểm về cấu trúc frontend, shared code hoặc API mà mình nắm rõ `[điền chi tiết thực tế]` |
| 25 giây | Kết quả, phạm vi hiểu biết và bài học | Kết quả kiểm chứng hoặc thông tin review `[điền chi tiết thực tế]`. Khi được mời thiết kế hệ thống mới, nêu giả định rồi đưa thiết kế tham khảo |

Chuẩn bị trước một hình vẽ có thể công khai, một ví dụ input/output đã bỏ dữ liệu khách hàng, hai quyết định có phương án cân nhắc, một việc tự làm và một việc làm cùng team. Với câu hỏi «hệ thống có bao nhiêu request mỗi giây?», nếu không biết, có thể nói «Tôi chưa có số đo để trả lời chính xác. Nếu đây là bài thiết kế, tôi sẽ ước lượng từ số người đồng thời, tần suất thao tác và kích cỡ payload.»

### Tự giới thiệu 60–90 giây bằng tiếng Việt

«Chào anh chị. Tôi có sáu năm kinh nghiệm phát triển ứng dụng web B2B, chủ yếu cho khách hàng Nhật Bản. Tôi bắt đầu với Angular, sau đó làm Vue rồi React và Next.js. Kinh nghiệm chính của tôi là frontend. Tôi cũng đã đảm nhận các phần backend với NestJS.

Ở Smart Exchange, tôi thiết lập cấu trúc frontend ban đầu. Tôi phát triển giao diện Vue 3 và TypeScript, gồm dashboard có dải dự báo và phần lưu thiết lập theo từng cặp tiền tệ. Tôi cũng viết Playwright test cho luồng quản lý tổ chức thành viên.

Ở Smart Hub, tôi thiết lập Next.js monorepo và làm tính năng tìm sản phẩm bằng ảnh, từ UI hiển thị vùng phát hiện đến NestJS API. Ở PIM, tôi xây màn hình cấu hình và thử nghiệm trích xuất dữ liệu, đồng thời mở rộng dịch vụ ETL. Ngoài phần tính năng, tôi review pull request và hướng dẫn thành viên mới. Khi dùng coding agent, tôi review từng diff. Hôm nay tôi có thể đi sâu vào một tính năng tôi đã làm cả frontend lẫn backend.»

### Tự giới thiệu 60–90 giây bằng tiếng Anh

“Hi, I have six years of experience building B2B web applications, mostly for Japanese clients. I started with Angular, moved to Vue, and later worked with React and Next.js. Most of my work has been on the frontend. I have also worked on backend features with NestJS.

On Smart Exchange, I set up the first frontend structure. I worked on the Vue 3 and TypeScript frontend, including dashboards with forecast bands and saved settings for each currency pair. I also wrote Playwright tests for member organization management.

On Smart Hub, I set up a Next.js monorepo. I built image-based product search, including the screen that shows the detected shapes and the NestJS API behind it. On PIM, I built screens for setting up and testing data extraction. I also extended ETL services. I review pull requests and help train new team members. When I use coding agents, I review each diff. I can walk you through a feature I built across the frontend and backend.”

### Behavioral: Khung STAR để điền dữ kiện thật

| Câu chuyện | Situation | Task | Action | Result và câu hỏi tiếp |
|---|---|---|---|---|
| Review và bất đồng kỹ thuật | PR ở TPS hoặc Smart Hub `[điền chi tiết thực tế]` | Điều gì mình chịu trách nhiệm khi review `[điền chi tiết thực tế]` | Nêu hai phương án, dữ kiện đã xem và cách đi tới quyết định `[điền chi tiết thực tế]` | Kết quả review có thể xác nhận `[điền chi tiết thực tế]`. Nếu tác giả chưa đồng ý, hai bên xử lý thế nào? |
| Hướng dẫn thành viên mới | Một lần onboarding tại TPS `[điền chi tiết thực tế]` | Công việc người mới cần tự làm được `[điền chi tiết thực tế]` | Cách giải thích, giao thử và phản hồi trên phần việc `[điền chi tiết thực tế]` | Dấu hiệu người mới tự thực hiện được `[điền chi tiết thực tế]`. Bạn đổi cách hướng dẫn khi nào? |
| Ước lượng và thay đổi phạm vi | Hạng mục đã estimate bằng story point `[điền chi tiết thực tế]` | Ràng buộc và phần việc cần chốt `[điền chi tiết thực tế]` | Nêu câu hỏi đã đặt, việc nào tách, việc nào phụ thuộc người khác `[điền chi tiết thực tế]` | Mốc hoặc phạm vi được chốt `[điền chi tiết thực tế]`. Bạn báo lại khi giả định đổi ra sao? |
| Sai sót và điều chỉnh | Chọn một lần thực tế có phần mình chịu trách nhiệm `[điền chi tiết thực tế]` | Điều phải khôi phục hoặc làm rõ `[điền chi tiết thực tế]` | Điều mình đã làm ngay, cách tìm nguyên nhân và thay đổi quy trình `[điền chi tiết thực tế]` | Bằng chứng lần sau có phát hiện hoặc ngăn được lỗi `[điền chi tiết thực tế]`. Nếu lặp lại, bạn thay đổi bước nào đầu tiên? |

Khi luyện, dành phần lớn thời gian cho hành động. Nêu một lần mình trao đổi hoặc thay đổi code đủ cụ thể để người nghe hỏi lại. Nếu không có số đo sau thay đổi, dùng kết quả đã quan sát được nếu có, rồi giải thích phép đo mình sẽ bổ sung. Phần «tôi» diễn tả việc cá nhân làm. Phần «team» diễn tả quyết định và kết quả chung.

## code

### Ví dụ 1: Ước lượng tải đọc và burst

Dashboard có `600` phiên đang mở. Tính tải trung bình khi các phiên phân bố đều, rồi so với một nhịp polling đồng loạt trong một giây.

```js run
const sessions = 600;
const secondsBetweenReads = 15;
const responseKb = 20;
const averageRps = sessions / secondsBetweenReads;

console.log("average rps:", averageRps);
console.log("average kB/s:", averageRps * responseKb);
console.log("aligned peak in one second:", sessions);
```
```output
average rps: 40
average kB/s: 800
aligned peak in one second: 600
```

Chia `600` lượt đọc cho `15` giây để có request/giây. Nhân kích cỡ mỗi response với request/giây ra dung lượng mỗi giây. Nếu tất cả đọc cùng một giây, peak theo cửa sổ một giây là `600`, dù mức trung bình vẫn `40`.

**Lỗi thường gặp** Coi `40` RPS đủ để đặt ngưỡng giới hạn cho mọi thời điểm.

**Ứng dụng production** Dùng tần suất đọc thật từ telemetry, bắt đầu poll lệch nhịp và kiểm tải với nhiều client đồng pha để phát hiện giới hạn.

### Ví dụ 2: Cùng công bố các đường của dải dự báo

Hai phần của dải dự báo có thể đến riêng. Mô hình này nhận các phần đã qua kiểm tra định dạng, ghép theo version và chỉ công bố khi cả hai đường có điểm của cùng một version mới hơn. Giả định version là số tăng dần mà nguồn cấp cho một cặp.

```js run
const staging = new Map();
let published = { version: 9, lower: [1.1], upper: [1.2] };

function acceptPart(version, kind, points) {
  if (version <= published.version) return;
  const snapshot = staging.get(version) ?? { version };
  snapshot[kind] = points;
  staging.set(version, snapshot);

  if (snapshot.lower?.length && snapshot.upper?.length) {
    published = snapshot;
    staging.delete(version);
  }
}

acceptPart(10, "lower", [1.05]);
console.log(published.version, published.lower[0], published.upper[0]);
acceptPart(10, "upper", []);
console.log(published.version, published.lower[0], published.upper[0]);
acceptPart(10, "upper", [1.3]);
console.log(published.version, published.lower[0], published.upper[0]);
```
```output
9 1.1 1.2
9 1.1 1.2
10 1.05 1.3
```

Sau khi nhận đường dưới của version `10`, UI vẫn nhận hai đường của version `9`. Đường trên rỗng cũng giữ nguyên bản công bố. Khi nhận đường trên có điểm, cả dải `10` được công bố cùng lúc. Đây là bộ đệm minh họa cho một cặp, với `kind` là `lower` hoặc `upper`. Nếu version `11` đã được công bố rồi version `10` mới đến đủ, guard sẽ bỏ qua phần đến muộn.

**Lỗi thường gặp** Công bố riêng từng đường khi nhận. Chart có thể lấy đường dưới của phiên bản mới ghép với đường trên của phiên bản cũ.

**Ứng dụng production** Kiểm tra hai đường cùng trục thời gian và đúng thứ tự giá trị trước khi publish. Chốt snapshot bất biến và con trỏ hiện hành trong kho bền vững. Đặt thời hạn dọn các phiên bản còn thiếu phần để staging không tăng mãi.

### Ví dụ 3: Tính năng lực lấy việc khi burst đến nhanh hơn worker

Mô hình ở trạng thái ổn định, mỗi slot giữ một tác vụ trong `12` giây. Giả sử arrival và throughput đều trong khoảng đo, bỏ qua thời gian lấp đầy worker lúc bắt đầu.

```js run
const arrivalsPerMinute = 120;
const secondsPerJob = 12;
const slots = 8;
const throughputPerMinute = slots * (60 / secondsPerJob);

console.log("slots for sustained load:", (arrivalsPerMinute / 60) * secondsPerJob);
console.log("jobs per minute with eight slots:", throughputPerMinute);
console.log("extra backlog in one minute:", arrivalsPerMinute - throughputPerMinute);
```
```output
slots for sustained load: 24
jobs per minute with eight slots: 40
extra backlog in one minute: 80
```

Lấy job/giây nhân số giây mỗi job để ước lượng số slot bận. Với tám slot, mỗi slot xử lý trung bình năm job/phút theo giả định. Trong một phút, số đến trừ số hoàn thành cho mức tăng số job chưa hoàn tất, gồm cả job chờ lẫn job đang chạy. Worker thực tế trống hoặc bị quá giới hạn dependency làm kết quả chênh lệch.

**Lỗi thường gặp** Cấp đúng `24` slot rồi coi thời gian chờ bằng không. Nếu tải trung bình bằng năng lực trung bình, biến động nhỏ có thể tạo hàng đợi dai dẳng.

**Ứng dụng production** Đo queue wait và service time riêng. Chọn headroom, quota và điểm giảm tải theo thời gian chờ mà người dùng chấp nhận.

## comparison

| Phương án tham khảo | Ưu điểm | Nhược điểm | Khi dùng |
|---|---|---|---|
| Trả kết quả trong cùng HTTP request | Ít trạng thái UI, dễ hiểu đường thành công | Timeout khi công việc dài, client khó phục hồi nếu mất response | Có thời hạn xử lý ngắn và ổn định |
| Job bền vững và polling có backoff | Theo dõi được sau khi refresh, chịu được thời gian xử lý biến động | Thêm trạng thái, retry và tải đọc tiến độ | Tạo ảnh hoặc xử lý tài liệu kéo dài |
| Đọc snapshot đã công bố | Trả nhanh, các series cùng version | Cần đánh dấu độ mới và xử lý nguồn cập nhật chậm | Dashboard chấp nhận dữ liệu trễ có giới hạn |
| Gọi nguồn cho từng lượt đọc | Có thể lấy dữ liệu mới theo hợp đồng upstream | Latency và lỗi của nguồn lan vào API, tải tăng theo người xem | Nguồn có hợp đồng và năng lực phù hợp với yêu cầu về độ mới |

## questions

### Q: Hãy giới thiệu về bản thân bạn.
> type: fundamental | difficulty: junior | priority: P0 | skills: english, frontend-architecture | project: -

**Ngắn:** Tôi có sáu năm làm web B2B, chủ yếu cho khách hàng Nhật. Thế mạnh của tôi là frontend, từ Angular và Vue đến React và Next.js. Tôi cũng làm NestJS. Ví dụ ở Smart Hub, tôi xây tính năng tìm sản phẩm bằng ảnh từ phần hiển thị vùng phát hiện đến API phía sau.

**Sâu:** Nếu được cho khoảng một phút, dùng mẫu tự giới thiệu và giữ một ví dụ full stack. **Bẫy follow-up.** Khi người nghe hỏi kỹ hơn về API, chỉ ra một endpoint hoặc hành vi mình trực tiếp làm `[điền chi tiết thực tế]` trước khi vẽ hệ thống rộng hơn.

### Q: Bạn bắt đầu một bài system design như thế nào?
> type: fundamental | difficulty: middle | priority: P0 | skills: frontend-architecture, rest-api | project: -

**Ngắn:** Tôi hỏi ai dùng, họ cần làm gì và điều gì xảy ra nếu xử lý chậm hoặc lỗi. Sau đó tôi ghi vài giả định về tải và chọn luồng quan trọng nhất để vẽ từ UI tới dữ liệu. Khi đi qua một lỗi cụ thể, tôi chỉ ra nhu cầu thay đổi thiết kế nếu có.

**Sâu:** Ví dụ, với tạo ảnh tôi hỏi có cần lấy lại job sau refresh và người dùng chờ được bao lâu. Hai câu đó giúp chọn mô hình trả kết quả. **Bẫy follow-up.** Khi người phỏng vấn chưa cho số tải, dùng số giả định và nói công thức để họ có thể sửa đầu vào.

### Q: Yêu cầu chức năng và phi chức năng khác nhau thế nào?
> type: fundamental | difficulty: junior | priority: P0 | skills: frontend-architecture, rest-api | project: -

**Ngắn:** Yêu cầu chức năng nói người dùng làm được gì. Ví dụ, người dùng gửi yêu cầu tạo ảnh và xem trạng thái. Yêu cầu phi chức năng nói hệ thống đáp ứng ở điều kiện nào, ví dụ thời gian trả mã job hoặc số tác vụ có thể nhận trong giờ cao điểm.

**Sâu:** Viết mục tiêu có đối tượng đo, thời gian và phạm vi. p95 nhận job khác với p95 hoàn thành job và cần hai mốc đo riêng. **Bẫy follow-up.** Nếu đặt mục tiêu dưới tải bình thường, nêu cách ứng xử khi quá tải, chẳng hạn từ chối theo quota và hiển thị tình trạng chờ.

### Q: Bạn tự hào nhất về dự án nào?
> type: fundamental | difficulty: middle | priority: P0 | skills: frontend-architecture | project: smart-hub

**Ngắn:** Nếu chọn Smart Hub, tôi sẽ kể tính năng tìm sản phẩm bằng ảnh. Tôi làm phần Next.js hiển thị kết quả phát hiện dạng polygon và NestJS API. Câu chuyện tôi muốn đi sâu là một quyết định khi nối hai phần đó và cách tôi đã kiểm dữ liệu đi qua đúng.

**Sâu:** Chuẩn bị lý do bạn thực sự chọn dự án, một quyết định có phương án được cân nhắc và cách kiểm `[điền chi tiết thực tế]`. **Bẫy follow-up.** Nếu được hỏi backend lưu dữ liệu hoặc triển khai thế nào mà bạn không nắm, phân biệt phần tự xác nhận với phần cần xem lại.

### Q: Từ 600 người đang xem dashboard, ước lượng peak RPS ra sao?
> type: mechanism | difficulty: middle | priority: P0 | skills: frontend-architecture, rest-api | project: -

**Ngắn:** Tôi cần biết mỗi phiên gọi bao nhiêu request và lặp lại mỗi bao lâu. Nếu mỗi người đọc một lần trong 15 giây, trung bình là 40 RPS. Nếu cùng poll trong một giây, peak có thể lên 600, nên tôi sẽ kiểm tra nhịp gọi và khả năng dồn tải.

**Sâu:** Tách lần tải đầu, polling và hành động đổi bộ lọc. Nhân mỗi đường với kích cỡ response để ước lượng băng thông rồi so giả định với số đo nếu có. **Bẫy follow-up.** Nếu chart và thiết lập dùng hai endpoint, cần đếm cả hai nhưng chúng có thể chạy ở tần suất khác nhau.

### Q: Bạn làm gì khi dashboard tải nhanh nhưng dự báo đã cũ?
> type: production | difficulty: middle | priority: P0 | skills: frontend-architecture, rest-api | project: -

**Ngắn:** Tôi sẽ hiển thị thời điểm dữ liệu và báo cũ khi quá ngưỡng nghiệp vụ. Sau đó tôi so mốc dữ liệu nguồn, mốc publish và tuổi cache để khoanh vùng đoạn bị trễ. Nếu dữ liệu đã quá cửa sổ an toàn, UI chuyển sang trạng thái không có dữ liệu dùng được.

**Sâu:** ACL vẫn áp khi trả snapshot dự phòng. Đo latency và tuổi dữ liệu riêng vì cache nhanh có thể làm request tốt trong lúc nguồn ngừng cập nhật. **Bẫy follow-up.** ETag giúp phát hiện nội dung đã đổi theo contract. ETag không cho biết thời điểm dự báo còn đủ mới.

### Q: Vì sao luồng tạo ảnh có thể trả 202 thay vì chờ tới khi xong?
> type: practical | difficulty: middle | priority: P0 | skills: rest-api, frontend-architecture | project: -

**Ngắn:** Nếu việc tạo ảnh có thể lâu, tôi lưu job trước rồi trả `202` với mã và URL trạng thái. Người dùng có thể tải lại trang mà vẫn xem tiến độ. UI chỉ hiển thị ảnh khi trạng thái job báo thành công.

**Sâu:** Trước khi trả `202`, thiết kế này yêu cầu lưu job bền vững. Nếu response bị mất, client thử lại cùng key để lấy cùng job. **Bẫy follow-up.** Chỉ gửi `202` không tự bảo đảm tác vụ có worker nhận hoặc hoàn thành. Cần giám sát backlog, lỗi và thời gian chờ.

### Q: Nếu worker mất lease rồi vẫn trả kết quả, ai được quyền publish ảnh?
> type: mechanism | difficulty: senior | priority: P0 | skills: rest-api, frontend-architecture | project: -

**Ngắn:** Tôi cấp một attempt mới khi giao lại job. Khi ghi kết quả, worker phải chứng minh nó vẫn giữ attempt và lease hiện hành. Worker cũ có thể đã tạo xong ảnh, nhưng ảnh đó không được trỏ vào trạng thái chính nếu điều kiện ghi không còn đúng.

**Sâu:** Ghi kết quả theo ID riêng cho từng attempt. Tại lúc cập nhật job, kiểm trạng thái đang chạy, token attempt khớp và lease còn hiệu lực theo đồng hồ kho dữ liệu. **Bẫy follow-up.** Điều kiện publish ngăn ghi đè kết quả đã chọn. Nếu việc tạo ảnh có chi phí, còn cần giới hạn chạy trùng và quan sát số lần retry.

### Q: Hãy kể về một lần bạn hướng dẫn thành viên mới.
> type: practical | difficulty: middle | priority: P0 | skills: mentoring | project: -

**Ngắn:** Tôi có hướng dẫn thành viên mới ở TPS. Tôi sẽ chọn một lần cụ thể, nói bạn ấy cần tự làm được việc gì, tôi đã hỗ trợ ở bước nào và căn cứ nào cho thấy bạn ấy có thể tự làm tiếp `[điền chi tiết thực tế]`.

**Sâu:** Chuẩn bị một thay đổi trong cách hướng dẫn khi bạn nhận thấy người mới vướng, kèm kết quả quan sát được. Ví dụ chỉ dùng prompt «bạn ấy tự giải thích được bước nào?» để tìm dữ kiện thật. **Bẫy follow-up.** Tách việc mình chỉ cho xem khỏi phần họ tự thực hiện sau đó.

### Q: Bạn xử lý bất đồng khi review code thế nào?
> type: follow-up | difficulty: middle | priority: P0 | skills: mentoring, frontend-architecture | project: -

**Ngắn:** Tôi review và merge pull request ở TPS. Nếu có bất đồng, tôi sẽ chốt tiêu chí trước, như hành vi hiện tại cần giữ hay lỗi nào cần ngăn. Sau đó tôi đề nghị hai bên đối chiếu bằng code hoặc test và nêu điều kiện để chấp nhận từng phương án.

**Sâu:** Để kể một lần thật, điền cụ thể mình nhận xét gì, tác giả phản hồi gì, ai chốt quyết định và PR thay đổi ra sao `[điền chi tiết thực tế]`. **Bẫy follow-up.** Nếu đó là khác biệt về sở thích viết code, xem quy ước team trước khi giữ yêu cầu sửa hoặc chặn PR.

### Q: Nếu được hỏi quy mô vận hành mà bạn chưa từng đo thì trả lời sao?
> type: follow-up | difficulty: middle | priority: P0 | skills: english, frontend-architecture | project: -

**Ngắn:** Tôi sẽ nói tôi chưa có số đo đó. Tôi có thể nói phần mình đã triển khai và cách đã kiểm tra nó `[điền chi tiết thực tế]`. Nếu câu hỏi là ước lượng cho thiết kế mới, tôi sẽ nêu các giả định để tính rồi chỉ ra mình cần đo gì để hiệu chỉnh.

**Sâu:** Nếu được hỏi latency, làm rõ đang nói thời gian API, thời gian render hay thời gian hoàn thành công việc. Đề xuất lấy p50 và p95 theo luồng từ telemetry. **Bẫy follow-up.** Số người dùng hoặc kết quả kiểm trong môi trường lab chỉ áp dụng đúng môi trường đo.

## cases

### Case: Worker cũ ghi kết quả sau khi job đã được nhận lại
> group: race-condition | tech: rest-api, frontend-architecture | priority: P0 | project: smart-hub

#### Scenario
Case minh họa: Worker A đang tạo ảnh thì hết lease. Worker B claim lại, tạo kết quả và lưu. A hoàn thành muộn sau khi B đã publish.

#### Symptom
Job thành công nhưng URL đang trỏ ảnh của B bị A ghi đè. Người dùng có thể thấy ảnh thay đổi giữa hai lần poll.

#### Root Cause
Phép publish chỉ kiểm job ID. A và B dùng cùng ID, còn `attempt` khác nhau.

#### Reproduction
Chạy từng block riêng. Fixture bắt đầu sau lúc B đã publish với attempt `2`. Thử publish attempt `1` và kiểm URL cuối cùng.

#### Debugging
Đối chiếu `jobId`, attempt khi claim và attempt ở đường ghi. Xác nhận hai file ảnh có key riêng và việc đổi kết quả nằm ở con trỏ của job.

#### Tools
Fixture kiểm state, log attempt ID và test tích hợp cho đường claim lại sau hết lease.

#### Solution
Thêm điều kiện attempt vào phép ghi publish ngay tại kho dữ liệu. Ở production còn kiểm trạng thái `running` và lease chưa hết hạn. Fixture cô lập điều kiện attempt theo đúng ca worker cũ.

#### Code Before
```js run
const job = { id: "J1", attempt: 2, result: "image-b" };

function publish(id, attempt, result) {
  if (job.id !== id) return false;
  job.result = result;
  return true;
}

console.log(publish("J1", 1, "image-a"), job.result);
```
```output
true image-a
```

#### Code After
```js run
const job = { id: "J1", attempt: 2, result: "image-b" };

function publish(id, attempt, result) {
  if (job.id !== id || job.attempt !== attempt) return false;
  job.result = result;
  return true;
}

console.log(publish("J1", 1, "image-a"), job.result);
```
```output
false image-b
```

#### Trade-off
Điều kiện ghi bảo vệ kết quả được chọn, nhưng thời gian xử lý và file tạm của A vẫn tốn tài nguyên. Cần cân nhắc heartbeat, hạn retry và việc dọn ảnh mất tham chiếu.

#### Prevention
Kiểm cả thứ tự A hoàn thành trước và sau B khi lease đã được giao lại. Kiểm riêng trường hợp worker báo xong hai lần với cùng attempt.

#### Interview Answer
Tôi sẽ xem worker nào claim lần cuối và ai ghi URL. Trong ví dụ, hai worker có cùng job ID nên worker cũ vẫn ghi đè được. Tôi sẽ lưu attempt và kiểm cả trạng thái lẫn lease trong phép ghi kết quả.

### Case: Banner báo cập nhật mới trong khi nguồn dự báo đã ngừng
> group: reliability | tech: frontend-architecture, rest-api | priority: P0 | project: smart-exchange

#### Scenario
Case minh họa: Nguồn dự báo ngừng cập nhật. API nạp lại cùng một snapshot vào cache sau mỗi lần cache hết hạn.

#### Symptom
Dashboard báo dữ liệu mới, dù snapshot đang hiển thị có `asOf` cách hiện tại năm phút và ngưỡng nghiệp vụ là hai phút.

#### Root Cause
Cờ `stale` tính từ lúc cache nạp bản ghi. Mốc đó đổi mỗi lần reload dù dữ liệu gốc giữ nguyên.

#### Reproduction
Chạy từng block với đồng hồ giả lập theo giây. Đặt tuổi dữ liệu là `300` giây và tuổi entry cache là `5` giây. Hai bản chỉ khác mốc dùng để tính tuổi.

#### Debugging
So `asOf` trong response với thời điểm cache ghi. Lấy một snapshot ID và theo từ nguồn tới API để xem giá trị nào thực sự đổi.

#### Tools
Network panel, log `asOf` và `snapshotId`, biểu đồ tuổi dữ liệu và cache hit rate.

#### Solution
Dùng mốc dữ liệu nguồn theo hợp đồng freshness. Có thể giữ mốc cache để hỗ trợ điều tra riêng.

#### Code Before
```js run
const now = 500;
const entry = { asOf: 200, cachedAt: 495 };
const stale = now - entry.cachedAt > 120;
console.log(stale ? "stale" : "fresh");
```
```output
fresh
```

#### Code After
```js run
const now = 500;
const entry = { asOf: 200, cachedAt: 495 };
const stale = now - entry.asOf > 120;
console.log(stale ? "stale" : "fresh");
```
```output
stale
```

#### Trade-off
Đánh giá theo `asOf` phụ thuộc chất lượng timestamp từ nguồn. Cần quy định độ lệch đồng hồ chấp nhận được và hành vi khi metadata thiếu.

#### Prevention
Viết test cache nạp lại bản cũ. Đặt cảnh báo tuổi dữ liệu độc lập với tốc độ đọc và tỷ lệ cache hit.

#### Interview Answer
Tôi sẽ kiểm tra mốc mà banner dùng. Bản ghi vừa vào cache, nhưng dự báo đã cũ từ trước đó. Tôi tính tuổi từ `asOf` và theo dõi thời gian publish riêng để biết dữ liệu trễ ở đoạn nào.

### Case: Chart biến mất vì request tải thiết lập riêng bị lỗi
> group: reliability | tech: frontend-architecture, rest-api | priority: P0 | project: smart-exchange

#### Scenario
Case minh họa: UI có mặc định để hiển thị chart. Khi mở cặp tiền, request snapshot thành công, còn endpoint thiết lập của người dùng tạm lỗi.

#### Symptom
Trang chặn cả chart, dù dữ liệu dự báo vẫn tải được và có thể hiển thị bằng thiết lập mặc định.

#### Root Cause
UI ghép cả hai lời gọi qua `Promise.all`. Một lỗi từ phần tùy chọn làm promise tổng reject, ngăn đường render đã định.

#### Reproduction
Chạy từng block trên Node.js ở chế độ module. Fixture cho snapshot resolve và thiết lập reject với cùng input.

#### Debugging
Kiểm tra Network panel để nhìn mã trạng thái của hai request. Dừng ở chỗ ghép kết quả và xem nhánh render đã được gọi chưa.

#### Tools
Test với Promise fixture, Network panel và log phân biệt đường chart với đường settings.

#### Solution
Bắt lỗi tải phần tùy chọn tại nơi ghép và dùng thiết lập mặc định. Giữ lỗi của dữ liệu bắt buộc truyền đến nhánh báo lỗi. Trong UI thật, báo nhẹ đang dùng mặc định và ghi telemetry để có thể điều tra.

#### Code Before
```js run
const readForecast = async () => ({ points: 24 });
const readSettings = async () => { throw new Error("settings unavailable"); };

try {
  const [forecast, settings] = await Promise.all([readForecast(), readSettings()]);
  console.log(forecast.points, settings.style);
} catch (error) {
  console.log(error.message);
}
```
```output
settings unavailable
```

#### Code After
```js run
const readForecast = async () => ({ points: 24 });
const readSettings = async () => { throw new Error("settings unavailable"); };

try {
  const [forecast, settings] = await Promise.all([readForecast(), readSettings().catch(() => ({ style: "default" }))]);
  console.log(forecast.points, settings.style);
} catch (error) {
  console.log(error.message);
}
```
```output
24 default
```

#### Trade-off
Mặc định chỉ phù hợp khi settings là tùy chọn trình bày. Nếu settings quyết định dữ liệu nào được quyền xem, server cần áp quyền và UI phải dùng đường lỗi tương ứng. Code mẫu còn chờ request settings settle, nên bản thật có thể render chart trước với mặc định nếu hợp đồng cho phép.

#### Prevention
Kiểm hai lỗi riêng: chart lỗi và settings lỗi. Thêm deadline hoặc timeout cho phần tùy chọn để lỗi chậm cũng không chặn phần chính quá thời gian đã chọn.

#### Interview Answer
Tôi sẽ kiểm từng request thay vì nhìn thông báo lỗi chung. Chart có dữ liệu, chỉ settings bị lỗi. Nếu settings là tùy chọn hiển thị, tôi dùng mặc định với thông báo phù hợp và giữ đường báo lỗi riêng cho dữ liệu dự báo.

### Case: Log API và worker mất liên kết sau lần thử lại
> group: reliability | tech: rest-api, frontend-architecture | priority: P0 | project: smart-hub

#### Scenario
Case minh họa: Một job tạo ảnh gặp timeout khi worker xử lý. Người trực dùng correlation ID từ log API để tìm bản ghi lỗi qua lần retry. Phản hồi API có job ID để tra được luồng theo mã công việc.

#### Symptom
Log API báo nhận job. Log worker báo lỗi timeout nhưng truy vấn theo correlation ID từ API chỉ trả bản ghi đầu tiên.

#### Root Cause
Context đi cùng request lúc nhận việc, nhưng payload job lưu cho worker chỉ có `jobId`. Worker ghi job ID và số attempt, nhưng thiếu correlation ID gốc dùng để tra chung với log request.

#### Reproduction
Chạy riêng hai block. Fixture tạo payload, rồi lọc cả hai bản ghi bằng correlation ID của lần khởi tạo.

#### Debugging
So cấu trúc bản ghi từ API và worker, sau đó kiểm các trường thực sự được lưu khi enqueue. Xác định lần retry dựng payload từ dữ liệu đã lưu hay từ ngữ cảnh request cũ.

#### Tools
Log có cấu trúc, test hợp đồng payload và truy vấn theo `jobId`, attempt và correlation ID.

#### Solution
Giữ correlation ID gốc như metadata của job bên cạnh ID công việc. Context tracing đầy đủ có thể dùng trace propagation với quan hệ phù hợp cho việc async. Mỗi worker attempt vẫn có định danh lần chạy riêng.

#### Code Before
```js run
const request = { correlationId: "C7" };
const job = { jobId: "J9" };
const events = [
  { step: "accepted", jobId: job.jobId, correlationId: request.correlationId },
  { step: "worker-timeout", jobId: job.jobId, correlationId: job.correlationId, attempt: 2 },
];

console.log(events.filter((event) => event.correlationId === "C7").map((event) => event.step).join(","));
```
```output
accepted
```

#### Code After
```js run
const request = { correlationId: "C7" };
const job = { jobId: "J9", correlationId: request.correlationId };
const events = [
  { step: "accepted", jobId: job.jobId, correlationId: request.correlationId },
  { step: "worker-timeout", jobId: job.jobId, correlationId: job.correlationId, attempt: 2 },
];

console.log(events.filter((event) => event.correlationId === "C7").map((event) => event.step).join(","));
```
```output
accepted,worker-timeout
```

#### Trade-off
Thêm dữ liệu truyền qua job cần quy ước sinh ID và schema tương thích với job cũ. ID từng job phù hợp để tra log hoặc trace. Dùng nó làm nhãn metric thường làm cardinality tăng theo lưu lượng.

#### Prevention
Kiểm luồng xuyên qua retry. Xác nhận cả log nhận việc và log của từng attempt tìm được bằng job ID và correlation ID, đồng thời từng attempt vẫn phân biệt được.

#### Interview Answer
Tôi sẽ tra cả theo job ID và mã đi cùng request. Nếu chỉ API có correlation ID, tôi thêm mã đó vào metadata bền vững của job. Khi worker thử lại, tôi dùng cùng mã để nối log và giữ số attempt để xác định lần nào lỗi.

## cv-mapping

| Skill | CV Section | Project | Evidence | Evidence Level | Interview Application |
|---|---|---|---|---|---|
| Frontend Architecture | Technical Skills + Experience | Smart Exchange, Smart Hub | Đề xuất và triển khai kiến trúc frontend, tham gia quyết định kỹ thuật và thư viện. | Có minh chứng dự án | Chuẩn bị một quyết định có dữ kiện. Hai bài system design là kiến thức bổ trợ phỏng vấn. |
| REST APIs | Technical Skills + Experience | Attainia | Mở rộng REST API cho thao tác trong approval workflow. | Có minh chứng dự án | Kể một contract đã làm. Endpoint dashboard và job là kiến thức bổ trợ phỏng vấn. |
| Mentoring | Technical Skills + Experience | TPS Software | Hướng dẫn thành viên mới trong công việc chung. | Có minh chứng dự án | Chuẩn bị một tình huống onboarding đã xảy ra và dấu hiệu tiến bộ quan sát được. |
| English (technical documents) | Languages | — | Đọc và viết tài liệu kỹ thuật bằng tiếng Anh. | Có minh chứng dự án | Tập phần giới thiệu và cách giải thích contract bằng câu ngắn. |

## english

### EN: Can you tell me a little about yourself?

**VI:** Bạn giới thiệu đôi nét về bản thân được không?

**Answer:** I have six years of experience building B2B web applications. I have worked with Angular, Vue, React, and Next.js. I also build backend features with NestJS.

**Answer VI:** Tôi có sáu năm làm ứng dụng web B2B. Tôi đã làm với Angular, Vue, React và Next.js. Tôi cũng xây tính năng backend bằng NestJS.

**Vocabulary:** experience /ɪkˈspɪriəns/ kinh nghiệm, feature /ˈfitʃɚ/ tính năng

**Grammar:** `I have worked with` dùng hiện tại hoàn thành để kể kinh nghiệm đến hiện tại.

### EN: What would you ask before drawing the system?

**VI:** Bạn sẽ hỏi gì trước khi vẽ hệ thống?

**Answer:** I would ask who uses the system and what they need to do. I would also ask how long they can wait for a result.

**Answer VI:** Tôi sẽ hỏi ai dùng hệ thống và họ cần làm gì. Tôi cũng hỏi họ có thể chờ kết quả bao lâu.

**Vocabulary:** system /ˈsɪstəm/ hệ thống, result /rɪˈzʌlt/ kết quả

**Grammar:** `How long + chủ ngữ + động từ` trong câu hỏi gián tiếp có thứ tự `how long they can wait`.

### EN: How do you estimate read traffic for a dashboard?

**VI:** Bạn ước lượng tải đọc của dashboard thế nào?

**Answer:** I count the users who are active at the same time. Then I estimate how often each user sends a request. I also check what happens if many users send requests at once.

**Answer VI:** Tôi đếm người dùng hoạt động đồng thời. Sau đó tôi ước lượng mỗi người gửi yêu cầu thường xuyên thế nào. Tôi cũng kiểm tra điều xảy ra nếu nhiều người gửi cùng lúc.

**Vocabulary:** estimate /ˈɛstəˌmeɪt/ ước lượng, traffic /ˈtræfɪk/ lưu lượng

**Grammar:** `Who are active` là mệnh đề quan hệ bổ nghĩa cho `the users`.

### EN: How can users find their image job after a page reload?

**VI:** Người dùng tìm lại job tạo ảnh sau khi tải lại trang thế nào?

**Answer:** The server can save the job and return a job ID. The page can keep that ID in its URL. After a reload, it can use the ID to get the current status.

**Answer VI:** Server có thể lưu job và trả mã job. Trang có thể giữ mã đó trong URL. Sau khi tải lại, trang dùng mã để lấy trạng thái hiện tại.

**Vocabulary:** save /seɪv/ lưu, status /ˈstætəs/ trạng thái

**Grammar:** `Use something to do something` diễn tả dùng một thứ để làm một việc.

### EN: How would you show that a forecast is out of date?

**VI:** Bạn sẽ hiển thị dự báo đã cũ như thế nào?

**Answer:** I would show the time of the forecast. If the data is older than the limit, I would mark it as out of date.

**Answer VI:** Tôi sẽ hiển thị thời điểm của dự báo. Nếu dữ liệu cũ quá ngưỡng, tôi sẽ đánh dấu là đã cũ.

**Vocabulary:** forecast /ˈfɔrˌkæst/ dự báo, limit /ˈlɪmət/ ngưỡng

**Grammar:** `Older than` là cấu trúc so sánh hơn.

### EN: How do you know if a new team member can work on their own?

**VI:** Bạn biết thành viên mới đã có thể tự làm việc bằng cách nào?

**Answer:** I would ask them to explain the steps in their own words. Then I would let them try a small task and review what they did.

**Answer VI:** Tôi sẽ đề nghị họ giải thích các bước theo cách hiểu của mình. Sau đó tôi cho họ thử một việc nhỏ và xem lại phần họ đã làm.

**Vocabulary:** explain /ɪkˈspleɪn/ giải thích, review /rɪˈvju/ xem lại

**Grammar:** `On their own` diễn tả việc tự làm. `In their own words` nói về cách diễn đạt của chính họ.

### EN: What would you say if you did not know the production traffic?

**VI:** Bạn sẽ nói gì nếu chưa biết tải thực tế của hệ thống?

**Answer:** I would say that I do not have that number. I can explain what I built. For a design question, I can state my assumptions and estimate the traffic from those numbers.

**Answer VI:** Tôi sẽ nói mình chưa có số liệu đó. Tôi có thể giải thích phần mình đã xây dựng. Với câu hỏi thiết kế, tôi có thể nêu giả định và ước lượng tải từ những con số đó.

**Vocabulary:** assume /əˈsum/ giả định, number /ˈnʌmbɚ/ con số

**Grammar:** `What I built` làm tân ngữ cho `explain` và diễn tả phần đã thực hiện.

## quick-review

### Key concepts

- System design đi qua yêu cầu, ước lượng, API, dữ liệu, thành phần, lỗi và observability. Đi hết một đường thành công rồi thử một lỗi để thấy cần cam kết gì ở client và server.
- Project presentation kể domain, vai trò, quyết định và cách kiểm chứng. Behavioral kể tình huống thật bằng S, T, A, R. Điền dữ kiện và ranh giới trách nhiệm trước khi luyện nói.

### Mechanisms

- Dashboard công bố snapshot nhất quán theo cặp và version, trả `asOf` để UI hiển thị độ mới. Thiết lập cá nhân có phạm vi và đường ghi riêng.
- Tạo ảnh lưu job trước khi trả `202`, nhìn lại bằng job ID và dedup yêu cầu gửi lại theo key. Worker claim bằng lease và attempt, kết quả chỉ publish qua phép ghi có điều kiện.
- RPS đọc xấp xỉ người đang hoạt động nhân tần suất mỗi người. Slot bận trung bình xấp xỉ job/giây nhân giây/job trong điều kiện ổn định.

### Common mistakes

- Dùng số giả định như số vận hành CV. Kể kiến trúc tham khảo như mô tả hệ thống dự án.
- Để cache làm mới timestamp của dữ liệu nguồn. Dùng chung quyền và phạm vi cache giữa snapshot và thiết lập cá nhân.
- Dùng `202` nhưng thiếu đường tra trạng thái. Retry tạo job mới hoặc cho worker cũ ghi lên kết quả sau khi đã giao lại job.

### Production solutions

- Đo tuổi dữ liệu độc lập với latency, kiểm burst riêng với tải trung bình và đặt giới hạn theo cửa sổ tải chấp nhận được.
- Đo queue wait, service time và số lần retry. Dùng correlation ID cho log, theo dõi vòng đời theo job và attempt.
- Tập nói phần giới thiệu trong 60–90 giây. Chuẩn bị một câu chuyện có kết quả quan sát được và một câu trả lời khi chưa có số liệu.

### Interview keywords

- `requirements`, `peak RPS`, `freshness`, `snapshot`, `202 Accepted`, `idempotency key`, `lease`, `observability`, `STAR`.

### Câu hỏi đào sâu

- Nếu một tổ chức cần bộ dự báo riêng, khóa dữ liệu, cache và ước lượng lưu trữ đổi cụ thể ra sao?
- Nếu thời gian tạo ảnh p95 gấp nhiều lần trung bình, bạn sẽ chọn phép đo và điều kiện từ chối tải nào trước khi đổi số worker?
