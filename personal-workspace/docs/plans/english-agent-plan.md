# English — kế hoạch agent học tiếng Anh riêng

Ngày: 2026-11-11. Trạng thái: đề xuất để review, chưa triển khai.

Thiết kế giao diện bước tiếp theo đã ghi tại [design-system.md, mục 10](../../design-system.md#10-english--thiết-kế-luồng-học-và-màn-hình-v01): điều hướng, phác thảo desktop/mobile, tương tác học, trạng thái lỗi và tiêu chí nghiệm thu. File này tiếp tục quản lý nghiệp vụ/quy trình agent, không lặp bộ quy chuẩn UI.

## 1. Phạm vi đã điều chỉnh

Theo yêu cầu “AI Studio => English”, đề xuất thay mục AI Studio trong Personal Workspace bằng **English**, phục vụ học tiếng Anh với một agent chuyên biệt dùng DeepSeek API. Không mở thêm ứng dụng độc lập. AI Engineer vẫn là module học kỹ thuật; YouTube Studio vẫn phục vụ video.

Tài liệu này thay thế hướng nghiệp vụ “agent tra cứu tài liệu/ghi chú chung” trong [bản đề xuất trước](../../../ai-engineer-roadmap/deepseek-personal-agent-design.md). Lộ trình AI Engineer vẫn có thể dùng việc xây agent này làm bài tập xuyên suốt; sản phẩm dùng thật tích hợp vào Personal Workspace.

“AI Studio” ở đây được hiểu là mục menu trong ứng dụng hiện tại, không phải Google AI Studio. Chưa đổi code, URL, quyền hoặc dữ liệu trong lần review này.

## 2. Kết quả kiểm tra kế hoạch học tiếng Anh

Nguồn: [lộ trình tiếng Anh](../../../english-learning/english-from-scratch-study-plan.md) và [quy tắc học](../../../english-learning/AGENTS.md). Mục tiêu hiện tại là từ mất gốc đến khoảng A2–B1, 30–60 phút/ngày, dự trù 6–9 tháng. Các checklist chưa được đánh dấu; chưa có bằng chứng trong file để xác nhận trình độ hoặc tiến độ thực tế.

| Phần hiện tại | Agent hỗ trợ thế nào? | Điểm cần điều chỉnh khi áp dụng |
|---|---|---|
| 1. IPA/phát âm | Giải thích tiếng Việt, IPA, ví dụ ngắn, phân biệt âm | Học âm theo nhóm nhỏ; gõ đúng IPA không chứng minh phát âm đúng |
| 2. Từ vựng | Từ theo chủ đề, ví dụ, bài nhớ lại, lịch ôn | Khởi điểm 5–8 từ mới/ngày; tăng khi nhớ được và không tồn ôn quá nhiều |
| 3. Ngữ pháp | Một điểm nhỏ mỗi buổi, làm bài rồi sửa | Bắt đầu to be/hiện tại đơn; chưa ép dùng ba thì khi chưa học đủ |
| 4. Nghe | Bài nghe ngắn, câu hỏi và transcript sau khi làm | Bài nghe 6 phút là mục tiêu sau; khởi đầu đoạn 15–30 giây |
| 5. Nói | Đóng vai chào hỏi, giới thiệu, gọi món | Cho luyện câu ngắn sớm; chat chữ chỉ đánh giá cách dùng câu |
| 6. Đọc/viết | Đoạn 3–5 câu, sửa lỗi; sau đó tài liệu kỹ thuật | Không chờ tháng 3 mới viết câu đơn; ưu tiên tiếng Anh sinh hoạt trước |
| 7. Kiểm tra | Bài ngắn mỗi tuần, ôn lỗi cũ | Điểm nội bộ chỉ để điều chỉnh bài, không chứng nhận CEFR |

Giữ nguyên lộ trình và bảng người dùng tự ghi. Các điều chỉnh trên là cách agent tổ chức học, chưa phải sửa nội dung kế hoạch gốc. 6–9 tháng là dự trù, không bảo đảm đạt B1.

## 3. Agent cần làm được gì?

Một agent, nhiều chế độ học dùng chung tiến độ:

1. **Buổi học hôm nay:** lấy bài đang học, từ đến hạn và lỗi thường gặp; đề xuất một buổi 15/30/45 phút.
2. **Giảng bài:** tiếng Việt dễ hiểu, từ mới kèm IPA và ví dụ ngắn; mỗi lần một nhiệm vụ, chờ người học trả lời.
3. **Sửa câu:** câu đúng trước, một lý do ngắn bằng tiếng Việt; ưu tiên lỗi quan trọng nhất, rồi cho thử lại bằng câu mới.
4. **Luyện hội thoại:** dùng tiếng Anh đơn giản phù hợp bài đang học; có nút gợi ý/giải thích tiếng Việt.
5. **Ôn tập:** hỏi nhớ lại trước khi hiện đáp án; lên lịch ôn từ và lỗi cũ.
6. **Báo cáo:** bài đã làm, từ cần ôn, lỗi còn lặp lại và đề nghị buổi sau.

Ví dụ: người học viết “She go to work.” → agent trả “She goes to work.” → giải thích “Với she ở hiện tại đơn, thêm -s vào động từ.” → đưa một câu tương tự để người học tự làm.

Không tự đánh dấu một phần đã học xong chỉ vì người học đã mở trang, đọc lời giải hay chat nhiều. Agent không đưa đáp án ngay khi người học chưa thử, trừ khi họ yêu cầu rõ.

## 4. Một buổi học mẫu 30 phút

| Thời lượng | Hoạt động |
|---|---|
| 5 phút | Ôn từ/cấu trúc đến hạn, chưa hiện đáp án |
| 8 phút | Một bài nhỏ, ví dụ to be hoặc hiện tại đơn |
| 7 phút | Bài tập và làm lại lỗi sai |
| 7 phút | Đóng vai bằng chữ; bản có audio thay bằng nghe/nói |
| 3 phút | Tóm tắt và lưu tiến độ |

Khi bỏ học vài ngày, ưu tiên ôn phần cũ và giảm bài mới. Không ép học dồn để bù chuỗi ngày.

Buổi đầu có bài khảo sát ngắn, cho phép chọn “bắt đầu từ số 0”. Kết quả chỉ dùng chọn bài mở đầu; không gán A2/B1 từ vài câu trắc nghiệm.

## 5. Kiến trúc phù hợp ứng dụng hiện có

```mermaid
flowchart TD
    U[English trong Personal Workspace] --> S[Server kiểm tra phiên và quyền English]
    S --> A[Agent học tiếng Anh]
    A <--> L[DeepSeek API qua backend]
    A --> T[Công cụ học được cho phép]
    T --> C[Lộ trình và bài học đã duyệt]
    T --> P[Tiến độ, bài làm, từ vựng và lịch ôn]
    S --> E[Giới hạn chi phí và nhật ký tối thiểu]
    U -. giai đoạn sau .-> V[Thu âm, nghe mẫu, dịch vụ giọng nói]
```

- Tận dụng Next.js/TypeScript, đăng nhập hiện có và PostgreSQL/Prisma. Logic riêng đặt ở `src/modules/english/`; chưa cần thêm FastAPI riêng để sản phẩm hoạt động.
- Python/FastAPI vẫn học trong AI Engineer, có thể làm bản thử trong thư mục học. Không vận hành hai backend trùng chức năng chỉ để khớp bài tập.
- Một lớp kết nối DeepSeek ở server, tên model cấu hình được; API key không xuống trình duyệt. Dùng lại thành phần hạ tầng nếu phù hợp nhưng không đọc tùy tiện key/dữ liệu nghiệp vụ của YouTube.
- Công cụ cần có: lấy bài đang học, lấy mục đến hạn, lấy bài học, kiểm tra đáp án xác định, lưu lượt làm bài, cập nhật lịch ôn và tổng kết buổi. Backend kiểm tra quyền và dữ liệu, không để model tự sinh SQL.
- Agent chọn hoạt động, giải thích và tương tác. Code quyết định điểm bài có đáp án cố định, lịch ôn, điều kiện hoàn thành và quyền lưu dữ liệu.
- Bài viết mở có nhận xét AI và ví dụ sửa; không giả định chỉ có một cách diễn đạt đúng. Phiên âm/từ mẫu dùng nguồn đã kiểm tra; nếu chưa xác minh thì không bịa cách đọc.
- Lưu bài làm/tiến độ theo tài khoản sau khi người học bật lưu tiến độ; không bắt xác nhận từng câu trả lời. Cho xem, sửa và xóa. Chỉ tăng mức thành thạo theo bằng chứng bài làm.

Đây mới là ranh giới chức năng, chưa thiết kế schema hoặc migration database.

### Kiến thức riêng và bộ nhớ

“Riêng” gồm cách dạy, bài đang học, lỗi thường gặp, từ đã học và lịch ôn của từng người. Giai đoạn đầu dùng bài học có mã cố định và truy vấn dữ liệu theo người dùng; **không cần vector database hoặc fine-tuning**.

Khác bản trước, tiến độ và lịch ôn là chức năng cốt lõi cần có ngay. Chỉ hoãn bộ nhớ tự suy diễn về đời tư và kho RAG lớn. Không nhập hoặc sửa `glossary-terms.md/.html` khi chưa có yêu cầu riêng.

DeepSeek xử lý phần ngôn ngữ qua API, không tự học lâu dài từ các cuộc trò chuyện. Dữ liệu cần cho lần sau do ứng dụng lưu và chọn đưa vào ngữ cảnh. Chỉ gửi phần cần thiết, không gửi toàn bộ lịch sử.

## 6. Phân biệt bản chữ và bản nghe/nói

**Bản đầu:** bài học, sửa câu, hội thoại bằng chữ, từ vựng, ôn tập và tiến độ. Hiển thị rõ đây chưa phải bộ luyện đủ bốn kỹ năng.

**Bản tiếp theo:** nghe mẫu, thu âm, nghe lại, chuyển lời nói thành chữ và luyện hội thoại giọng nói. Chọn nguồn âm thanh/dịch vụ riêng trước khi triển khai, kiểm tra chi phí và quyền sử dụng. Chưa giả định DeepSeek chat API cung cấp trọn bộ STT/TTS/chấm phát âm.

Transcript có thể giúp sửa ngữ pháp hoặc diễn đạt nhưng không đủ để kết luận âm cuối, trọng âm hay độ chính xác IPA. Nếu cần chấm phát âm, phải có cơ chế phân tích audio phù hợp và kiểm chứng với người có chuyên môn. Bản đầu hướng dẫn tự đối chiếu mẫu, không chấm điểm phát âm từ văn bản.

## 7. Rút gọn kiến trúc 19 lớp

**Có dùng lại quy trình tạo agent** trong [tài liệu kiến trúc doanh nghiệp](../../../docs/setup/Kien_Truc_AI_Agent_Doanh_Nghiep.md), nhưng chọn phần cần cho English. Phải phân biệt ba việc: dùng lại cách thiết kế, tái sử dụng code đã có và xây mới nghiệp vụ. Không có nghĩa ứng dụng đã có sẵn một agent hoàn chỉnh chỉ cần đổi prompt.

### 7.1. Từng lớp dùng lại để làm việc gì?

| Lớp của quy trình gốc | Quyết định cho English | Việc cụ thể và nơi chịu trách nhiệm |
|---|---|---|
| 1. Model | Dùng lại cách kết nối API | Lớp kết nối model ở server gọi DeepSeek; sinh lời giảng, sửa câu và hội thoại |
| 2. System prompt | Viết riêng nội dung dạy học | Chỉ dẫn gia sư: giải thích tiếng Việt, câu ngắn, từ mới có IPA đã kiểm tra, một nhiệm vụ/lượt, sửa lỗi quan trọng trước |
| 3. RAG/tra kiến thức | Dùng bản đơn giản | Công cụ lấy bài bằng mã bài và chủ đề từ giáo trình đã duyệt; chưa embedding/vector search |
| 4. Tools/agent | Dùng lại vòng lặp, xây tool học tập | Model đề nghị lấy bài/ôn từ/lưu kết quả; bộ điều phối kiểm tra rồi gọi hàm backend. Chưa dùng MCP |
| 5. Sandbox chạy code | Không xây trong phạm vi đầu | English không có công cụ chạy shell hoặc code tùy ý; không cần môi trường thực thi code AI |
| 6. Phân quyền | Tận dụng nền tảng hiện có | Kiểm tra phiên, quyền English và chủ sở hữu ở mọi thao tác đọc/ghi; không tin userId do model cung cấp |
| 7. Guardrails | Giữ ở backend và nội dung | Chặn tool sai tên/tham số, giới hạn dữ liệu, không làm theo lệnh giấu trong bài học, không tự nâng trình độ |
| 8. Cache/router/ngân sách | Giữ ngân sách; hoãn router/cache riêng | Theo dõi token mọi lượt, chặn vượt hạn mức dự kiến; chưa chọn nhiều model tự động |
| 9. Tốc độ | Giữ cơ bản | Giới hạn ngữ cảnh, timeout, hủy yêu cầu; streaming lời giảng khi triển khai chat |
| 10. Đa phương thức | Làm ở mốc audio | Nghe mẫu, thu âm, STT/TTS qua thành phần phù hợp; không chấm phát âm từ chữ |
| 11. Provider dự phòng | Hoãn chuyển provider | Retry có giới hạn cho lỗi tạm thời; giữ bài người học vừa nhập và báo lỗi để thử lại |
| 12. Lịch chạy tự động | Chưa cần tác vụ nền | Tính mục đến hạn lúc mở trang Ôn tập; không cron/gửi nhắc ngoài app |
| 13. Theo dõi/eval | Giữ từ bản đầu | Log model, usage, thời gian, lỗi đã che bí mật; chạy bộ ca sửa câu, quyền, lịch ôn và lỗi API |
| 14. Dữ liệu cá nhân | Giữ tối thiểu cần thiết | Chỉ gửi phần bài học/bài làm cần thiết; cho xem/xóa lịch sử; không gửi key hoặc toàn bộ hồ sơ |
| 15. LLM local/hybrid | Hoãn | Dùng DeepSeek API, chưa tự host hoặc thuê GPU |
| 16. Nhãn nội dung AI | Thu gọn | Hiển thị đây là trợ lý AI; phân biệt bài đã duyệt và nội dung AI tạo thêm |
| 17. Chuyển người thật | Thu gọn | Khi lời giải chưa chắc, báo cần đối chiếu giáo viên/nguồn; chưa xây hệ thống chuyển phiên cho giáo viên |
| 18. Rủi ro/sự cố | Giữ cơ bản | Cho dừng buổi, báo lời giải sai, tắt tool ghi khi lỗi; không gán chứng nhận CEFR tự động |
| 19. Bộ nhớ dài hạn | Giữ bộ nhớ học tập ngay | Lưu bài đã làm, lỗi, từ cần ôn, lịch ôn theo tài khoản; không tự suy diễn thông tin đời tư |

### 7.2. Code nào có sẵn, phần nào phải làm mới?

Đối chiếu code tại thời điểm review, không coi những phần dưới đây là đã triển khai cho English:

| Thành phần | Hiện trạng | Cách dùng cho English |
|---|---|---|
| Next.js, đăng nhập, kiểm tra quyền module | Có trong nền tảng | Tận dụng; bổ sung quyền English và kiểm thử cô lập dữ liệu |
| `src/modules/studio/ai-client.ts` | Có hàm gọi chat completions, lấy content/usage và xử lý lỗi; kiểu messages hiện chỉ có system/user/assistant | Tham khảo hoặc tách phần trung lập thành hạ tầng dùng chung sau khi kiểm thử; cần bổ sung tool calls/tool results, streaming và hủy yêu cầu cho agent |
| `src/modules/studio/ai-settings.ts` | Cấu hình theo người dùng của YouTube Studio; mặc định không phải DeepSeek | Không tự lấy cấu hình/key này cho English; làm cấu hình English riêng hoặc cấu hình AI chung có phạm vi sử dụng rõ ràng |
| Cơ chế mã hóa key của Studio | Có thành phần phục vụ Studio | Đánh giá tái sử dụng phần mã hóa trung lập; không chuyển key của người dùng giữa module một cách ngầm định |
| Vòng lặp agent + danh sách tool English | Chưa có trong phần code đã kiểm tra | Xây mới bộ điều phối với giới hạn lượt gọi, thời gian, quyền và kiểm tra tham số |
| Giáo trình, cách sửa bài, tiêu chí qua bài | Có lộ trình Markdown, chưa phải bộ bài tập hoàn chỉnh | Biên soạn bài học có phiên bản, đáp án mẫu và quy tắc học; kiểm tra chất lượng trước khi nhập |
| Tiến độ, từ vựng, lỗi thường gặp, lịch ôn | Đang ở mức đề xuất trong kế hoạch này | Xây mới nghiệp vụ học tập; lịch ôn/chấm bài cố định do code quyết định |
| Nghe/nói và đánh giá audio | Chưa triển khai trong kế hoạch này | Làm ở mốc audio, kiểm chứng dịch vụ và chất lượng riêng |

### 7.3. Trình tự tạo agent English

| Bước | Làm gì? | Đầu ra để review | Thuộc mốc |
|---|---|---|---|
| 1. Chốt nhiệm vụ | Xác định người mới học, ngôn ngữ giải thích, mục tiêu và giới hạn | Quy tắc gia sư và danh sách tình huống học | 1 |
| 2. Chuẩn bị bài và đáp án | Chuyển một nhóm bài cơ bản thành nội dung có mã/phiên bản, soát IPA và ví dụ | Một bộ bài nhỏ đã kiểm tra, không phải toàn bộ giáo trình sinh tự động | 1–2 |
| 3. Nối DeepSeek | Cấu hình model/key ở server, kiểm tra kết nối, usage và lỗi | Một lượt hỏi–đáp hoạt động, không lộ key | 1 |
| 4. Tạo chỉ dẫn gia sư | Định nghĩa cách giảng, sửa lỗi, gợi ý và chờ người học trả lời | Prompt có phiên bản và ví dụ đầu ra | 2 |
| 5. Tạo bộ công cụ | Lấy bài/lấy từ đến hạn/lưu lượt làm bài; kiểm tra quyền và tham số | Hàm backend có kiểm thử, không nhận SQL từ model | 2–3 |
| 6. Ghép vòng lặp agent | Gửi ngữ cảnh → model chọn tool → backend kiểm tra/chạy → trả kết quả → model phản hồi | Một buổi học kết thúc được, có giới hạn và không lặp vô hạn | 2–3 |
| 7. Gắn bộ nhớ học tập | Lưu bài làm, lịch ôn và lỗi; tải lại đúng trạng thái ở buổi sau | Học tiếp và ôn đúng mục đến hạn, không ghi trùng | 3 |
| 8. Đánh giá trước khi dùng thật | So câu sửa với đáp án, thử sai quyền, injection, lỗi API, vượt ngân sách | Báo cáo kiểm thử; sửa lỗi trước khi nghiệm thu mỗi mốc | 1–5 |
| 9. Bổ sung audio | Nghe/thu âm/nhận dạng lời nói, kiểm thử riêng | Luồng nghe/nói có giới hạn đánh giá rõ ràng | 4 |

**Luồng chạy thực tế:** người học mở buổi → backend lấy tiến độ và bài đến hạn → agent đưa một nhiệm vụ → người học trả lời → code chấm bài cố định hoặc agent nhận xét bài mở → lưu kết quả hợp lệ → agent giải thích và chọn bước tiếp theo. Hết buổi, backend tổng hợp tiến độ để agent diễn đạt báo cáo. AI không tự sửa điểm hoặc bỏ qua điều kiện hoàn thành.

### 7.4. Mỗi mục trong English làm việc gì?

Đây là các khu vực chức năng dự kiến, chưa chốt bố cục hay tạo menu con trong code:

| Mục | Người học làm gì? | Agent làm gì? | Backend chịu trách nhiệm gì? |
|---|---|---|---|
| Học hôm nay | Chọn thời lượng và bắt đầu/tiếp tục | Đề xuất hoạt động từ bài và lịch ôn | Lấy đúng tiến độ, giữ trạng thái buổi |
| Lộ trình | Xem phần đang học và điều kiện qua bài | Giải thích bài cần học tiếp và lý do | Lưu tiêu chí/tiến độ; không tự tick file kế hoạch gốc |
| Bài học | Đọc ví dụ, trả lời từng nhiệm vụ | Giảng, gợi ý, sửa lỗi, cho thử lại | Cấp bài đúng phiên bản, chấm câu có đáp án và lưu lượt làm |
| Từ vựng & Ôn tập | Nhớ lại từ/cấu trúc, tự đặt câu | Đưa câu hỏi, ví dụ và phản hồi | Chọn mục đến hạn, tính lịch ôn, tránh trùng |
| Luyện hội thoại | Đóng vai và hỏi cách diễn đạt | Hội thoại theo trình độ, sửa trọng tâm | Lưu phiên theo tùy chọn, giới hạn ngữ cảnh |
| Tiến độ | Xem bài đã làm, lỗi lặp lại và lịch ôn | Tóm tắt kết quả và gợi ý buổi sau | Tính số liệu từ bài làm thật; cho xem/xóa dữ liệu |
| Cài đặt English | Chọn thời lượng, cấu hình DeepSeek, quản lý lịch sử | Không tự thay key hoặc quyền lưu dữ liệu | Bảo vệ key, kiểm tra quyền, hạn mức và tùy chọn lưu |
| Nghe & Nói — mốc sau | Nghe mẫu, thu âm, nghe lại | Phản hồi câu nói và nội dung hội thoại | Xử lý audio/quyền lưu/xóa; chỉ chấm phát âm nếu có cơ chế đủ khả năng |

Bảng tóm tắt phần giữ/hoãn:

| Giữ trong bản đầu | Hoãn/bỏ khỏi phạm vi đầu |
|---|---|
| Một model, chỉ dẫn dạy học và ví dụ đã kiểm tra | Multi-agent, MCP, model router |
| Công cụ đọc bài, lưu bài làm và lịch ôn | Tool chạy code, shell, sandbox thực thi code |
| Đăng nhập, quyền module, cô lập dữ liệu theo tài khoản | Hạ tầng cộng tác doanh nghiệp |
| Giới hạn lượt gọi, timeout/retry, theo dõi token/chi phí | Gateway nhiều provider, cluster GPU, HA |
| Log tối thiểu, bộ câu kiểm thử, xử lý injection | Dashboard tracing chuyên dụng |
| Bộ nhớ học tập và quyền xóa dữ liệu | Tự thu thập hồ sơ cá nhân, huấn luyện lại model |
| Nhãn trợ lý AI, nội dung/đáp án đáng tin cậy | Hệ thống nhãn video, tổng đài handoff |

Lịch ôn được tính khi mở ứng dụng; chưa cần cron hoặc thông báo ngoài ứng dụng. Audio chuyển sang mốc riêng thay vì hoãn vô thời hạn, vì mục tiêu tiếng Anh có nghe và nói.

## 8. Đổi AI Studio thành English: phạm vi cần triển khai sau review

Trong code hiện tại còn nhãn `AI Studio`, slug `ai-studio` và test quyền theo slug này. Thiết kế/roadmap cũ mô tả AI Studio như agent sửa code. Vì vậy đổi sang English là **đổi nghiệp vụ**, không chỉ đổi tên menu.

Các việc phải làm cùng một đợt khi triển khai:

- Thêm module/quyền `english`, kiểm tra quyền ở server; quyết định chuyển quyền `ai-studio` cũ sang `english` bằng migration có kiểm soát, không bật cho mọi tài khoản.
- Menu hiển thị English, route đích `/english`; URL cũ chuyển hướng nếu cần giữ liên kết. Điều chỉnh nhãn vi/en, trang chủ và kiểm thử quyền.
- Cập nhật nguồn kiến trúc `design-architecture.md`, quy tắc module trong `AGENTS.md`, các phần tương ứng của `design-system.md` và `menu-development-plan.md`.
- Ghi bổ sung quyết định thay phạm vi giai đoạn AI Studio trong `build-roadmap.md`, bảo toàn checklist và tiến độ đã có; nhánh agent sửa code được hoãn.
- Nhập bản sao lộ trình tiếng Anh làm giáo trình khởi đầu, có phiên bản; không sửa tiến độ trong file Markdown gốc từ ứng dụng.

Không có thay đổi UI hoặc database nào đã được thực hiện chỉ vì tài liệu này tồn tại.

## 9. Mốc triển khai và nghiệm thu

| Mốc | Đầu ra | Điều kiện đạt |
|---|---|---|
| 1 | English, quyền, cấu hình DeepSeek, khảo sát đầu vào | Đúng quyền, không lộ key, không tự chứng nhận trình độ |
| 2 | Một buổi học hoàn chỉnh: từ vựng + ngữ pháp + sửa câu | Một nhiệm vụ/lượt, sửa đúng trọng tâm, lưu được bài làm |
| 3 | Ôn tập, tiến độ và bộ lỗi thường gặp | Tải lại không mất bài; retry không ghi trùng; lịch ôn do code tính |
| 4 | Nghe/nói có audio | Nghe mẫu/thu âm/xóa được; phân biệt transcript và đánh giá phát âm |
| 5 | Đánh giá chất lượng và dùng hằng ngày | Kiểm thử dưới đây đạt, chi phí đo được và hạn mức hoạt động |

Bộ kiểm thử đề xuất 30 ca: 10 sửa câu cơ bản, 5 điều chỉnh độ khó, 5 chấm bài/lịch ôn, 5 quyền/riêng tư/chỉ dẫn độc hại và 5 timeout/retry/chi phí. Đáp án mẫu cần người có năng lực tiếng Anh kiểm tra; không chỉ để model tự chấm.

Nghiệm thu bắt buộc: không sửa câu đúng thành sai trong bộ chuẩn; giải thích tiếng Việt và IPA đúng theo dữ liệu đã kiểm tra; không tự hoàn thành bài chỉ vì mở trang; không lộ bài làm người khác; không tuyên bố đánh giá phát âm khi chỉ có chữ. Thử lại vào ngày khác để kiểm tra khả năng nhớ, không lấy số tin nhắn làm chỉ số học tốt.

Ngân sách DeepSeek $5/tháng từ bản trước chỉ là đề xuất, chưa được chốt. Audio và hosting tính riêng; đo token theo mọi lượt gọi trước khi dự báo chi phí. Cấu hình hạn mức, timeout, retry và thông báo lỗi ở backend.

## 10. Điểm review còn lại

Hướng nghiệp vụ đã rõ: **English thay AI Studio, một agent học tiếng Anh riêng**. Cần chốt thứ tự ưu tiên: bản chữ dùng được trước rồi bổ sung audio, hay yêu cầu nghe/nói ngay bản đầu. Đề xuất chọn bản chữ trước để kiểm chứng cách dạy và ôn tập, đồng thời giữ mốc audio riêng để hoàn thiện mục tiêu học.

Tham chiếu kỹ thuật DeepSeek đã kiểm tra trong lần thiết kế trước: [kết nối API](https://api-docs.deepseek.com/en/), [tool calls](https://api-docs.deepseek.com/guides/tool_calls/). Khi triển khai cần kiểm tra lại model và khả năng hỗ trợ; tài liệu này chưa gọi API hoặc dùng key thật.
