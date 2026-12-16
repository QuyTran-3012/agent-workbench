Bạn sẽ giới thiệu DNA Explorer thế nào khi người phỏng vấn hỏi từ nghiệp vụ của BA đến quyền sửa feedback và cách chạy ứng dụng? Bài này dùng phần việc ghi trong CV để tập kể dự án, rồi dùng một thiết kế tham khảo để luyện giải thích ranh giới quyền, truy vấn PostgreSQL và thứ tự khởi động trong Docker Compose.

## objectives

- Giới thiệu đúng đầu vào, đầu ra và phần việc của mình trong DNA Explorer trong khoảng một phút.
- Vẽ được luồng BA xem đề cương, ghi nhận phản hồi, gán người xử lý và lọc danh sách.
- Phân biệt được quyền sửa feedback của người thao tác với điều kiện hợp lệ của người được gán.
- Giải thích được truy vấn lọc theo đề cương, thứ tự phân trang và cách kiểm chứng index bằng plan.
- Chẩn đoán được ba mốc riêng khi khởi động Node.js và PostgreSQL bằng Compose: tiến trình chạy, DB nhận kết nối và schema sẵn sàng.

## vocabulary

| Technical Term | American IPA | Nghĩa tiếng Việt | Ý nghĩa kỹ thuật |
|---|---|---|---|
| business flow | /ˈbɪznəs floʊ/ | luồng nghiệp vụ | Các bước, tác nhân và nhánh xử lý của một quy trình |
| outline | /ˈaʊtˌlaɪn/ | đề cương | Bản tóm tắt có cấu trúc để BA trao đổi và xác nhận |
| feedback | /ˈfidˌbæk/ | phản hồi | Ghi nhận một điểm cần làm rõ hoặc chỉnh sửa |
| assignee | /əˌsaɪˈni/ | người được giao | Người phụ trách xử lý một phản hồi |
| priority | /praɪˈɔrəti/ | độ ưu tiên | Thuộc tính giúp sắp xếp thứ tự xử lý |
| role-based access control | /ˈroʊl beɪst ˈæksɛs kənˌtroʊl/ | kiểm soát truy cập theo vai trò | Gán quyền thao tác cho vai trò rồi cấp vai trò cho người dùng |
| membership | /ˈmɛmbɚˌʃɪp/ | tư cách thành viên | Quan hệ cho biết một người tham gia phạm vi nào |
| composite index | /kəmˈpɑzət ˈɪndɛks/ | chỉ mục ghép | Chỉ mục chứa nhiều cột theo một thứ tự xác định |
| health check | /ˈhɛlθ ˌtʃɛk/ | kiểm tra sức khỏe | Phép thử định kỳ để xác định trạng thái của dịch vụ |
| named volume | /ˈneɪmd ˈvɑljum/ | volume có tên | Vùng lưu trữ được quản lý độc lập với vòng đời container |

## fundamentals

### WHAT: DNA Explorer hỗ trợ BA ở bước nào?

Trong CV, DNA Explorer là dự án công cụ web nội bộ từ 08/2026 đến 10/2026. Công cụ chuyển tài liệu thô (PDF, DOCX) và source code thành đề cương luồng nghiệp vụ để BA dùng khi trao đổi với khách hàng. Phần feedback giúp ghi lại các điểm cần xem xét khi rà đề cương.

| Mục | Dữ kiện trong CV |
|---|---|
| Stack xác nhận | Node.js, PostgreSQL, Docker Compose. |
| Vai trò và team | CV chưa ghi chức danh riêng cho dự án và chưa ghi cơ cấu team. |
| Trách nhiệm | Thêm mức ưu tiên cho comment, quyền theo vai trò, người được giao và bộ lọc cho feedback workflow. Đóng gói ứng dụng Node.js và PostgreSQL bằng Docker Compose. |

### WHY: Feedback cần quyền và dữ liệu có cấu trúc

Trong một buổi rà đề cương, BA có thể ghi hai câu hỏi vào cùng một bước nghiệp vụ, đánh mức ưu tiên khác nhau rồi lọc các mục cần xử lý trước. Ưu tiên trả lời «việc nào trước?», người được giao trả lời «ai phụ trách?». Quyền trả lời «ai được sửa mục này?». Giữ ba khái niệm riêng để việc chuyển người xử lý không tự cấp thêm quyền truy cập.

### HOW: Thiết kế tham khảo cho vòng phản hồi

Lưu đề cương và feedback như hai thực thể. Feedback trỏ tới đề cương, có thể kèm tham chiếu tới một mục ổn định trong bản đề cương đã xem. Ví dụ tham khảo dùng `outlineId`, `priority`, `assigneeId` có thể rỗng và `version`. Backend Node.js lấy danh tính từ phiên đã xác thực, xét vai trò trong phạm vi đề cương, xác thực người được gán rồi ghi thay đổi. PostgreSQL giữ dữ liệu và thực thi ràng buộc. Phần tạo đề cương có thể chạy ngoài đường xử lý feedback nếu việc đọc nguồn tốn CPU hoặc kéo dài. CV chỉ xác nhận đầu vào và đầu ra, vì vậy hãy điền `[điền chi tiết thực tế]` nếu muốn kể cách tạo đề cương của dự án.

### Khi nào dùng, khi nào không

- Dùng RBAC khi các hành động lặp lại theo vai trò. Trong thiết kế tham khảo, gắn vai trò với phạm vi đề cương nếu cùng một người có thể làm biên tập viên ở đề cương A và chỉ xem ở đề cương B. Xem bài 8.3 về mô hình quyền.
- Dùng Compose để tái tạo bộ dịch vụ và cấu hình kết nối khi chạy tích hợp. Với yêu cầu dự phòng, khôi phục dữ liệu hoặc triển khai nhiều máy, cần thiết kế thêm theo mục tiêu vận hành. Xem bài 9.3 về container và volume.

### Hiểu lầm thường gặp

- Gọi đây là dự án xây engine đọc PDF, DOCX hoặc source code sẽ làm người nghe hiểu sai phạm vi đóng góp. Khi kể kinh nghiệm, hãy bắt đầu ở feedback và đóng gói ứng dụng.
- `async` cho phép dùng `await`. Đoạn JavaScript chạy CPU đồng bộ bên trong hàm vẫn chiếm event loop. Khi cần phân tích kỹ cơ chế Node.js, xem bài 4.1 và 4.2.
- `assigneeId = null` có nghĩa chưa giao trong thiết kế này. Bỏ trống bộ lọc lại có nghĩa xem mọi mục trong phạm vi được phép, gồm cả mục đã giao.

## internals

Trong thiết kế tham khảo dưới đây, một BA mở đề cương rồi sửa người phụ trách phản hồi `F7`. Ví dụ giả định quyền sửa đến từ vai trò `editor` của đề cương và chỉ thành viên hiện tại mới nhận việc được.

| Bước | Xử lý | Điều cần kiểm chứng |
|---|---|---|
| 1. Đọc đề cương | API lấy danh tính từ phiên và kiểm tra phạm vi trước khi tải dữ liệu | Danh sách và trang chi tiết áp cùng quy tắc phạm vi |
| 2. Nhận yêu cầu sửa | API lấy đề cương thực sự của `F7` và kiểm tra vai trò người thao tác | ID đề cương từ UI chỉ phục vụ định tuyến, quyền dựa trên quan hệ lưu ở server |
| 3. Kiểm tra người nhận | Đối chiếu `assigneeId` với thành viên của đề cương này. `null` biểu diễn bỏ gán | Editor hợp lệ vẫn có thể gửi một người nhận không hợp lệ |
| 4. Ghi | Cập nhật kèm `version` đã đọc, tăng version khi thành công. Nếu có bản ghi thay đổi bắt buộc, ghi cùng transaction | Phiên cũ không âm thầm ghi đè phiên mới |
| 5. Trả dữ liệu | Trả trạng thái đã commit. UI nạp lại danh sách theo bộ lọc hiện tại hoặc cập nhật dòng theo response | Dòng vừa gán có thể rời danh sách «chưa gán» ngay sau lưu |

Nếu tư cách thành viên được cập nhật đồng thời, một truy vấn kiểm tra rồi một câu ghi tách rời có thể dùng kết quả cũ. Với chính sách «người được giao luôn thuộc đề cương», một phương án lược đồ tham khảo là khóa ngoại ghép từ `(outline_id, assignee_id)` tới membership và thao tác bỏ gán trước khi xóa membership trong cùng transaction. Quyền người thao tác vẫn có chính sách riêng. Nếu nghiệp vụ yêu cầu việc thu hồi quyền và việc ghi được sắp thứ tự nghiêm ngặt, cần điều phối qua cùng bản ghi membership, chẳng hạn khóa phù hợp trong transaction và thống nhất thứ tự khóa giữa hai đường ghi. Giữ transaction ngắn, không giữ khóa trong lúc chờ người dùng. [PostgreSQL 16, Explicit Locking](https://www.postgresql.org/docs/16/explicit-locking.html), [PostgreSQL 16, Foreign Keys](https://www.postgresql.org/docs/16/ddl-constraints.html#DDL-CONSTRAINTS-FK)

Với truy vấn danh sách theo đề cương và mức ưu tiên, một B-tree `(outline_id, priority, id DESC)` khớp hai điều kiện bằng và thứ tự theo `id DESC` của ví dụ. `id` là thứ tự duyệt giả định ở đây. Nếu nghiệp vụ yêu cầu «mới nhất theo thời gian», dùng `created_at` cùng `id` làm khóa phá hòa, rồi đưa cả hai vào điều kiện cursor và thứ tự index. `EXPLAIN (ANALYZE, BUFFERS)` chạy truy vấn thật và cho biết số dòng, loại scan, sort và truy cập buffer. So trên dữ liệu có phân bố tương tự môi trường cần phân tích. [PostgreSQL 16, Indexes and ORDER BY](https://www.postgresql.org/docs/16/indexes-ordering.html)

### Mô hình đơn giản hóa và implementation thực tế

Sơ đồ đi theo đường cập nhật thành công. Trong các ví dụ chạy Node.js, mỗi mảng hoặc object chỉ chứa trạng thái cần cho một phép thử. Isolation và durability đến từ kho dữ liệu, chẳng hạn MVCC và transaction của PostgreSQL. Compose áp điều kiện khởi động theo health check hoặc kết quả của service chạy một lần. Ứng dụng vẫn cần xử lý trường hợp DB mất kết nối sau khi đã khởi động. Khi Node.js chờ I/O, event loop có thể chạy callback khác. Callback tính toán dài sẽ trì hoãn những callback khác trên cùng event loop. [Docker Compose, Startup Order](https://docs.docker.com/compose/how-tos/startup-order/), [Node.js, Don't Block the Event Loop](https://nodejs.org/en/learn/asynchronous-work/dont-block-the-event-loop)

## workflow

```seq
title: Thiết kế tham khảo cho cập nhật feedback
actors: BA | Web UI | Node.js API | PostgreSQL
BA -> Web UI: Gán người xử lý phản hồi
Web UI -> Node.js API: Gửi mã phản hồi, người nhận, version
Node.js API -> PostgreSQL: Đọc quyền theo đề cương và kiểm tra người nhận
Node.js API -> PostgreSQL: Ghi thay đổi với version dự kiến
PostgreSQL --> Node.js API: Trả dòng cập nhật
Node.js API -> PostgreSQL: Commit transaction
PostgreSQL --> Node.js API: Xác nhận commit
Node.js API --> Web UI: Trả người nhận và version mới
Web UI --> BA: Cập nhật danh sách đang lọc
```

Đọc từ trên xuống. Quyền được xét trên đề cương mà phản hồi thuộc về. Bước kiểm tra và bước ghi được vẽ riêng để xét khả năng dữ liệu thay đổi giữa hai lúc. Khi số dòng cập nhật bằng `0`, API xử lý tài nguyên vắng mặt hoặc xung đột phiên bản theo chính sách trả lỗi của dịch vụ. UI chỉ hiển thị trạng thái đã lưu sau khi nhận response thành công.

### Kể dự án và chuẩn bị ví dụ thật

«DNA Explorer là công cụ nội bộ tạo đề cương luồng nghiệp vụ từ tài liệu và source code để BA dùng khi trao đổi với khách hàng. Tôi làm phần feedback: bổ sung mức ưu tiên cho comment, quyền theo vai trò, người xử lý và bộ lọc. Tôi cũng đóng gói ứng dụng Node.js và PostgreSQL bằng Docker Compose.»

- **STAR về feedback.** S: `[điền chi tiết thực tế]` về lúc BA cần rà lại đề cương. T: `[điền chi tiết thực tế]` về phần mình phụ trách. A: chọn một trong các việc đã ghi (ưu tiên, quyền, người xử lý hoặc lọc), rồi nói quy tắc, lựa chọn và phép kiểm `[điền chi tiết thực tế]`. R: nêu kết quả có thể xác nhận `[điền chi tiết thực tế]`.
- **STAR về đóng gói.** S: bối cảnh cần chạy ứng dụng `[điền chi tiết thực tế]`. T: đóng gói app Node.js và PostgreSQL bằng Compose. A: mô tả cấu hình mình làm, một quyết định và lý do `[điền chi tiết thực tế]`. R: kể cách xác nhận stack chạy đúng và ai dùng kết quả `[điền chi tiết thực tế]`.
- **Dữ kiện cần chuẩn bị.** Vai trò, thành phần team, một feedback đã được phép mô tả, danh sách vai trò và phạm vi thật, điều kiện hợp lệ của người xử lý, bộ lọc đã làm, phiên bản runtime, cách cấp cấu hình, thứ tự migrate và một phép kiểm Compose từng chạy.
- **Nếu bị hỏi sâu về bộ tạo đề cương.** Nếu phần đó nằm ngoài phạm vi mình biết, có thể nói «Tôi biết đầu vào và đầu ra mà BA dùng. Tôi có thể giải thích phần feedback và đóng gói tôi phụ trách. Để nói chính xác cơ chế tạo đề cương, tôi cần kiểm tra lại phần đó.»

## code

### Ví dụ 1: Hai lần gán cần cùng một phiên bản

Mô hình trong bộ nhớ cho điều kiện ghi trên một phản hồi. Hai request đều đã mở bản số `3`. Cả hai người nhận trong ví dụ được giả định hợp lệ.

```js run
const feedback = { version: 3, assignee: null };

function assign(expectedVersion, assignee) {
  if (feedback.version !== expectedVersion) return "conflict";
  feedback.assignee = assignee;
  feedback.version += 1;
  return "saved";
}

console.log(assign(3, "A"), assign(3, "B"));
console.log(feedback.assignee, feedback.version);
```
```output
saved conflict
A 4
```

Lần đầu so khớp `3` và tăng version thành `4`. Lần hai vẫn gửi `3` nên bị từ chối. Trong PostgreSQL ở `Read Committed`, hai `UPDATE` đơn giản nhắm cùng dòng có thể chờ nhau. Nếu giao dịch trước commit, câu lệnh đang chờ đánh giá lại `WHERE` trên phiên bản dòng đã cập nhật. Đặt điều kiện version ngay trong câu ghi để tránh khoảng trống giữa đọc và ghi. [PostgreSQL 16, Read Committed](https://www.postgresql.org/docs/16/transaction-iso.html#XACT-READ-COMMITTED)

**Lỗi thường gặp** Chỉ so version ở UI hoặc so ở một truy vấn đọc, sau đó ghi bằng ID.

**Ứng dụng production** Khi xung đột, hiển thị người đang được giao và cho phép người thao tác xác nhận lại với phiên bản mới.

### Ví dụ 2: Một trang feedback cùng độ ưu tiên

Chạy nguyên block trong một phiên PostgreSQL 16. Bảng tạm chỉ tồn tại trong phiên. Đề cương `10` có ba mục độ ưu tiên `1`, nhưng điều kiện cursor chỉ cho lấy các ID sau dòng `52` theo thứ tự giảm dần.

```sql
CREATE TEMP TABLE feedback_demo (
  id bigint PRIMARY KEY,
  outline_id bigint NOT NULL,
  priority smallint NOT NULL CHECK (priority BETWEEN 1 AND 3)
);

INSERT INTO feedback_demo VALUES
  (53, 10, 1), (52, 10, 1), (51, 10, 1), (50, 10, 2), (49, 20, 1);

CREATE INDEX ON feedback_demo (outline_id, priority, id DESC);

SELECT id
FROM feedback_demo
WHERE outline_id = 10 AND priority = 1 AND id < 52
ORDER BY id DESC
LIMIT 2;
```

Kết quả truy vấn là một dòng `51`. `53` đứng trước cursor, `52` chính là cursor, `50` khác mức ưu tiên và `49` khác đề cương. `LIMIT` là cận trên. Với năm hàng, planner có thể thích quét bảng và sort. Kết quả đúng không chứng minh index đã được dùng.

**Lỗi thường gặp** Dùng `id <= 52`, khiến dòng cuối trang trước lặp lại ở đầu trang mới.

**Ứng dụng production** Giữ điều kiện phân quyền độc lập với cursor, đặt lại cursor khi người dùng đổi scope hoặc filter. Nếu trạng thái hoặc bộ lọc của mục thay đổi giữa hai trang, keyset pagination vẫn có thể thấy tập bản ghi khác nhau. Chốt chính sách snapshot nếu nghiệp vụ cần một danh sách cố định.

### Ví dụ 3: Hàm async vẫn chạy đoạn quét đồng bộ

Mô phỏng hai việc trên cùng event loop. Một callback xử lý danh sách feedback đã được xếp lịch. Hàm đếm tiêu đề trong tài liệu bắt đầu chạy ngay sau đó. Input nhỏ giúp thấy thứ tự thực thi mà không cần tạo tải nặng.

```js run
const feedbackReady = new Promise((resolve) => {
  setImmediate(() => {
    console.log("feedback callback");
    resolve();
  });
});

async function countHeadings(lines) {
  console.log("scan start");
  const count = lines.filter((line) => line.startsWith("# ")).length;
  console.log("scan end");
  return count;
}

const count = await countHeadings(["# Intake", "details", "# Review"]);
await feedbackReady;
console.log("headings:", count);
```
```output
scan start
scan end
feedback callback
headings: 2
```

`setImmediate` xếp callback cho pha check khi Node.js trở lại event loop. Lời gọi `countHeadings` chạy đoạn quét đồng bộ rồi mới trả Promise kết quả cho `await` ở caller. Callback feedback chỉ có cơ hội chạy sau khi đoạn đồng bộ kết thúc. Sau khi callback gọi `resolve`, lệnh `await feedbackReady` cho phép in số tiêu đề.

**Lỗi thường gặp** Thêm `async` vào một hàm quét tài liệu rồi kỳ vọng request đọc feedback sẽ có thêm lượt chạy trong lúc hàm quét đang tính toán.

**Ứng dụng production** Đo event loop delay và thời gian xử lý của tác vụ trước khi chọn giải pháp. Nếu phần quét thật tốn CPU, cân nhắc worker có giới hạn đồng thời và đo chi phí chuyển dữ liệu sang worker.

## comparison

| Thiết kế tham khảo | Ưu điểm | Nhược điểm | Khi dùng |
|---|---|---|---|
| Vai trò chung toàn ứng dụng | Mô hình đơn giản, ít dữ liệu cấp quyền | Khó biểu diễn cùng người có quyền khác nhau giữa các đề cương | Công cụ mà mọi đề cương dùng chung chính sách |
| Vai trò của thành viên theo đề cương | Tách phạm vi đọc và sửa, dễ kiểm thử theo cặp người và đề cương | Thêm bước quản lý membership và cần quy tắc khi rút thành viên | Nhiều nhóm BA có phạm vi làm việc riêng |
| Lọc tập đã tải ở client | Đổi bộ lọc nhanh và ít request | Kết quả chỉ bao phủ dữ liệu đã tải, dữ liệu quyền phải được server lọc từ trước | Tập nhỏ đã tải đầy đủ |
| Lọc và phân trang ở server | Áp điều kiện trên toàn tập được phép, payload nhỏ | Thêm round trip, cần chỉ mục và theo dõi truy vấn thực | Feedback nhiều hoặc cần thấy thay đổi sau mỗi lần tải |

## questions

### Q: Bạn đã làm gì trong DNA Explorer?
> type: fundamental | difficulty: middle | priority: P1 | skills: business-workflow, docker-compose | project: dna-explorer

**Ngắn:** Tôi bổ sung mức ưu tiên cho comment, quyền theo vai trò, người xử lý và bộ lọc cho phần feedback. Công cụ này tạo đề cương luồng nghiệp vụ từ tài liệu và source code để BA dùng khi trao đổi với khách hàng. Tôi cũng đóng gói ứng dụng Node.js và PostgreSQL bằng Docker Compose.

**Sâu:** Nối một yêu cầu của BA với một quyết định mình trực tiếp làm và phép kiểm `[điền chi tiết thực tế]`. **Bẫy follow-up.** Nếu được hỏi kích thước team hoặc công nghệ xử lý tài liệu mà bạn chưa xác nhận, trả lời từ phần bạn trực tiếp biết và nêu thông tin cần kiểm tra.

### Q: Node.js là gì?
> type: fundamental | difficulty: junior | priority: P1 | skills: nodejs | project: -

**Ngắn:** Node.js là runtime chạy JavaScript ngoài trình duyệt. Một API có thể nhận request, gửi truy vấn DB rồi xử lý công việc khác trong lúc chờ kết quả. Nếu callback chạy tính toán đồng bộ quá lâu, các request cùng event loop vẫn phải đợi.

**Sâu:** V8 chạy JavaScript. Node.js phối hợp với libuv và cơ chế I/O của hệ điều hành. Với tác vụ CPU dài, tôi cân nhắc worker có giới hạn đồng thời sau khi đo. **Bẫy follow-up.** Đặt đoạn tính toán vào một hàm `async` vẫn có thể chặn event loop.

### Q: Khóa ngoại dùng để làm gì?
> type: fundamental | difficulty: junior | priority: P1 | skills: postgresql | project: -

**Ngắn:** Khóa ngoại giữ tính toàn vẹn của tham chiếu giữa các bảng. Ví dụ, nếu feedback trỏ tới một đề cương qua khóa ngoại, PostgreSQL sẽ từ chối ghi một mã đề cương không tồn tại. Tôi cũng cần quyết định chuyện gì xảy ra với feedback khi xóa đề cương.

**Sâu:** Nếu người được gán phải thuộc đề cương, tham chiếu cặp `(outline_id, assignee_id)` tới bảng membership. Khóa đích phải đủ điều kiện được tham chiếu, chẳng hạn là khóa chính ghép. **Bẫy follow-up.** Với mặc định `MATCH SIMPLE`, `assignee_id` là `NULL` làm khóa ngoại ghép này không cần tìm dòng đích. `outline_id` vẫn có thể cần khóa ngoại riêng để luôn trỏ tới đề cương hợp lệ. [PostgreSQL 16, Foreign Keys](https://www.postgresql.org/docs/16/ddl-constraints.html#DDL-CONSTRAINTS-FK)

### Q: Docker Compose là gì?
> type: fundamental | difficulty: junior | priority: P1 | skills: docker-compose | project: -

**Ngắn:** Docker Compose cho tôi khai báo và chạy nhiều container của một ứng dụng cùng nhau. Ví dụ, tôi mô tả service API, PostgreSQL, mạng kết nối và volume dữ liệu trong file Compose. Khi API và DB cùng mạng mà Compose tạo, API dùng tên service để tìm DB.

**Sâu:** Image cung cấp môi trường chạy, còn file Compose nối các service và truyền cấu hình. Volume có tên tồn tại khi thay container, miễn volume vẫn được giữ. **Bẫy follow-up.** `localhost` bên trong container API trỏ về container đó, nên dùng tên service DB và cổng nội bộ để kết nối qua mạng chung.

### Q: RBAC khác ACL thế nào?
> type: fundamental | difficulty: junior | priority: P1 | skills: rbac | project: -

**Ngắn:** RBAC gắn quyền với vai trò, ví dụ editor được sửa feedback. ACL thường liệt kê ai hoặc nhóm nào được làm gì trên một tài nguyên. Tôi sẽ dùng vai trò cho quyền lặp lại, rồi xác định phạm vi đề cương nơi vai trò đó có hiệu lực.

**Sâu:** Có thể kết hợp cả hai. Ví dụ, cấp role `editor` theo đề cương và có ACL riêng khi cần chia sẻ một bản ghi cụ thể. Khi kết hợp, định nghĩa điều kiện và thứ tự áp dụng rõ ràng. **Bẫy follow-up.** Một entry của ACL có thể cấp quyền cho cả nhóm. Điều phân biệt ở đây là ACL được xét theo tài nguyên, còn RBAC tổ chức tập quyền quanh vai trò.

### Q: Comment ưu tiên cao có tự chuyển cho người xử lý khác không?
> type: practical | difficulty: middle | priority: P1 | skills: business-workflow | project: dna-explorer

**Ngắn:** Tôi sẽ hỏi quy tắc nghiệp vụ trước. Mức ưu tiên cho biết mục nào cần xem trước. Người được giao là thông tin trách nhiệm riêng. Trong thiết kế tham khảo, tôi chỉ thay cả hai khi yêu cầu có quy định rõ và có phép kiểm cho tình huống đó.

**Sâu:** Ví dụ có thể lọc mục ưu tiên cao chưa có assignee để BA tự giao. Tự động giao thêm phụ thuộc như năng lực xử lý hoặc người đang nghỉ. **Bẫy follow-up.** Nếu được hỏi dự án thật có auto-assignment không, chỉ trả lời theo dữ kiện bạn đã xác nhận `[điền chi tiết thực tế]`.

### Q: Vì sao phân trang theo priority cần thêm cột phá hòa?
> type: mechanism | difficulty: middle | priority: P1 | skills: postgresql, business-workflow | project: -

**Ngắn:** Nhiều feedback có cùng priority. Nếu cursor chỉ lưu priority, tôi không biết mình đã đọc tới mục nào trong nhóm đó. Tôi dùng thêm ID để tạo thứ tự xác định rồi xây điều kiện trang sau theo cả hai cột.

**Sâu:** Với `ORDER BY priority ASC, id ASC`, trang sau bắt đầu ở cặp `(priority, id)` lớn hơn cặp chốt của trang trước. Index phù hợp tùy truy vấn và các cột phạm vi. **Bẫy follow-up.** Nếu priority của một dòng đổi giữa hai lần đọc, dòng đó có thể đổi vị trí qua cursor.

### Q: DB healthy rồi mà API vẫn báo thiếu bảng, kiểm tra gì?
> type: production | difficulty: middle | priority: P1 | skills: docker-compose, postgresql | project: -

**Ngắn:** Tôi kiểm tra API có kết nối đúng database và đúng schema không, rồi xem migration đã chạy tới phiên bản API yêu cầu chưa. Health check dùng `pg_isready` xác nhận server nhận kết nối. Tôi đặt bước migration riêng và chỉ mở readiness của API khi schema phù hợp.

**Sâu:** Trong Compose, có thể cho migrator chờ DB healthy rồi cho API chờ migrator hoàn thành thành công. Kiểm tra cả trường hợp volume cũ giữ schema cũ. **Bẫy follow-up.** Nếu DB mất kết nối sau khởi động, cần xử lý trong vòng đời app vì điều kiện startup chỉ giải quyết thứ tự khởi động.

### Q: Hai BA cùng sửa một phản hồi thì giữ thay đổi nào?
> type: mechanism | difficulty: middle | priority: P1 | skills: postgresql, business-workflow | project: -

**Ngắn:** Nếu cả hai cùng sửa người phụ trách dựa trên cùng phiên bản, tôi cho lần ghi hợp lệ đầu tiên thành công. Lần sau thấy version đã đổi thì báo xung đột và tải lại. Người dùng sẽ thấy ai đang phụ trách trước khi quyết định ghi tiếp.

**Sâu:** Đưa version cũ vào `WHERE` và tăng version trong cùng `UPDATE`. Nếu có lịch sử bắt buộc, ghi chung transaction. **Bẫy follow-up.** Với hai trường độc lập như priority và nội dung, version chung cả hàng có thể tạo xung đột dù hai cập nhật có thể hợp nhất theo nghiệp vụ.

### Q: Nếu người phỏng vấn yêu cầu vẽ hệ thống tạo đề cương, bạn trả lời ra sao?
> type: follow-up | difficulty: middle | priority: P1 | skills: nodejs, business-workflow | project: dna-explorer

**Ngắn:** Tôi bắt đầu bằng phần tôi biết, gồm tài liệu và source code đầu vào, đề cương cho BA và luồng feedback tôi tham gia. Nếu anh chị muốn tôi đề xuất kiến trúc, tôi sẽ vẽ thiết kế tham khảo và nêu rõ giả định về thời gian xử lý và cách BA lấy kết quả.

**Sâu:** Với thiết kế tham khảo, cần hỏi đầu vào có giới hạn nào, BA cần kết quả ngay hay có thể chờ, và feedback cần bám bản đề cương nào. **Bẫy follow-up.** Khi được hỏi framework hay cấu trúc dữ liệu thực tế, nói phần cần kiểm tra nếu bạn chưa biết. Dùng `[điền chi tiết thực tế]` để luyện phần xác nhận được.

## cases

### Case: Người nhận feedback thuộc đề cương khác
> group: data-consistency | tech: rbac, business-workflow | priority: P1 | project: dna-explorer

#### Scenario
Case minh họa: BA có quyền gán feedback trong đề cương A. Danh sách gợi ý người nhận lấy từ nhiều đề cương và còn một người chỉ thuộc B.

#### Symptom
Người ngoài đề cương được lưu làm người xử lý. Khi mở danh sách công việc của chính mình, người đó không thấy mục thuộc A.

#### Root Cause
Phép xác thực người nhận dùng tập thành viên toàn ứng dụng. Nơi ghi phản hồi cần kiểm tra thành viên của đề cương thực sự chứa phản hồi.

#### Reproduction
Chạy từng block riêng. Gán `uB` cho một phản hồi thuộc A rồi thử với thành viên `uA`. Quyền của người thao tác được giả định đã kiểm tra ở cả hai bản.

#### Debugging
So `outlineId` lấy từ bản ghi feedback với scope truy vấn người nhận. Kiểm tra cả kết quả từ API gợi ý và điều kiện tại đường ghi.

#### Tools
Debugger Node.js, test bảng membership và phản hồi fixture của hai đề cương.

#### Solution
Tra membership của đề cương đích ở đường ghi. Cùng điều kiện đó có thể áp dụng để lọc danh sách ứng viên hợp lệ cho UI.

#### Code Before
```js run
const members = { A: ["uA"], B: ["uB"] };

function canAssign(outlineId, assigneeId) {
  return Object.values(members).flat().includes(assigneeId);
}

console.log(canAssign("A", "uB"), canAssign("A", "uA"));
```
```output
true true
```

#### Code After
```js run
const members = { A: ["uA"], B: ["uB"] };

function canAssign(outlineId, assigneeId) {
  return (members[outlineId] ?? []).includes(assigneeId);
}

console.log(canAssign("A", "uB"), canAssign("A", "uA"));
```
```output
false true
```

#### Trade-off
Phạm vi chặt hơn làm xuất hiện quyết định khi rút thành viên đang giữ việc. Nghiệp vụ cần quy định chuyển giao, bỏ gán hoặc giữ lịch sử trong bản ghi riêng.

#### Prevention
Test người nhận đúng và sai phạm vi với cùng editor. Kiểm thử thêm việc rút thành viên đang được giao nếu có tính năng rút.

#### Interview Answer
Tôi sẽ kiểm tra quyền của BA trước, rồi kiểm tra riêng tư cách thành viên của người nhận. Trong ví dụ này, BA được sửa phản hồi, nhưng người được chọn chỉ thuộc đề cương B. Tôi sẽ đặt phép kiểm người nhận vào đường ghi và kiểm thử lại với cả hai đề cương.

### Case: Bộ lọc chưa gán trả cả phản hồi đã có người xử lý
> group: state | tech: business-workflow, postgresql | priority: P1 | project: dna-explorer

#### Scenario
Case minh họa: Sau khi API parse bộ lọc, `undefined` nghĩa là tất cả, `null` nghĩa là chưa gán và chuỗi ID nghĩa là lọc theo người được giao.

#### Symptom
Chọn chưa gán vẫn nhận cả mục đã có người xử lý. Lọc theo một ID cụ thể vẫn hoạt động.

#### Root Cause
Điều kiện `!assigneeId` gộp hai trạng thái của bộ lọc vì cả `null` và `undefined` đều falsy.

#### Reproduction
Chạy riêng hai block trên Node.js. Gọi lần lượt với `null` và `undefined`, giữ nguyên danh sách đầu vào.

#### Debugging
Đặt breakpoint ở điều kiện bỏ qua bộ lọc. Xác nhận request đã được chuyển thành `null` đúng hợp đồng, rồi theo nhánh xử lý.

#### Tools
Network panel, log bộ lọc sau khi parse và test cho ba chế độ: tất cả, chưa gán, theo ID.

#### Solution
Chỉ bỏ lọc khi tham số là `undefined`. Giữ phép so chính xác với `null` hoặc mã người được giao.

#### Code Before
```js run
const rows = [{ id: "F1", assigneeId: null }, { id: "F2", assigneeId: "u7" }];
function ids(assigneeId) {
  return rows.filter((row) => !assigneeId || row.assigneeId === assigneeId)
    .map((row) => row.id).join(",");
}
console.log(ids(null), ids(undefined));
```
```output
F1,F2 F1,F2
```

#### Code After
```js run
const rows = [{ id: "F1", assigneeId: null }, { id: "F2", assigneeId: "u7" }];
function ids(assigneeId) {
  return rows.filter((row) => assigneeId === undefined || row.assigneeId === assigneeId)
    .map((row) => row.id).join(",");
}
console.log(ids(null), ids(undefined));
```
```output
F1 F1,F2
```

#### Trade-off
Phân biệt bằng giá trị phù hợp trong hàm nội bộ. Qua query string, nên biểu diễn bằng chế độ riêng như `assignment=unassigned` vì chuỗi `null` vẫn là chuỗi.

#### Prevention
Kiểm cả bộ parse HTTP và truy vấn. Nếu lưu `NULL` trong PostgreSQL, test riêng nhánh dùng `IS NULL` với dữ liệu có cả hai loại.

#### Interview Answer
Tôi sẽ xem server hiểu «chưa gán» thành giá trị gì. Ví dụ này đã parse đúng thành `null`, nhưng điều kiện falsy lại coi nó như chưa chọn bộ lọc. Tôi tách hai điều kiện và kiểm thêm người dùng chọn một assignee cụ thể.

### Case: Phản hồi ghim nhầm vào mục sau khi đề cương đổi thứ tự
> group: data-consistency | tech: business-workflow, nodejs | priority: P1 | project: dna-explorer

#### Scenario
Case minh họa: BA ghi chú vào mục «Duyệt». Bản sửa đề cương đưa mục «Tiếp nhận» lên đầu, còn mã định danh của mỗi mục giữ nguyên.

#### Symptom
Nội dung phản hồi vẫn còn nhưng xuất hiện dưới mục «Tiếp nhận» sau khi mở bản đã đổi thứ tự.

#### Root Cause
Phép nối feedback và mục đề cương dựa trên vị trí mảng lúc tạo. Vị trí diễn tả thứ tự trình bày nên đổi khi chèn hoặc sắp lại mục.

#### Reproduction
Chạy từng block riêng. Fixture giữ cả vị trí cũ và ID ổn định để so hai phép tra sau khi đổi thứ tự.

#### Debugging
In mã mục và vị trí lúc ghi rồi so với dữ liệu đọc. Xác định mục có bị thay nội dung hay chỉ đổi thứ tự.

#### Tools
Một fixture hai phiên bản đề cương, debugger Node.js và snapshot payload.

#### Solution
Dùng ID ổn định khi nối. Nếu mục bị tách hoặc bị thay hoàn toàn, lưu tham chiếu về bản gốc và yêu cầu đối chiếu theo nghiệp vụ.

#### Code Before
```js run
const steps = [{ id: "intake", title: "Tiếp nhận" }, { id: "approve", title: "Duyệt" }];
const note = { originalIndex: 0, stepId: "approve" };
const target = steps[note.originalIndex];
console.log(target?.title ?? "missing");
```
```output
Tiếp nhận
```

#### Code After
```js run
const steps = [{ id: "intake", title: "Tiếp nhận" }, { id: "approve", title: "Duyệt" }];
const note = { originalIndex: 0, stepId: "approve" };
const target = steps.find((step) => step.id === note.stepId);
console.log(target?.title ?? "missing");
```
```output
Duyệt
```

#### Trade-off
ID ổn định giữ liên kết qua sắp xếp, nhưng cần quy ước khi tạo lại đề cương. Nếu BA cần biết chính xác tài liệu lúc viết comment, version của đề cương cũng phải được giữ.

#### Prevention
Kiểm thử sắp xếp lại, xóa mục và chèn mục phía trước. Khi chuyển dữ liệu cũ từ index sang ID, dùng bản đề cương đúng tại thời điểm tạo phản hồi.

#### Interview Answer
Tôi sẽ so mục BA chọn lúc ghi với mục UI đang hiển thị. Ở ví dụ này, comment giữ vị trí `0`, nhưng vị trí đó đã đổi chủ. Tôi dùng ID ổn định để tra, và sẽ giữ thêm version nếu nghiệp vụ cần mở lại đúng bản BA đã xem.

### Case: App thử kết nối trong khi PostgreSQL đang khởi tạo
> group: deployment | tech: docker-compose, postgresql | priority: P1 | project: dna-explorer

#### Scenario
Case minh họa: Stack Compose mới khởi động. Service `probe` chạy một lần để mô phỏng ứng dụng chỉ thử kết nối DB lúc boot. Trong lab, container `db` đã chạy nhưng PostgreSQL đợi một file báo hiệu trước khi bắt đầu khởi tạo.

#### Symptom
Compose đã start container DB nhưng lần `SELECT 1` của `probe` thoát lỗi kết nối. Sau khi DB khởi tạo xong, chạy lại phép thử thì thành công.

#### Root Cause
`service_started` chỉ yêu cầu container DB đã được start. Tại thời điểm đó PostgreSQL có thể chưa lắng nghe TCP.

#### Reproduction
Lưu mỗi block dưới tên `compose.yaml` trong một thư mục lab riêng. Trong mỗi thư mục, chạy `docker compose up -d --force-recreate` để container mới bắt đầu với file báo hiệu chưa tồn tại. Với bản trước, đợi `probe` thoát rồi xem `docker compose logs probe`. Lần kết nối phải thất bại vì PostgreSQL chưa chạy. Sau đó gọi `docker compose exec -T db touch /tmp/start-postgres`, đợi `db` báo healthy rồi thử lại bằng `docker compose run --rm --no-deps probe` để thấy kết quả `1`. Với bản sau, `up -d` chờ health check. Từ terminal thứ hai trong cùng thư mục, sau khi container `db` chạy, gọi `docker compose exec -T db touch /tmp/start-postgres` trong thời gian chờ health check. Khi `up -d` hoàn tất, đợi `probe` thoát rồi xem log để thấy kết quả `1`. Dùng `docker compose ps -a` để kiểm tra exit code của `probe` do `up` khởi động.

#### Debugging
Đối chiếu log của `db` và `probe`. Phân biệt lỗi DNS, lỗi kết nối và lỗi xác thực. Kiểm tra trạng thái health bằng `docker compose ps`.

#### Tools
Docker Compose v2, `pg_isready` và `psql` đi cùng image PostgreSQL 16.

#### Solution
Cho `probe` chờ health check TCP của DB báo healthy. `SELECT 1` sau đó vẫn là bước kiểm tra đăng nhập và truy vấn riêng. Mật khẩu bên dưới chỉ là giá trị cho lab khép kín.

#### Code Before
```yaml
services:
  db:
    image: postgres:16
    entrypoint: ["sh", "-c", "until test -f /tmp/start-postgres; do sleep 1; done; exec docker-entrypoint.sh postgres"]
    environment:
      POSTGRES_PASSWORD: lab-password
    healthcheck:
      test: ["CMD", "pg_isready", "-h", "127.0.0.1", "-U", "postgres"]
      interval: 1s
      timeout: 1s
      retries: 30
      start_period: 2m
  probe:
    image: postgres:16
    entrypoint: ["psql", "-h", "db", "-U", "postgres", "-tAc", "SELECT 1"]
    environment:
      PGPASSWORD: lab-password
    depends_on:
      db:
        condition: service_started
```

#### Code After
```yaml
services:
  db:
    image: postgres:16
    entrypoint: ["sh", "-c", "until test -f /tmp/start-postgres; do sleep 1; done; exec docker-entrypoint.sh postgres"]
    environment:
      POSTGRES_PASSWORD: lab-password
    healthcheck:
      test: ["CMD", "pg_isready", "-h", "127.0.0.1", "-U", "postgres"]
      interval: 1s
      timeout: 1s
      retries: 30
      start_period: 2m
  probe:
    image: postgres:16
    entrypoint: ["psql", "-h", "db", "-U", "postgres", "-tAc", "SELECT 1"]
    environment:
      PGPASSWORD: lab-password
    depends_on:
      db:
        condition: service_healthy
```

#### Trade-off
Health check thêm thời gian chờ và cần chọn timeout phù hợp. Nếu ứng dụng cần bảng cụ thể để nhận traffic, cần thêm bước migrate và readiness riêng. Một lần `SELECT 1` thành công cũng chỉ xác nhận thời điểm thử.

#### Prevention
Chạy kiểm thử cold start với volume sạch và khởi động lại DB khi API đang chạy. Xác nhận ứng dụng tái kết nối hoặc báo trạng thái chưa sẵn sàng theo thiết kế.

#### Interview Answer
Tôi sẽ đối chiếu thời điểm app thử kết nối với lúc PostgreSQL bắt đầu nhận TCP. Khi container chỉ mới chạy, app có thể thử quá sớm. Tôi sẽ dùng `service_healthy` cho khởi động và kiểm tra riêng migration, quyền đăng nhập và trường hợp DB restart sau đó.

## cv-mapping

| Skill | CV Section | Project | Evidence | Evidence Level | Interview Application |
|---|---|---|---|---|---|
| Node.js | Technical Skills + Experience | DNA Explorer | Đóng gói ứng dụng Node.js và PostgreSQL bằng Docker Compose. | Có minh chứng dự án | Nói stack đã đóng gói. Kiến thức bổ trợ phỏng vấn về event loop và đường ghi tham khảo. |
| PostgreSQL | Technical Skills + Experience | DNA Explorer | Đóng gói ứng dụng có PostgreSQL. | Có minh chứng dự án | Kiến thức bổ trợ phỏng vấn về khóa ngoại, version và index. |
| Docker Compose | Experience | DNA Explorer | Đóng gói ứng dụng Node.js và PostgreSQL với Compose. | Có minh chứng dự án | Chuẩn bị nội dung cấu hình và bước kiểm tra thực tế. |
| Role, Department, Project-level Permission | Experience | DNA Explorer | Bổ sung quyền theo vai trò trong luồng feedback. | Có minh chứng dự án | Kể rule mình thực hiện. Kiến thức bổ trợ phỏng vấn về scope theo đề cương. |
| Feedback Workflow, Business Flow Outline | Experience | DNA Explorer | Công cụ tạo đề cương cho BA. Bổ sung ưu tiên comment, assignee và bộ lọc cho feedback. | Có minh chứng dự án | Mô tả vòng rà soát từ góc nhìn BA và ranh giới phần việc. |

## english

### EN: What was DNA Explorer used for?

**VI:** DNA Explorer được dùng để làm gì?

**Answer:** It was an internal web tool. It turned documents and source code into a business flow outline. Business analysts used the outline in talks with clients.

**Answer VI:** Đó là công cụ web nội bộ. Nó chuyển tài liệu và source code thành đề cương luồng nghiệp vụ. BA dùng đề cương khi trao đổi với khách hàng.

**Vocabulary:** internal /ɪnˈtɝnəl/ nội bộ, outline /ˈaʊtˌlaɪn/ đề cương

**Grammar:** `Turn A into B` diễn tả chuyển đổi từ A thành B.

### EN: Which feedback features did you add?

**VI:** Bạn đã bổ sung những tính năng feedback nào?

**Answer:** I added comment priorities, role-based permissions, assignees, and filters. These features were part of the feedback workflow.

**Answer VI:** Tôi thêm mức ưu tiên cho comment, quyền theo vai trò, người xử lý và bộ lọc. Các tính năng này thuộc luồng feedback.

**Vocabulary:** assignee /əˌsaɪˈni/ người được giao, filter /ˈfɪltɚ/ bộ lọc

**Grammar:** `Were part of` diễn tả việc thuộc về một phần lớn hơn trong quá khứ.

### EN: How did you package the application?

**VI:** Bạn đóng gói ứng dụng như thế nào?

**Answer:** I used Docker Compose. I packaged the Node.js app and PostgreSQL together.

**Answer VI:** Tôi dùng Docker Compose. Tôi đóng gói ứng dụng Node.js cùng PostgreSQL.

**Vocabulary:** package /ˈpækɪdʒ/ đóng gói, together /təˈɡɛðɚ/ cùng nhau

**Grammar:** `Used` và `packaged` là động từ quá khứ đơn để kể phần việc đã làm.

### EN: How would you check who can edit a feedback item?

**VI:** Bạn sẽ kiểm tra ai được sửa một phản hồi thế nào?

**Answer:** I would find the outline that owns the item. Then I would check the user's role in that outline before saving the change.

**Answer VI:** Tôi sẽ tìm đề cương chứa phản hồi. Sau đó tôi kiểm tra vai trò của người dùng trong đề cương đó trước khi lưu thay đổi.

**Vocabulary:** own /oʊn/ sở hữu, change /tʃeɪndʒ/ thay đổi

**Grammar:** `Before + V-ing` diễn tả bước cần làm trước một thao tác khác.

### EN: What would you do if two people assigned the same item at once?

**VI:** Bạn sẽ xử lý thế nào nếu hai người gán cùng một mục đồng thời?

**Answer:** I would check the item version when saving the change. If the version is old, I would ask the user to reload the item and check the new assignee.

**Answer VI:** Tôi sẽ kiểm tra phiên bản của mục lúc lưu. Nếu phiên bản đã cũ, tôi sẽ đề nghị người dùng tải lại mục và xem người đang được giao.

**Vocabulary:** version /ˈvɝʒən/ phiên bản, reload /ˌriˈloʊd/ tải lại

**Grammar:** `Ask someone to do something` diễn tả yêu cầu ai thực hiện một việc.

### EN: How would you check if the database is ready?

**VI:** Bạn sẽ kiểm tra DB đã sẵn sàng thế nào?

**Answer:** I would first check if the server accepts connections. Then I would test the login and check if the app has the tables it needs.

**Answer VI:** Trước hết tôi kiểm tra server đã nhận kết nối chưa. Sau đó tôi thử đăng nhập và kiểm tra các bảng ứng dụng cần.

**Vocabulary:** accept /əkˈsɛpt/ chấp nhận, connection /kəˈnɛkʃən/ kết nối

**Grammar:** `Check if + mệnh đề` dùng để kiểm tra một điều kiện có đúng hay không.

## quick-review

### Key concepts

- Dữ kiện CV: DNA Explorer là công cụ web nội bộ tạo đề cương luồng nghiệp vụ cho BA. Phần việc được ghi là ưu tiên comment, phân quyền theo vai trò, gán người xử lý, lọc feedback và đóng gói Node.js cùng PostgreSQL bằng Compose.
- Khi vẽ thiết kế tham khảo, bắt đầu bằng phiên bản đề cương, phản hồi và người xử lý. Nếu BA cần truy lại bối cảnh lúc góp ý, giữ mã mục cùng phiên bản đề cương.

### Mechanisms

- Danh tính xác thực → tài nguyên và phạm vi → vai trò của người thao tác → điều kiện người nhận → ghi → phản hồi đã commit.
- Lọc theo phạm vi và điều kiện cursor cùng chiều với `ORDER BY`, rồi giới hạn số dòng. Thêm khóa phá hòa để thứ tự xác định. Dùng `IS NULL` cho tập chưa gán.
- Compose chờ health check khi cấu hình `service_healthy`. Bước đăng nhập, migration và phục hồi sau khi DB restart cần phép kiểm riêng.

### Common mistakes

- Suy ra quyền sửa từ việc được giao xử lý, hoặc thay đổi phạm vi theo ID do UI gửi mà không đối chiếu tài nguyên.
- Lẫn giá trị «không lọc» với «chưa có người được giao». Gắn feedback với index mảng rồi mất đích sau khi sắp xếp.
- Gắn số liệu, chức danh, quy mô team hoặc kiến trúc tạo đề cương vào câu trả lời dự án khi chưa có dữ kiện xác nhận.

### Production solutions

- Cập nhật theo version khi hai người có thể sửa cùng mục. Khi xung đột, tải lại dữ liệu trước khi đề nghị ghi tiếp.
- Kiểm chứng index bằng plan trên dữ liệu đại diện. Thử cold start để thấy khoảng cách giữa lúc container chạy và DB nhận kết nối.

### Interview keywords

- `business flow outline`, `feedback workflow`, `scoped role`, `assignee`, `stable ID`, `keyset pagination`, `service_healthy`.

### Câu hỏi đào sâu

- Nếu thu hồi membership và thay assignee diễn ra cùng lúc, quy tắc nào phải đúng sau commit và hai thao tác sắp thứ tự ở đâu?
- Nếu BA đổi điều kiện lọc trong lúc một trang đang tải, kết quả cũ nên được xử lý như thế nào trước khi ghép vào danh sách?
