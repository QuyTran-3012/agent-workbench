# Business Flow — Nhà Thầu Miền Tây

**Ngày lập:** 2026-11-20 · **Phiên bản:** 0.2 · **Trạng thái:** Người dùng đã chốt phạm vi và luồng nghiệp vụ ngày2026-11-20; D-01 và D-03 chốt ngày 2026-11-27, D-02 hoãn (chưa làm trong đợt này).

**Phương pháp:** cấu trúc đặc tả của skill `speckit-specify`: kịch bản người dùng → yêu cầu có thể kiểm chứng → tiêu chí thành công → giả định. Chỉ đặc tả việc cần làm và quy tắc kinh doanh, chưa thiết kế cách lập trình.

**Đầu vào:** brief dự án và các xác nhận mới nhất: nhà thầu được Admin duyệt trước khi đăng nhập; khách xem công khai không cần đăng nhập, nhưng phải có tài khoản và đăng nhập khi xác thực từng công trình/ngôi nhà cho nhà thầu hoặc lưu yêu thích. Bài nhà thầu tối đa 10 ảnh + 2 video; bình luận khách tối đa 5 ảnh + 1 video mỗi lần gửi; giữ nhu cầu, báo giá, tiến độ; trong luồng thi công khách chỉ xem tiến độ.

## Clarifications

### Session 2026-11-20

- Q: Khi nào khách cần tài khoản và đăng nhập? → A: Khách chỉ ghé xem, tìm hiểu/chọn nhà thầu không cần đăng nhập; khách đăng nhập để xác thực cho nhà thầu và lưu nhà thầu yêu thích.
- Q: Khách xác thực theo từng công trình/ngôi nhà hay xác thực chung hồ sơ nhà thầu? → A: Theo từng công trình/ngôi nhà.

Các xác nhận này thay thế cách hiểu trước đây “không có tài khoản khách”. Quyền bình luận không đăng nhập đã chốt trước vẫn được giữ; đăng nhập để xác thực không tự cấp quyền quản lý tiến độ hoặc chọn báo giá.

## 1. Kịch bản người dùng và nghiệm thu — User Scenarios & Testing

### 1.1. Phạm vi và vai trò

Website kết nối và giới thiệu nhà thầu tại Đồng bằng sông Cửu Long, sử dụng được trên điện thoại và máy tính. Các nhóm sử dụng:

| Nhóm | Quyền chính |
|---|---|
| Admin | Duyệt nhà thầu; quản lý hồ sơ, bài đăng và bình luận; quản lý nhu cầu, báo giá và theo dõi tiến độ theo quy trình được duyệt |
| Nhà thầu | Sau khi được duyệt mới đăng nhập; quản lý thông tin mình, đăng bài ngôi nhà đã xây, nhận nhu cầu, gửi báo giá và cập nhật tiến độ |
| Khách | Không cần tài khoản; xem danh sách nhà thầu, trang nhà thầu, bài công trình; bình luận kèm ảnh/video vào từng bài; trong luồng thi công chỉ xem tiến độ |
| Khách đã đăng nhập | Có thêm quyền xác thực từng công trình/ngôi nhà theo điều kiện nghiệp vụ và lưu/bỏ nhà thầu yêu thích; xem danh sách yêu thích của mình |

Khách vãng lai và khách đã đăng nhập là hai trạng thái của nhóm khách, không phải hai loại người dùng tách biệt. “Xem và chọn nhà thầu” ở bước tìm hiểu là lựa chọn để liên hệ/cân nhắc; không tự mở lại thao tác khách chấp nhận báo giá hoặc quản lý thi công trên website.

“Khách chỉ xem tiến độ” giới hạn quyền trong **luồng thi công**, không xóa quyền bình luận công khai đã được xác nhận. Khách không được thêm quyền chọn báo giá hoặc xác nhận hoàn thành trong bản này.

Phân biệt hai đối tượng nghiệp vụ:

- **Bài công trình:** nội dung công khai do nhà thầu đăng về một ngôi nhà đã xây, có Title, detail, ảnh/video và bình luận của khách.
- **Hồ sơ thi công:** nhu cầu, báo giá và tiến độ công việc được quản lý trong hệ thống. Không tự động công khai toàn bộ hồ sơ thi công chỉ vì khách được xem tiến độ.

### 1.2. Sơ đồ tổng thể

```mermaid
flowchart TB
    A[Admin tiếp nhận thông tin nhà thầu] --> B{Duyệt nhà thầu}
    B -->|Chưa duyệt hoặc từ chối| C[Chưa có quyền đăng nhập nhà thầu]
    B -->|Được duyệt| D[Nhà thầu đăng nhập]
    D --> E[Quản lý thông tin nhà thầu]
    D --> F[Đăng bài ngôi nhà đã xây]
    F --> G[Title và detail, tối đa 10 ảnh và 2 video]
    G --> H[Bài đủ điều kiện công khai]
    E --> I[Trang chi tiết nhà thầu]
    H --> I
    K[Khách không đăng nhập] --> L[Xem danh sách nhà thầu]
    L --> I
    I --> M[Xem một bài công trình]
    M --> N[Gửi comment, tối đa 5 ảnh và 1 video mỗi lần]
    N --> O[Bình luận được tiếp nhận]
    O --> P[Hiển thị theo chính sách kiểm duyệt]
    D --> Q[Nhu cầu, báo giá và cập nhật tiến độ]
    R[Admin quản lý nghiệp vụ] --> Q
    Q --> S[Phần tiến độ được phép hiển thị]
    K --> S
    M --> V[Khách muốn xác thực công trình]
    V --> LOGIN[Đăng ký hoặc đăng nhập tài khoản khách]
    LOGIN --> ACTION{Thao tác khách đã chọn}
    ACTION -->|Xác thực| VERIFY[Xác nhận hoặc từ chối công trình cụ thể]
    I --> FAVORITE[Khách muốn lưu yêu thích]
    FAVORITE --> LOGIN
    ACTION -->|Yêu thích| SAVED[Lưu hoặc bỏ nhà thầu yêu thích]
```

“Đủ điều kiện công khai” chưa đồng nghĩa mọi bài/bình luận bắt buộc được Admin duyệt trước; chính sách đó là đề xuất cần duyệt ở mục 4. Không suy ra lời bảo lãnh chất lượng từ việc duyệt tài khoản hoặc nội dung.

Sau khi đăng nhập, khách được quay lại đúng thao tác đã chọn: xác thực công trình **hoặc** lưu yêu thích. Hai nhánh dùng chung bước đăng nhập nhưng không tự thực hiện cả hai hành động.

### 1.3. BF-01 — Duyệt nhà thầu trước khi đăng nhập · Ưu tiên P1

**Giá trị:** chỉ nhà thầu được Admin chấp thuận mới sử dụng khu vực quản lý và đăng bài của nhà thầu.

**Điều kiện bắt đầu:** Admin có thông tin nhà thầu cần xét. Cách thu nhận thông tin chưa được chốt; không mặc định phải có trang đăng ký công khai.

**Luồng chính:**

1. Admin xem thông tin nhà thầu.
2. Admin quyết định duyệt hoặc chưa duyệt/từ chối.
3. Nhà thầu được duyệt được cấp cách thiết lập thông tin đăng nhập phù hợp.
4. Nhà thầu đăng nhập và vào khu vực quản lý của mình.
5. Nếu Admin khóa hoặc đình chỉ sau đó, nhà thầu không tiếp tục sử dụng quyền quản lý.

**Luồng thay thế:** hồ sơ thiếu thông tin được yêu cầu bổ sung theo quy trình Admin; nhà thầu vẫn chưa có quyền đăng nhập trong thời gian chưa được duyệt. Cách bổ sung ngoài khu vực đăng nhập cần được chốt khi triển khai.

**Kiểm tra độc lập:** dùng một nhà thầu chờ duyệt, một nhà thầu đã duyệt và một nhà thầu bị khóa để thử quyền đăng nhập.

**Kịch bản nghiệm thu:**

- **Cho trước** nhà thầu chưa được duyệt, **khi** thử đăng nhập, **thì** không được vào khu vực nhà thầu dù đã biết thông tin đăng nhập.
- **Cho trước** nhà thầu đã duyệt và chưa bị khóa, **khi** đăng nhập hợp lệ, **thì** được quản lý hồ sơ và nội dung của mình.
- **Cho trước** nhà thầu đã bị khóa, **khi** tiếp tục thao tác, **thì** quyền quản lý bị từ chối; không chỉ ẩn nút trên màn hình.

### 1.4. BF-02 — Nhà thầu đăng bài công trình · Ưu tiên P1

**Giá trị:** nhà thầu có nội dung giới thiệu, cung cấp tư liệu đối chiếu về ngôi nhà đã xây.

**Điều kiện bắt đầu:** nhà thầu đã được duyệt, đăng nhập hợp lệ và chưa bị khóa.

**Luồng chính:**

1. Nhà thầu mở trang bài công trình của mình và tạo bài mới.
2. Nhập Title và detail mô tả ngôi nhà/công việc đã thực hiện.
3. Thêm ảnh, tối đa 10 ảnh trong bài.
4. Thêm video, tối đa 2 video trong bài.
5. Xem lại nội dung và gửi bài.
6. Bài được tiếp nhận; khi đủ điều kiện hiển thị, xuất hiện trong danh sách bài ở trang nhà thầu và có trang chi tiết riêng.

**Quy tắc:** hai trần ảnh/video độc lập. Không được đổi thành “12 file bất kỳ”. Đây là số tối đa, không yêu cầu phải tải đủ 10 ảnh và 2 video. Giới hạn áp dụng theo **mỗi bài**, không phải tổng toàn bộ nhà thầu.

**Kiểm tra độc lập:** một nhà thầu hợp lệ tạo bài có Title/detail và media trong giới hạn; mở bài từ trang công khai khi bài được phép hiển thị.

**Kịch bản nghiệm thu:**

- **Cho trước** bài có 10 ảnh và 2 video hợp lệ, **khi** gửi, **thì** không bị từ chối vì vượt số lượng media.
- **Cho trước** bài đã có 10 ảnh, **khi** thêm ảnh thứ 11, **thì** hệ thống không chấp nhận ảnh bổ sung và giữ phần nội dung đã nhập.
- **Cho trước** bài đã có 2 video, **khi** thêm video thứ 3, **thì** video bổ sung không được chấp nhận.
- **Cho trước** nhà thầu A, **khi** cố sửa bài của nhà thầu B, **thì** bị từ chối.

**BF-08 — Khách xác thực công trình cho nhà thầu · Ưu tiên P1**

**Yêu cầu đã chốt:** khi nhà thầu muốn có xác thực của khách, khách phải tạo tài khoản nếu chưa có và đăng nhập. Xác thực gắn với **từng công trình/ngôi nhà**, không phải lời xác nhận chung rằng mọi công trình hoặc chất lượng của nhà thầu đều đã được kiểm chứng.

**Luồng đề xuất để duyệt:**

1. Nhà thầu chọn đúng bài công trình/ngôi nhà của mình và đề nghị khách liên quan xác nhận.
2. Khách mở đề nghị và xem rõ tên nhà thầu, công trình, nội dung đang cần xác nhận.
3. Nếu chưa có tài khoản, khách đăng ký rồi đăng nhập; nếu đã có, chỉ cần đăng nhập. Không yêu cầu tạo tài khoản mới cho mỗi công trình.
4. Khách chọn xác nhận hoặc từ chối nội dung của công trình cụ thể; không mặc định đồng ý vì đã mở liên kết.
5. Hệ thống ghi nhận tài khoản thực hiện, công trình, kết quả và thời điểm; kết quả chỉ áp dụng cho công trình đó.
6. Nhà thầu xem trạng thái đề nghị. Cách công khai kết quả và thông tin người xác nhận cần duyệt, không tự đưa dữ liệu cá nhân khách lên trang.

Đây là lớp xác nhận của khách, **khác** Admin duyệt quyền đăng nhập nhà thầu, Admin duyệt nội dung bài và kiểm định chất lượng thi công. Chỉ có tài khoản chưa đủ chứng minh khách là chủ nhà/người đã thuê nhà thầu. Điều kiện theo D-01 (chốt 2026-11-27): bài phải được nhà thầu đánh dấu đã xong; nhà thầu gửi link xác thực tới email của một khách; chỉ khách đó được xác thực và sửa xác thực của mình; trang công khai chỉ hiện username người xác thực. Chi tiết chốt cùng ngày: mỗi bài chỉ **một** người xác thực; tài khoản đăng nhập phải có email đã xác minh trùng email được mời; link dùng một lần, hạn 14 ngày, gửi lại thì link cũ mất hiệu lực, chỉ đổi email khi chưa xác thực; mỗi bài một lời mời còn hiệu lực, đã xác thực thì không mời thêm; nhà thầu sửa bài đã xác thực thì bài về Đã xong chưa xác thực và chính khách đó xác thực lại; khách được từ chối hoặc rút lại xác thực, hoặc Admin gỡ xác thực theo thủ tục Tranh chấp xác thực đã duyệt 2026-11-27; khi đó nhà thầu được mời email khác hoặc mời lại cùng khách (mỗi lúc vẫn chỉ một người xác thực, lịch sử người cũ giữ trong nhật ký); bài và comment hiện ngay, Admin ẩn khi có báo cáo; link chia sẻ là URL công khai của bài, khác link xác thực.

**Kiểm tra độc lập:** dùng một bài công trình và đề nghị xác nhận mẫu; khách chưa có tài khoản đăng ký/đăng nhập rồi trả lời đúng công trình.

**Kịch bản nghiệm thu:**

- **Cho trước** khách chưa đăng nhập, **khi** xác nhận công trình, **thì** phải đăng nhập trước khi kết quả được ghi nhận.
- **Cho trước** khách xác nhận ngôi nhà A của nhà thầu, **khi** xem ngôi nhà B, **thì** B không tự nhận trạng thái đã được khách xác nhận.
- **Cho trước** khách đã có tài khoản, **khi** nhận đề nghị khác, **thì** dùng tài khoản hiện có thay vì bị buộc đăng ký mới.
- **Cho trước** khách từ chối hoặc chưa trả lời, **khi** xem kết quả đề nghị, **thì** không được hiển thị như đã xác nhận.
- **Cho trước** tài khoản nhà thầu, **khi** muốn tự xác nhận bài của mình với tư cách khách, **thì** không được tính như một xác nhận độc lập; chỉ khách được nhà thầu mời qua email mới xác thực được bài đó (D-01).

### 1.5. BF-03 — Khách xem nhà thầu và bài công trình · Ưu tiên P1

**Giá trị:** khách tìm hiểu nhà thầu và các công trình đã đăng mà không phải tạo tài khoản.

**Luồng chính:** khách mở danh sách nhà thầu → chọn một nhà thầu → xem thông tin và danh sách bài công trình → mở bài cụ thể → đọc Title/detail, xem ảnh/video và các bình luận được hiển thị.

Trang riêng của nhà thầu tập hợp **thông tin nhà thầu và các bài của chính nhà thầu đó**. Liên hệ bằng số điện thoại hoặc link Zalo theo phạm vi công khai; website không có hội thoại chat tích hợp.

**Kiểm tra độc lập:** mở website trong trạng thái không đăng nhập và đi từ danh sách đến một bài công khai.

**Kịch bản nghiệm thu:**

- **Cho trước** khách chưa đăng nhập, **khi** xem danh sách, trang nhà thầu hoặc bài công khai, **thì** không bị yêu cầu đăng nhập.
- **Cho trước** nhà thầu chưa có bài công khai, **khi** khách mở profile, **thì** thấy trạng thái chưa có bài, không thấy dữ liệu minh họa giả.
- **Cho trước** bài đã bị ẩn, **khi** khách mở liên kết cũ, **thì** không nhận được nội dung bị ẩn.

**BF-09 — Khách lưu nhà thầu yêu thích · Ưu tiên P2**

**Luồng chính:** khách xem profile nhà thầu → chọn “Lưu yêu thích” → đăng ký/đăng nhập nếu chưa có phiên → quay lại đúng nhà thầu → lưu vào danh sách của tài khoản → có thể xem lại hoặc bỏ yêu thích.

Xem profile không bắt đăng nhập. Lưu yêu thích không đồng nghĩa thuê nhà thầu, chấp nhận báo giá hoặc xác thực công trình. Đề xuất danh sách yêu thích riêng cho từng tài khoản, không công khai mặc định.

**Kiểm tra độc lập:** khách lưu một nhà thầu, mở danh sách yêu thích trên tài khoản mình rồi bỏ lưu.

**Kịch bản nghiệm thu:**

- **Cho trước** khách chưa đăng nhập, **khi** bấm lưu yêu thích, **thì** được yêu cầu đăng nhập và sau đó quay lại đúng thao tác/nhà thầu.
- **Cho trước** cùng một tài khoản lưu nhà thầu A nhiều lần, **khi** xem danh sách, **thì** A chỉ xuất hiện một lần.
- **Cho trước** khách bỏ lưu A, **khi** mở lại danh sách yêu thích, **thì** A không còn trong danh sách tài khoản đó.
- **Cho trước** hai tài khoản khách khác nhau, **khi** lưu hoặc bỏ yêu thích, **thì** không thay đổi danh sách của nhau.

### 1.6. BF-04 — Khách bình luận kèm ảnh/video · Ưu tiên P1

**Giá trị:** khách bổ sung ý kiến và tư liệu vào đúng bài công trình mà không đăng nhập.

**Điều kiện bắt đầu:** bài công trình đang được công khai và cho phép tiếp nhận bình luận.

**Luồng chính:**

1. Khách mở chi tiết một bài công trình của nhà thầu.
2. Nhập nội dung comment.
3. Đính kèm tối đa 5 ảnh và 1 video cho lần gửi này.
4. Gửi bình luận mà không tạo tài khoản hoặc đăng nhập.
5. Hệ thống thông báo đã tiếp nhận hoặc chỉ rõ nội dung/file chưa hợp lệ.
6. Bình luận hiển thị theo chính sách kiểm duyệt được chốt.

**Quy tắc:** media khách gửi thuộc **bình luận**, không tự nhập vào gallery của bài nhà thầu. Mỗi lần gửi có trần riêng 5 ảnh/1 video. Không biến thành trần tổng của một khách hoặc của cả bài công trình. Các giới hạn chống spam theo thời gian là chính sách riêng.

```mermaid
flowchart LR
    A[Bài công trình công khai] --> B[Nhập comment]
    B --> C[Thêm 0 đến 5 ảnh]
    C --> D[Thêm 0 đến 1 video]
    D --> E{Nội dung hợp lệ?}
    E -->|Không| F[Chỉ rõ lỗi, giữ phần đã nhập]
    F --> B
    E -->|Có| G[Tiếp nhận bình luận]
    G --> H[Hiển thị theo chính sách kiểm duyệt]
```

**Kiểm tra độc lập:** khách không đăng nhập gửi comment vào một bài có sẵn và kiểm bài nhận đúng bình luận, media không xuất hiện ở bài khác.

**Kịch bản nghiệm thu:**

- **Cho trước** khách chưa đăng nhập và comment có 5 ảnh/1 video hợp lệ, **khi** gửi, **thì** không bị từ chối do thiếu tài khoản hoặc vượt số lượng.
- **Cho trước** một lần gửi có 6 ảnh hoặc 2 video, **khi** gửi, **thì** không tiếp nhận media vượt trần và giải thích rõ giới hạn.
- **Cho trước** khách đã gửi một bình luận, **khi** tạo lần gửi mới, **thì** được áp dụng lại giới hạn 5 ảnh/1 video của lần mới, tùy chính sách chống spam riêng.
- **Cho trước** khách bình luận bài A, **khi** bình luận được tiếp nhận, **thì** nội dung và media gắn vào A, không chuyển sang bài B hoặc gallery của nhà thầu.
- **Cho trước** một file thất bại, **khi** khách sửa hoặc bỏ file, **thì** không phải nhập lại toàn bộ comment.

### 1.7. BF-05 — Nhu cầu và báo giá nội bộ · Ưu tiên P2

**Yêu cầu đã chốt:** giữ nghiệp vụ nhu cầu, báo giá và tiến độ. **Khách chỉ xem tiến độ trong luồng thi công**.

**Đề xuất phối hợp để duyệt:**

1. Admin tiếp nhận nhu cầu từ trao đổi với khách ngoài website.
2. Admin ghi nhận nhu cầu và kết nối nhà thầu phù hợp.
3. Nhà thầu đã duyệt xem nhu cầu được phân phối cho mình, liên hệ khảo sát bên ngoài và gửi báo giá.
4. Admin theo dõi báo giá và trao đổi kết quả với khách qua điện thoại/Zalo.
5. Admin ghi nhận lựa chọn đã được hai bên thống nhất bên ngoài; không thay mặt khách tự quyết định thuê nhà thầu.
6. Khi có công việc được nhận, Admin/nhà thầu quản lý hồ sơ thi công và tiến độ.

Các bước tiếp nhận/ghi nhận trên là **giả định thiết kế**, chưa phải quy trình vận hành được người dùng phê duyệt. Không bổ sung màn hình khách tự đăng nhu cầu, xem/chọn báo giá hoặc xác nhận hoàn thành trong bản này.

**Kiểm tra độc lập:** dùng một nhu cầu do Admin ghi nhận và nhà thầu được phân phối để đi qua gửi/tiếp nhận báo giá mà không cần tài khoản khách.

**Kịch bản nghiệm thu dự kiến nếu duyệt đề xuất:**

- **Cho trước** nhà thầu không được phân phối nhu cầu, **khi** tìm cách xem dữ liệu riêng hoặc gửi báo giá cho nhu cầu đó, **thì** bị từ chối.
- **Cho trước** báo giá nhà thầu A, **khi** nhà thầu B xem dữ liệu của mình, **thì** không thấy báo giá riêng của A.
- **Cho trước** khách vãng lai, **khi** xem bài công khai hoặc tiến độ công khai, **thì** không thấy báo giá và thông tin riêng của nhu cầu.

### 1.8. BF-06 — Cập nhật và xem tiến độ · Ưu tiên P2

**Giá trị:** nhà thầu cập nhật tình trạng công việc; khách theo dõi được thông tin tiến độ mà không có quyền điều hành hồ sơ thi công.

**Luồng đề xuất:** nhà thầu cập nhật mốc/nội dung tiến độ của công việc mình nhận → Admin quản lý và xử lý nội dung cần thiết → phần tiến độ được phép hiển thị xuất hiện cho khách → khách xem, không chỉnh sửa hoặc xác nhận kết thúc.

Phần khách được xem và cách tìm đúng tiến độ cần chốt khi duyệt: không đồng nghĩa mọi nhật ký, địa chỉ nhà, thông tin chủ nhà và file riêng đều phải công khai. Không tự mở toàn bộ hồ sơ thi công cho khách vãng lai.

**Kiểm tra độc lập:** dùng công việc có tiến độ mẫu; nhà thầu cập nhật, khách xem phần được hiển thị mà không cần đăng nhập.

**Kịch bản nghiệm thu:**

- **Cho trước** khách chưa đăng nhập, **khi** xem phần tiến độ được phép hiển thị, **thì** xem được nội dung đã xuất bản mà không phải tạo tài khoản.
- **Cho trước** khách đang xem tiến độ, **khi** xem các hành động có sẵn, **thì** không có quyền sửa mốc, duyệt mốc hoặc xác nhận hoàn thành.
- **Cho trước** bình luận công khai trên bài công trình, **khi** khách gửi ý kiến, **thì** bình luận không tự thay đổi trạng thái tiến độ.

### 1.9. BF-07 — Kiểm duyệt và xử lý ngoại lệ · Ưu tiên P2

**Đề xuất:** Admin có thể yêu cầu bổ sung, ẩn hoặc từ chối nội dung theo lý do rõ ràng; quyết định được lưu lịch sử. Nhà thầu không được tự sửa lời bình luận của khách. Việc duyệt tài khoản, duyệt nội dung và xác minh ngôi nhà do nhà thầu thi công phải phân biệt.

**Kiểm tra độc lập:** Admin xử lý một bài hoặc bình luận mẫu và kiểm trạng thái hiển thị thay đổi đúng đối tượng.

**Kịch bản nghiệm thu dự kiến nếu duyệt đề xuất:** nội dung bị ẩn không còn hiển thị công khai; tác giả không thể tự bỏ trạng thái ẩn bằng việc gửi lại cùng nội dung; quyết định có người thực hiện, thời điểm và lý do.

### 1.10. Tình huống biên — Edge Cases

| Tình huống | Kết quả nghiệp vụ cần đạt |
|---|---|
| Nhà thầu chưa duyệt nhưng biết thông tin đăng nhập | Không vào được khu vực nhà thầu |
| Nhà thầu đang thao tác thì bị khóa | Không tiếp tục tạo/sửa nội dung bằng quyền đã bị thu hồi |
| Bài có 10 ảnh/2 video | Hợp lệ về số lượng; không buộc giảm xuống dưới trần |
| Bài có ảnh thứ 11 hoặc video thứ 3 | Không tiếp nhận phần vượt giới hạn |
| Một bình luận có 5 ảnh/1 video | Hợp lệ về số lượng, không cần tài khoản khách |
| Một bình luận có 6 ảnh hoặc 2 video | Không tiếp nhận phần vượt giới hạn |
| Gửi nhiều bình luận riêng | Mỗi lần áp trần riêng; chống spam theo chính sách khác |
| Thêm file đồng thời hoặc gửi lại sau lỗi mạng | Kết quả cuối không vượt trần và không nhân đôi cùng một lần gửi đã tiếp nhận |
| File chưa sử dụng được | Không hiển thị như ảnh/video đã sẵn sàng; cho sửa hoặc bỏ file |
| Bài bị ẩn trong lúc khách đang bình luận | Không phát hành bình luận vào bài không còn được phép nhận/hiển thị |
| Nhà thầu chưa có bài | Trang thông tin vẫn có trạng thái rỗng rõ ràng |
| Có bình luận nhưng chưa xác minh người viết | Không gắn nhãn chủ nhà đã xác minh hoặc tự tính thành đánh giá giao dịch |
| Ngôi nhà hoặc ảnh bị khiếu nại về nguồn gốc | Admin xử lý theo quy trình; không tự kết luận việc duyệt tài khoản chứng minh quyền thi công |
| Khách thấy liên kết tiến độ | Chỉ được thấy phần được cho phép, không kéo theo quyền xem báo giá hoặc sửa công trình |
| Khách chưa đăng nhập muốn xác thực hoặc lưu yêu thích | Yêu cầu tài khoản/đăng nhập cho đúng hành động, không chặn quyền xem công khai |
| Khách xác nhận một công trình | Không tự xác nhận các công trình khác hoặc toàn bộ hồ sơ nhà thầu |
| Một nhà thầu được lưu nhiều lần | Chỉ một mục yêu thích cho cùng tài khoản và nhà thầu |
| Bài công trình đã được xác nhận nhưng nội dung bị sửa | Không tự coi nội dung mới đã được xác nhận; chỉ khách đã được mời sửa được xác thực của mình (D-01). Nhà thầu sửa bài thì bài về Đã xong chưa xác thực và chính khách đó xác thực lại |

## 2. Yêu cầu — Requirements

### 2.1. Yêu cầu chức năng — Functional Requirements

| Mã | Yêu cầu có thể kiểm chứng | Nguồn/trạng thái |
|---|---|---|
| FR-001 | Nhà thầu chỉ được đăng nhập sau khi Admin duyệt | Người dùng đã chốt |
| FR-002 | Nhà thầu không được quản lý hồ sơ/bài của nhà thầu khác | Quy tắc phân quyền đề xuất |
| FR-003 | Nhà thầu có thể nhập Title và detail cho bài ngôi nhà đã xây | Người dùng đã chốt |
| FR-004 | Mỗi bài nhà thầu chứa tối đa 10 ảnh và tối đa 2 video | Người dùng đã chốt |
| FR-005 | Mỗi nhà thầu có trang chi tiết công khai chứa thông tin và các bài của mình | Người dùng đã chốt |
| FR-006 | Khách xem danh sách, trang nhà thầu và bài công khai mà không đăng nhập | Người dùng đã chốt |
| FR-007 | Khách gửi comment vào một bài công trình cụ thể mà không đăng nhập | Người dùng đã chốt |
| FR-008 | Mỗi lần gửi comment chứa tối đa 5 ảnh và tối đa 1 video | Người dùng đã trả lời rõ |
| FR-009 | Media bình luận không tự nhập vào gallery của bài hoặc bài khác | Quy tắc dữ liệu đề xuất |
| FR-010 | Nhu cầu xây dựng, báo giá và tiến độ vẫn được giữ trong phạm vi | Người dùng đã trả lời rõ |
| FR-011 | Trong luồng thi công, khách chỉ xem tiến độ, không có thao tác quản lý hoặc xác nhận hoàn thành | Người dùng đã trả lời rõ |
| FR-012 | Không buộc khách tạo tài khoản, đăng nhập hoặc nhập OTP để xem công khai/gửi comment | Diễn giải yêu cầu không đăng nhập |
| FR-013 | Quản lý nhu cầu/báo giá nội bộ không làm lộ chúng trên trang công khai | Quy tắc bảo vệ thông tin đề xuất |
| FR-014 | Khóa/đình chỉ nhà thầu ngăn tiếp tục sử dụng quyền quản lý | Quy tắc vận hành đề xuất |
| FR-015 | Nội dung/file không hợp lệ phải có phản hồi rõ, giữ phần nhập hợp lệ khi có thể | Quy tắc trải nghiệm đề xuất |
| FR-016 | Bình luận không tự được coi là xác minh chủ nhà hoặc xác minh chất lượng công trình | Quy tắc thể hiện thông tin đề xuất |
| FR-017 | Liên hệ hai bên bằng số điện thoại hoặc link Zalo | Phạm vi đã chốt trước |
| FR-018 | Khách có thể tạo tài khoản và đăng nhập để xác thực công trình hoặc lưu yêu thích | Người dùng vừa chốt |
| FR-019 | Kết quả xác thực của khách gắn với từng công trình/ngôi nhà và tài khoản thực hiện | Người dùng đã trả lời rõ; cách ghi nhận là đề xuất |
| FR-020 | Chưa đăng nhập thì không được hoàn tất xác thực công trình hoặc lưu yêu thích | Người dùng vừa chốt |
| FR-021 | Khách đã đăng nhập có thể lưu, xem lại và bỏ nhà thầu yêu thích của mình | Lưu yêu thích đã chốt; xem/bỏ là hành vi bổ sung đề xuất |
| FR-022 | Một nhà thầu chỉ xuất hiện một lần trong danh sách yêu thích của cùng tài khoản | Quy tắc dữ liệu đề xuất |
| FR-023 | Xác thực công trình không tự thay thế Admin duyệt tài khoản, không tự xác thực công trình khác hoặc tạo thỏa thuận thuê thầu | Quy tắc phân biệt nghiệp vụ đề xuất |

Các yêu cầu có chữ “đề xuất” là quy tắc cần anh duyệt, không được ghi thành xác nhận đã có trước của người dùng.

### 2.2. Ma trận quyền nghiệp vụ

| Hành động | Khách chưa đăng nhập | Khách đã đăng nhập | Nhà thầu chưa duyệt | Nhà thầu đã duyệt | Admin |
|---|---|---|---|---|---|
| Xem hồ sơ/bài công khai | Có | Có | Như khách | Có | Có |
| Gửi comment và media theo trần 5 ảnh/1 video/lần | Có | Có | Như khách | Có qua luồng công khai | Kiểm duyệt theo quy trình |
| Xác thực từng công trình cho nhà thầu | Phải đăng nhập trước | Email đã xác minh khớp lời mời hiện hành theo D-01 | Không tự có quyền xác thực | Không tự xác nhận bài mình | Tranh chấp xác thực đã duyệt 2026-11-27: Admin chỉ Gỡ xác thực có reason/event/email hai bên, không xác thực thay khách |
| Lưu, xem và bỏ yêu thích | Phải đăng nhập trước | Danh sách của mình | Không tự có quyền tài khoản khách | Không mặc định có quyền khách | Không sửa danh sách khách tùy ý |
| Đăng nhập khu vực nhà thầu | Không | Không tự có quyền nhà thầu | Không | Có nếu không bị khóa | Quản lý quyền |
| Tạo/sửa bài nhà thầu, trần 10 ảnh/2 video/bài | Không | Không | Không | Chỉ bài mình | Quản lý theo quyền |
| Quản lý nhu cầu/báo giá nội bộ | Không | Không | Không | Đúng nhu cầu được giao | Có theo quy trình đề xuất |
| Cập nhật tiến độ | Không | Không | Không | Công việc mình nhận | Quản lý/giám sát |
| Xem tiến độ dành cho khách | Có, phần được phép hiển thị | Có, phần được phép hiển thị | Như khách | Có theo quyền | Có |
| Duyệt nhà thầu hoặc cấp quyền Admin | Không | Không | Không | Không | Admin có quyền tương ứng |

### 2.3. Đối tượng nghiệp vụ — Key Entities

- **Nhà thầu:** công ty/đội thợ/cá nhân, thông tin công khai, liên hệ và trạng thái được duyệt.
- **Tài khoản:** Admin, nhà thầu hoặc khách; tài khoản khách có quyền xác thực và yêu thích, không tự có quyền quản trị hoặc quản lý thi công.
- **Đề nghị/kết quả xác thực công trình:** nhà thầu, công trình/ngôi nhà cụ thể, khách được đề nghị, trạng thái trả lời và thời điểm; điều kiện chứng minh quan hệ còn cần duyệt.
- **Yêu thích nhà thầu:** quan hệ giữa tài khoản khách và nhà thầu được lưu; không phải quan hệ thuê thầu hoặc xác nhận chất lượng.
- **Bài công trình:** Title, detail, chủ bài là nhà thầu, ảnh/video theo giới hạn và trạng thái hiển thị.
- **Bình luận khách:** nội dung gắn vào một bài, media theo từng lần gửi và trạng thái hiển thị; không đòi người viết có tài khoản.
- **Tư liệu ảnh/video:** nội dung của bài hoặc bình luận cụ thể; không chuyển quyền sở hữu chỉ vì hiển thị cùng trang.
- **Nhu cầu:** thông tin công việc cần xây/sửa, được tiếp nhận và điều phối theo quy trình nội bộ đề xuất.
- **Báo giá:** đề xuất giá/phạm vi của nhà thầu cho nhu cầu; không phải hợp đồng hoặc thanh toán trong website.
- **Hồ sơ thi công và tiến độ:** công việc nhận thi công, mốc/cập nhật và phần thông tin cho khách xem.
- **Quyết định quản trị:** người thực hiện, thời điểm, đối tượng và lý do duyệt/từ chối/ẩn/khóa.

### 2.4. Ngoài phạm vi hiện tại

Ứng dụng native, chat tích hợp, ký hợp đồng điện tử, thanh toán/giữ tiền trên website và giao dịch vật liệu. Không thêm lựa chọn báo giá hoặc nút nghiệm thu cho khách. Không mặc định có rating sao, tích hợp hội thoại Zalo, kiểm định danh tính khách hoặc tự động xác minh nguồn gốc công trình. **Tài khoản khách, xác thực từng công trình và yêu thích nhà thầu nằm trong phạm vi hiện tại.**

## 3. Tiêu chí thành công — Success Criteria

### Kết quả đo được — Measurable Outcomes

| Mã | Tiêu chí nghiệm thu nghiệp vụ |
|---|---|
| SC-001 | Cả ba trạng thái nhà thầu chưa duyệt/đã duyệt/bị khóa cho kết quả quyền đăng nhập đúng trong toàn bộ kịch bản BF-01 |
| SC-002 | Khách thực hiện trọn luồng danh sách → nhà thầu → bài → gửi comment mà không phải đăng nhập hoặc tạo tài khoản |
| SC-003 | Cả bốn mốc biên bài đăng đều cho kết quả đúng: 10 ảnh được, 11 ảnh không; 2 video được, 3 video không |
| SC-004 | Cả bốn mốc biên bình luận đều cho kết quả đúng: 5 ảnh được, 6 ảnh không; 1 video được, 2 video không |
| SC-005 | Hai bình luận riêng trên cùng bài được kiểm giới hạn độc lập; không lấy giới hạn của lần trước trừ vào lần sau |
| SC-006 | Mỗi bài xuất hiện đúng trang nhà thầu; mỗi bình luận và media xuất hiện đúng bài nhận; không có trường hợp thử nghiệm gắn nhầm đối tượng |
| SC-007 | Khách xem được phần tiến độ được cho phép và không thực hiện được bất kỳ thao tác cập nhật/duyệt/xác nhận hoàn thành nào |
| SC-008 | Trong mọi kịch bản truy cập công khai được nghiệm thu, báo giá, giấy tờ và thông tin riêng không bị đưa ra ngoài cùng tiến độ |
| SC-009 | Khách chưa đăng nhập không hoàn tất được xác thực/lưu yêu thích, nhưng vẫn xem được nội dung công khai và gửi comment theo quyền đã chốt |
| SC-010 | Xác nhận một công trình không làm thay đổi trạng thái xác thực của bất kỳ công trình khác của nhà thầu |
| SC-011 | Lưu lặp cùng nhà thầu chỉ tạo một mục yêu thích; bỏ lưu chỉ thay đổi danh sách tài khoản thực hiện |

Đây là mục tiêu nghiệm thu sau khi có sản phẩm; chưa phải kết quả test thực tế hoặc bằng chứng sản phẩm đã hoàn thành. Chưa đặt mục tiêu chuyển đổi/doanh thu/thời gian thao tác khi chưa có dữ liệu người dùng.

## 4. Giả định và phần cần duyệt — Assumptions

### 4.1. Giả định dùng để vẽ luồng

1. Admin duyệt tư cách nhà thầu một lần trước khi nhà thầu có quyền login; không duyệt lại mỗi lần nhập mật khẩu.
2. Bài công trình có Title và detail; đề xuất cả hai cần có nội dung khi gửi bài. Trường bổ sung, độ dài và yêu cầu media tối thiểu chưa được chốt.
3. Bình luận có nội dung; tên hiển thị là tùy chọn đề xuất. Không mặc định buộc số điện thoại/email của người bình luận.
4. Bài và bình luận có thể được lưu nháp/tiếp nhận trước khi hiển thị; đề xuất kiểm duyệt trước khi công khai, nhưng chưa coi người dùng đã đồng ý chính sách này.
5. Admin tiếp nhận nhu cầu và ghi nhận các thỏa thuận trao đổi với khách bên ngoài; nhà thầu tham gia báo giá/cập nhật tiến độ. Đây là phương án giữ nghiệp vụ cũ khi khách chỉ xem tiến độ, cần duyệt quy trình chi tiết.
6. Số ảnh/video là mức tối đa từng loại, không yêu cầu tải đủ. Giới hạn dung lượng/thời lượng được quyết định ở bước đặc tả media, không suy ra từ số lượng.

### 4.2. Ba quyết định cần chốt trước kế hoạch triển khai

| Mã | Quyết định | Ghi chú |
|---|---|---|
| D-01 | **Đã chốt 2026-11-27.** Nhà thầu gửi link xác thực tới email của một khách. Chỉ bài đã được nhà thầu đánh dấu hoàn thiện mới nhận xác thực, chỉ đúng khách đó xác thực và sửa xác thực của mình. Trang công khai chỉ hiện username người xác thực. | Chi tiết chốt cùng ngày: mỗi bài chỉ **một** người xác thực; tài khoản đăng nhập phải có email đã xác minh trùng email được mời; link dùng một lần, hạn 14 ngày, gửi lại thì link cũ mất hiệu lực, chỉ đổi email khi chưa xác thực; mỗi bài một lời mời còn hiệu lực, đã xác thực thì không mời thêm; nhà thầu sửa bài đã xác thực thì bài về Đã xong chưa xác thực và chính khách đó xác thực lại; khách được từ chối hoặc rút lại xác thực, hoặc Admin gỡ xác thực theo thủ tục Tranh chấp xác thực đã duyệt 2026-11-27; khi đó nhà thầu được mời email khác hoặc mời lại cùng khách (mỗi lúc vẫn chỉ một người xác thực, lịch sử người cũ giữ trong nhật ký); bài và comment hiện ngay, Admin ẩn khi có báo cáo; link chia sẻ là URL công khai của bài, khác link xác thực. Tranh chấp xác thực đã duyệt 2026-11-27: dùng Báo cáo với reason Tranh chấp xác thực, Admin xử lý tại A02/A04, không màn mới. Chỉ thêm quyền Gỡ xác thực, không xác thực thay khách; reason bắt buộc, transaction verification revoked + bài Đã xong chưa xác thực + VerificationEvent/audit + outbox email cho contractor và verifier. Sau revoke contractor mời email khác hoặc mời lại cùng khách trên cùng record postId, token mới và token cũ mất hiệu lực; lịch sử giữ nguyên. Liên hệ hai bên ngoài app qua email/phone, không in-app chat, không SLA. |
| D-02 | **Hoãn 2026-11-27** (tạm thời chưa làm): tiếp nhận nhu cầu, báo giá, ghi nhận kết quả. | Ngoài phạm vi đợt này; P08 và màn A03 không triển khai |
| D-03 | **Đã chốt 2026-11-27.** Mỗi bài nhà của nhà thầu có trạng thái Đang hoàn thiện / Đã xong chưa xác thực / Đã xác thực. Nhà thầu tự cập nhật, ai cũng xem được, có một link để đưa khách vào xem. | Trạng thái Đã xác thực do khách xác thực theo D-01, nhà thầu không tự đặt |

Các giới hạn byte/thời lượng/định dạng video, số lần gửi theo thời gian và thời gian giữ nội dung cũng chưa chốt; đây là chi tiết cần làm rõ sau khi duyệt business flow, không tự lấy các con số từ bản thiết kế cũ.

**Trạng thái đồng bộ:** Architecture, System Design, UI/UX, Design System và bản vẽ đã được cập nhật theo baseline này. **Bước tiếp theo:** duyệt giải pháp thiết kế, sửa thư mục plan P05, P07–P10 theo D-01, D-03, TECH-01, MEDIA-01 đã chốt; không yêu cầu duyệt lại phạm vi nghiệp vụ đã chốt. Phân biệt tài khoản khách tùy nhu cầu với việc bắt đăng nhập để xem công khai; không dùng các bản thiết kế cũ để ghi đè phạm vi trong file này.
