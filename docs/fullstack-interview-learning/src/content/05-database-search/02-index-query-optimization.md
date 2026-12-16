Một API đọc chậm vì PostgreSQL quét quá nhiều dòng, vì planner ước lượng sai hay vì API gửi quá nhiều câu SQL? Bài này đi từ query thực tế đến execution plan và cách kiểm tra bản sửa bằng cùng dữ liệu đầu vào. Bạn có thể dùng quy trình này để trả lời phỏng vấn PostgreSQL từ góc nhìn của người đã làm cả UI lẫn backend.

## objectives

- Chọn thứ tự cột của B-tree theo các điều kiện equality, range và yêu cầu sắp xếp của truy vấn.
- Giải thích lựa chọn giữa Seq Scan, Index Scan, Bitmap Heap Scan và Index Only Scan.
- Đọc được estimated rows, actual rows, thời gian trung bình mỗi loop và buffer trong một plan.
- Tái hiện N+1 ở tầng ứng dụng và sửa bằng một truy vấn gom lô mà vẫn giữ đúng kết quả API.
- Phân biệt cách đo câu SQL ghi dữ liệu với cách triển khai index khi bảng đang phục vụ ghi.

## vocabulary

| Technical Term | American IPA | Nghĩa tiếng Việt | Ý nghĩa kỹ thuật |
|---|---|---|---|
| index | /ˈɪndɛks/ | chỉ mục | Cấu trúc phụ giúp truy cập dữ liệu theo toán tử và thứ tự mà loại index hỗ trợ |
| composite index | /kəmˈpɑzət ˈɪndɛks/ | chỉ mục ghép | Chỉ mục có nhiều cột khóa, với thứ tự ảnh hưởng đến đường quét của B-tree |
| selectivity | /səˌlɛkˈtɪvəti/ | độ chọn lọc | Tỷ lệ dòng dự kiến thỏa điều kiện trong ngữ cảnh planner |
| sequential scan | /sɪˈkwɛnʃəl skæn/ | quét tuần tự | Đi qua bảng và kiểm điều kiện trên các dòng có thể đọc |
| heap | /hip/ | vùng lưu bảng | Nơi bản ghi bảng được lưu trong cơ chế heap mặc định của PostgreSQL |
| bitmap | /ˈbɪtˌmæp/ | bản đồ bit | Cấu trúc ghi nhận vị trí ứng viên để truy cập heap theo block |
| covering index | /ˈkʌvərɪŋ ˈɪndɛks/ | chỉ mục bao phủ | Có đủ giá trị cần thiết để phục vụ truy vấn từ index về mặt dữ liệu |
| visibility map | /ˌvɪzəˈbɪləti mæp/ | bản đồ khả kiến | Ghi nhận theo trang heap, gồm bit all-visible dùng trong Index Only Scan |
| query plan | /ˈkwɪri plæn/ | kế hoạch truy vấn | Cây thao tác planner chọn để executor chạy |
| round trip | /ˈraʊnd trɪp/ | một lượt đi và về | Một lần ứng dụng gửi yêu cầu và nhận kết quả từ database |

## fundamentals

### WHAT: Index tạo đường truy cập, planner chọn kế hoạch

B-tree là loại index mặc định khi tạo index thông thường bằng `CREATE INDEX`. Nó phục vụ các toán tử như `=`, `<`, `>` theo thứ tự khóa và có thể cung cấp thứ tự cho `ORDER BY` tương thích. PostgreSQL còn có các access method khác, chẳng hạn GIN cho một số truy vấn phần tử hoặc chứa trên kiểu phù hợp. Chọn dựa vào toán tử của truy vấn và operator class. Inverted index trong Elasticsearch xem bài 5.4. [PostgreSQL 17, Index Types](https://www.postgresql.org/docs/17/indexes-types.html)

### WHY: Cùng một câu SQL có thể cần đường quét khác nhau

Lấy vài dòng trong bảng lớn thường hợp với việc tìm qua index rồi đọc các tuple tương ứng. Khi cần phần lớn bảng, duyệt từng tham chiếu heap từ index có thể đắt hơn một lần quét bảng. Planner dùng thống kê và mô hình cost để so các plan có thể thực thi. Giá trị tham số, phân phối dữ liệu, kích thước bảng và `LIMIT` đều có thể đổi lựa chọn. `cost` là đơn vị tương đối, còn `actual time` là số đo bằng mili giây.

### HOW: Chọn cột theo vùng quét và thứ tự cần trả

Với B-tree `(team_id, status, created_at DESC, id DESC)`, truy vấn có `team_id = 7 AND status = 'open'` cố định hai khóa đầu. Điều kiện ngày ở cột tiếp theo thu hẹp vùng quét. `ORDER BY created_at DESC, id DESC` có thể dùng cùng thứ tự đó để dừng sớm với `LIMIT`. Thứ tự viết các vế `AND` không quyết định thứ tự index. Nếu hai cột đầu đều được lọc bằng equality cho query này, chọn thứ tự theo các query khác cũng cần dùng prefix.

Trong PostgreSQL 17, equality ở các cột dẫn đầu và inequality đầu tiên tiếp theo giới hạn vùng B-tree phải đọc. Điều kiện ở cột sau vẫn có thể được kiểm trong index để giảm heap fetch. Truy vấn chỉ lọc cột sau vẫn có thể dùng index, nhưng phải cân nhắc chi phí quét rộng. PostgreSQL 18 bổ sung B-tree skip scan. Khi planner thấy có lợi, nó có thể thực hiện nhiều lần dò cho các giá trị khác nhau của cột dẫn đầu. Kiểm tra phiên bản cùng plan trước khi kết luận. [PostgreSQL 17, Multicolumn Indexes](https://www.postgresql.org/docs/17/indexes-multicolumn.html), [PostgreSQL 18, Multicolumn Indexes](https://www.postgresql.org/docs/18/indexes-multicolumn.html)

### Khi nào dùng, khi nào không

- Dùng index khi có truy vấn quan trọng và biết điều kiện lọc, join hoặc sort của truy vấn đó. Xem thêm tần suất ghi vì mỗi cấu trúc bổ sung tăng công bảo trì.
- Cân nhắc partial index cho tập con thường đọc, ví dụ hàng đang chờ. Planner phải suy ra điều kiện truy vấn kéo theo predicate của index lúc lập plan. Generic plan với `status = $1` thường thiếu thông tin để chứng minh `status = 'pending'`. [PostgreSQL 17, Partial Indexes](https://www.postgresql.org/docs/17/indexes-partial.html)
- N+1 xuất hiện khi code đọc danh sách một lần rồi đọc thêm dữ liệu một lần cho từng phần tử. Sửa hình dạng truy cập bằng batch hoặc JOIN. Index có thể giảm thời gian từng câu con, còn số lượt gọi SQL vẫn là `1 + N`.

### Hiểu lầm thường gặp

- Có index bao phủ mới chỉ đủ dữ liệu để xét Index Only Scan. PostgreSQL còn phải xác nhận tuple visible cho snapshot hiện tại.
- `EXPLAIN ANALYZE` thực thi câu lệnh. INSERT, UPDATE, DELETE và các tác động của hàm hoặc trigger có thể xảy ra.
- Một Nested Loop có nhiều `loops` là nhiều lần chạy node trong cùng một statement. N+1 ở ứng dụng là nhiều statement riêng. Đo cả hai bằng công cụ đúng tầng.

## internals

Lần một truy vấn lọc và lấy vài dòng theo khóa B-tree. Giả sử access method là B-tree và bảng dùng heap mặc định.

| Bước | Cơ chế PostgreSQL | Cách kiểm chứng |
|---|---|---|
| 1. Ước lượng | Planner dùng thống kê để ước tính số dòng và cost của các đường truy cập | Đọc `cost` và `rows` của từng node |
| 2. Tìm vùng khóa | B-tree đi từ trang gốc qua các tầng tới trang lá rồi duyệt các entry phù hợp | Xem `Index Cond`, so với `Filter` áp lên dòng ứng viên |
| 3. Xác định dữ liệu cần đọc | Index Scan thông thường truy cập heap để lấy dữ liệu và kiểm visibility. Index Only Scan có đủ giá trị trong index nếu access method hỗ trợ | Xem projection và loại scan |
| 4. Kiểm visibility | Với Index Only Scan, executor thử bit all-visible của trang heap. Nếu bit chưa bật, nó tra heap để kiểm tuple | Xem `Heap Fetches` khi chạy thật |
| 5. Tổng hợp số đo | Node có thể được gọi nhiều lần, như phía trong Nested Loop | Đọc `actual time`, `rows`, `loops` và `Buffers` cùng nhau |

`INCLUDE` mang cột payload ở lá B-tree để có thể trả kết quả từ index. Payload không tham gia thứ tự khóa, điều kiện tìm theo khóa hoặc tính duy nhất của unique index. VACUUM có thể đặt bit all-visible khi mọi tuple còn lại trên trang thỏa điều kiện visibility. Thao tác đổi dữ liệu có thể xóa bit đó. Vì vậy cùng một Index Only Scan có thể có `Heap Fetches: 0` sau VACUUM và có heap fetch sau UPDATE. [PostgreSQL 17, Index-Only Scans](https://www.postgresql.org/docs/17/indexes-index-only-scans.html)

Đọc dòng minh họa `(actual time=0.010..0.030 rows=2 loops=500)`. Trung bình mỗi lần chạy, node trả dòng đầu sau 0,010 ms và hoàn tất sau 0,030 ms. Với plan tuần tự, khoảng `0.030 × 500 = 15 ms` là thời gian tích lũy gần đúng của node này, còn số dòng cộng dồn xấp xỉ 1000. Node cha thường bao gồm thời gian chạy node con. Buffer ở node cha cũng bao gồm hoạt động của node con. `shared hit` là tìm thấy block trong shared buffers, còn `shared read` có thể được hệ điều hành phục vụ qua cache. [PostgreSQL 17, Using EXPLAIN](https://www.postgresql.org/docs/17/using-explain.html)

### Mô hình đơn giản hóa và implementation thực tế

Có thể vẽ B-tree như danh sách được sắp xếp để thấy khoảng nào liền nhau. Cây thật có trang, con trỏ tuple, khả năng quét thuận hoặc ngược và chi phí đọc heap. Bitmap Heap Scan gom các vị trí ứng viên để đọc heap theo block, nên thường cần sort riêng nếu query đòi thứ tự từ index. Nếu bitmap mất độ chính xác tới từng tuple vì bộ nhớ, executor kiểm lại điều kiện trên các dòng ở block lossy. Dùng plan thực để kiểm cả đường truy cập lẫn công việc phía sau scan. [PostgreSQL 17, Combining Multiple Indexes](https://www.postgresql.org/docs/17/indexes-bitmap-scans.html)

## workflow

```flow
title: Chẩn đoán endpoint đọc chậm
Đo ở tầng API | Ghi số statement mỗi request cùng tham số đại diện và số dòng trả về.
Lấy execution plan | Chạy EXPLAIN trước, rồi đo ANALYZE và BUFFERS ở môi trường thử phù hợp.
Đọc chỗ lệch | So estimated rows với actual rows và xem node nào lặp hoặc đọc nhiều block.
Sửa đúng tầng | Sửa điều kiện hoặc index nếu DB quét nhiều, gom lô nếu code gửi N+1.
Đo lại cùng đầu vào | So kết quả nghiệp vụ, buffers, số statement và chi phí ghi phát sinh.
```

Bắt đầu từ một request cụ thể. Nếu log cho thấy nhiều câu cùng mẫu, gom lô rồi mới tối ưu câu còn lại. Nếu chỉ một câu đã chậm, xem đầu ra của node nhỏ và node cha để tìm nơi sai lệch lan lên.

Trong simulator `pg-scan`, giữ **Số row** cố định và đổi **Selectivity (% row khớp)** từ 0,1% lên 100%. So cost của Seq Scan, Index Scan và Bitmap Heap Scan. Sau đó giữ selectivity cố định, tăng **Correlation (0..1)** và xem thành phần chi phí đọc heap thay đổi thế nào. Dùng ví dụ 1 để đối chiếu với planner thật, nơi dữ liệu và thống kê quyết định kết quả.

## code

Các ví dụ dùng PostgreSQL 17. Chạy mỗi setup trong session thử nghiệm. Dự đoán kết quả truy vấn trước khi nhìn plan. Tên node, thời gian và buffer count có thể thay đổi theo máy và trạng thái cache.

### Ví dụ 1: B-tree phục vụ cả bộ lọc lẫn trang đầu

Một endpoint lấy ba ID mới nhất của đội 7 trong trạng thái mở. Giữ nguyên query rồi đo trước và sau `CREATE INDEX`.

```sql
CREATE TEMP TABLE feed (
  id integer NOT NULL, team_id integer NOT NULL, status text NOT NULL,
  created_at timestamptz NOT NULL
);
INSERT INTO feed
SELECT n, n % 100, CASE WHEN n % 3 = 0 THEN 'closed' ELSE 'open' END,
       TIMESTAMPTZ '2026-01-01 00:00+00' + n * INTERVAL '1 minute'
FROM generate_series(1, 50000) AS g(n);
ANALYZE feed;

EXPLAIN (ANALYZE, BUFFERS)
SELECT id FROM feed
WHERE team_id = 7 AND status = 'open'
  AND created_at >= TIMESTAMPTZ '2026-01-01 00:00+00'
ORDER BY created_at DESC, id DESC LIMIT 3;

CREATE INDEX feed_lookup_idx ON feed (team_id, status, created_at DESC, id DESC);
EXPLAIN (ANALYZE, BUFFERS)
SELECT id FROM feed
WHERE team_id = 7 AND status = 'open'
  AND created_at >= TIMESTAMPTZ '2026-01-01 00:00+00'
ORDER BY created_at DESC, id DESC LIMIT 3;
```

Chạy riêng SELECT để thấy `49907, 49807, 49607` theo thứ tự. Lần EXPLAIN đầu phải quét bảng vì chưa có index. Sau khi tạo, tìm đường truy cập có thứ tự dưới node Limit và kiểm tra Sort có còn xuất hiện hay không. Hai cột đầu cố định nhóm khóa, cột thời gian cùng ID duy trì thứ tự trong nhóm.

**Lỗi thường gặp** Chọn `(created_at, team_id, status)` chỉ vì thời gian có nhiều giá trị khác nhau. Với query này, khoảng thời gian rộng có thể xen nhiều đội và trạng thái.

**Ứng dụng production** Chọn bộ tham số gồm đội có nhiều và ít bản ghi, rồi kiểm plan của cả hai trước khi thêm index.

### Ví dụ 2: Index Only Scan rồi vẫn phải đọc heap

Một bảng tra cứu ít thay đổi dùng index mang cả mã và tên. Chạy VACUUM như statement riêng ngoài khối transaction.

```sql
CREATE TEMP TABLE lookup (code integer NOT NULL, label text NOT NULL);
INSERT INTO lookup SELECT n, 'label-' || n FROM generate_series(1, 10000) AS g(n);
CREATE INDEX lookup_cover_idx ON lookup (code) INCLUDE (label);
VACUUM (ANALYZE) lookup;

EXPLAIN (ANALYZE, BUFFERS) SELECT label FROM lookup WHERE code = 24;
UPDATE lookup SET label = 'changed' WHERE code = 24;
EXPLAIN (ANALYZE, BUFFERS) SELECT label FROM lookup WHERE code = 24;
```

SELECT riêng trả `label-24` trước cập nhật và `changed` sau cập nhật. Nếu cả hai plan chọn Index Only Scan, quan sát `Heap Fetches`. Trên fixture không có snapshot giữ lại, sau VACUUM kỳ vọng bằng 0. UPDATE làm mất bit all-visible của trang bị sửa. Lần đọc thứ hai cần kiểm heap cho entry có trang chưa all-visible. Bảng tạm báo buffer loại `local`.

**Lỗi thường gặp** Thêm tất cả cột vào INCLUDE. Payload rộng làm index lớn và cập nhật payload phát sinh công bảo trì index.

**Ứng dụng production** Đo heap fetch trên bảng có nhịp ghi đại diện để xem một covering index có tạo lợi ích thực tế.

### Ví dụ 3: Đo UPDATE và quan sát thay đổi trước ROLLBACK

Đếm số điểm trong bảng tạm trước khi sửa, ngay sau khi chạy EXPLAIN và sau rollback. Gửi từng statement trong `psql` với autocommit mặc định để phần tạo và nạp bảng đã commit trước `BEGIN`.

```sql
CREATE TEMP TABLE measure_score (id integer PRIMARY KEY, score integer NOT NULL);
INSERT INTO measure_score VALUES (1, 10);
SELECT score FROM measure_score WHERE id = 1;

BEGIN;
EXPLAIN (ANALYZE, BUFFERS)
UPDATE measure_score SET score = score + 5 WHERE id = 1;
SELECT score FROM measure_score WHERE id = 1;
ROLLBACK;

SELECT score FROM measure_score WHERE id = 1;
```

Ba lần SELECT trả `10, 15, 10`. `ANALYZE` trong EXPLAIN bật thực thi và đo, nên session thấy giá trị mới trước khi rollback. Plan của UPDATE không có RETURNING có thể hiện `rows=0` ở node trên cùng vì nó không phát dòng kết quả, dù node con tìm thấy một dòng được cập nhật. Rollback hoàn tác UPDATE trong fixture. Công việc thực thi và thời gian giữ khóa đã xảy ra, sequence có thể đã tăng nếu câu lệnh dùng `nextval`, và tác động ngoài database có thể tồn tại. [PostgreSQL 17, EXPLAIN](https://www.postgresql.org/docs/17/sql-explain.html), [PostgreSQL 17, Sequence Functions](https://www.postgresql.org/docs/17/functions-sequence.html)

**Lỗi thường gặp** Thấy chữ EXPLAIN rồi chạy ngay một câu DELETE có ANALYZE trên bảng đang phục vụ.

**Ứng dụng production** Bắt đầu bằng plan ước lượng. Đo DML bằng fixture hoặc bản sao phù hợp sau khi kiểm tra trigger và tác động của câu lệnh.

## comparison

| Đường truy cập | Ưu điểm | Nhược điểm | Khi planner có thể chọn |
|---|---|---|---|
| Seq Scan | Duyệt bảng hiệu quả khi cần nhiều trang | Phải đi qua những trang có ít dòng phù hợp nếu bộ lọc rất hẹp | Bảng nhỏ hoặc tỷ lệ dòng khớp cao |
| Index Scan | Tìm theo điều kiện khóa, có thể trả theo thứ tự B-tree | Đọc heap rải rác có thể tốn khi trả nhiều dòng | Ít dòng khớp hoặc có `ORDER BY ... LIMIT` tương thích |
| Bitmap Index Scan + Bitmap Heap Scan | Gom lượt đọc heap theo block và có thể kết hợp nhiều index | Cần bitmap, có thể cần recheck hoặc sort | Kết quả có nhiều tuple ứng viên mà đọc từng heap tuple qua Index Scan tốn hơn |
| Index Only Scan | Có thể tránh nhiều lần tra heap ở trang all-visible | Cần index đủ dữ liệu và vẫn có thể chạm heap | Truy vấn hẹp trên bảng ít thay đổi, với index bao phủ phù hợp |

| Cách nạp dữ liệu con | Ưu điểm | Nhược điểm | Khi dùng |
|---|---|---|---|
| Batch theo danh sách ID | Giữ phân trang cha và dễ dựng mảng con rỗng | Tốn thêm statement, cần nhóm và giới hạn kích thước lô | API lấy một trang cha kèm tập con vừa phải |
| JOIN sau khi phân trang cha | Một statement, dùng một snapshot đọc của statement | Dòng cha có thể lặp, cần gom kết quả hoặc aggregate | Quan hệ có ít con hoặc chỉ cần số liệu đã gom |

## questions

### Q: Index là gì?
> type: fundamental | difficulty: junior | priority: P0 | skills: postgresql | project: -

**Ngắn:** Index là cấu trúc phụ PostgreSQL có thể dùng để tìm dữ liệu theo khóa. Với B-tree, tôi có thể tìm một khoảng giá trị hoặc lấy kết quả theo thứ tự trong index. Đổi lại, database phải duy trì index khi dữ liệu thay đổi.

**Sâu:** B-tree hỗ trợ thứ tự cùng các phép so sánh thích hợp. GIN phù hợp với một số toán tử chứa hoặc tìm theo thành phần. **Bẫy follow-up.** Bảng nhỏ vẫn có thể đọc nhanh hơn bằng Seq Scan vì khởi động một đường truy cập riêng cũng có chi phí.

### Q: Composite index hoạt động thế nào?
> type: fundamental | difficulty: middle | priority: P0 | skills: postgresql | project: -

**Ngắn:** B-tree ghép sắp theo cột đầu rồi mới đến cột sau trong từng nhóm. Tôi đặt cột lọc bằng equality ở đầu nếu cần đọc một nhóm, rồi chọn cột range hoặc thứ tự cần lấy.

**Sâu:** Với `(tenant_id, date)`, một tenant và một khoảng ngày tạo đoạn khóa liền nhau. Với hai equality, workload các truy vấn dùng một cột giúp quyết định cột nào đứng trước. **Bẫy follow-up.** Điều kiện chỉ trên cột sau vẫn có thể dùng index. Từ PostgreSQL 18, xem thêm khả năng planner chọn skip scan.

### Q: EXPLAIN khác EXPLAIN ANALYZE thế nào?
> type: fundamental | difficulty: middle | priority: P0 | skills: postgresql | project: -

**Ngắn:** EXPLAIN cho tôi plan ước lượng. Thêm ANALYZE thì PostgreSQL chạy câu lệnh để ghi số dòng và thời gian thực tế. Với câu ghi, tôi kiểm tra tác động và chọn môi trường thử trước khi chạy.

**Sâu:** `EXPLAIN (ANALYZE, BUFFERS, TIMING OFF)` vẫn thực thi, báo số dòng và buffer mà bỏ timing chi tiết của từng node. **Bẫy follow-up.** `ANALYZE table_name` là lệnh thu thập thống kê, dù có chung từ khóa.

### Q: N+1 query là gì?
> type: fundamental | difficulty: junior | priority: P0 | skills: postgresql | project: -

**Ngắn:** Một câu lấy danh sách cha, rồi mỗi cha lại phát sinh một câu lấy con. Hai mươi cha sẽ thành hai mươi mốt câu SQL. Tôi xác nhận bằng log theo request rồi gom phần truy vấn con.

**Sâu:** Chạy các câu con bằng `Promise.all` có thể chồng thời gian chờ nhưng vẫn gửi đủ N câu và tăng cạnh tranh connection. **Bẫy follow-up.** Một Nested Loop có N lượt ở node con vẫn thuộc một statement.

### Q: Vì sao Index Only Scan vẫn có Heap Fetches?
> type: mechanism | difficulty: senior | priority: P0 | skills: postgresql | project: -

**Ngắn:** Index có đủ giá trị cần trả nhưng visibility còn phụ thuộc snapshot. Nếu trang heap chưa được đánh dấu all-visible, PostgreSQL phải kiểm tuple ở heap. Tôi nhìn Heap Fetches để biết bao nhiêu lượt tra đã xảy ra.

**Sâu:** UPDATE có thể xóa bit all-visible của trang. VACUUM có thể đặt lại khi trang đủ điều kiện. **Bẫy follow-up.** Thêm INCLUDE chỉ giải quyết phần dữ liệu mà index mang, nên tải ghi cao vẫn có thể làm lợi ích thấp.

### Q: actual time 0.020..0.060 và loops=200 nên đọc thế nào?
> type: mechanism | difficulty: middle | priority: P0 | skills: postgresql | project: -

**Ngắn:** Hai số là thời gian trung bình mỗi lượt để có dòng đầu và để hoàn tất node, tính bằng mili giây. Khoảng 0,060 nhân 200 là 12 ms tích lũy ở node đó trong plan tuần tự.

**Sâu:** Actual rows cũng là số dòng trung bình mỗi lượt. So giá trị đó với estimated rows của node trước khi nhân loops để tính tổng. **Bẫy follow-up.** Đừng cộng cơ học thời gian node cha với node con hoặc diễn giải 12 ms thành latency của toàn API.

### Q: PostgreSQL chọn Seq Scan dù đã có index, bạn kiểm gì trước?
> type: practical | difficulty: middle | priority: P0 | skills: postgresql | project: -

**Ngắn:** Tôi xem query lấy bao nhiêu dòng, điều kiện có dùng được khóa index và thống kê có khớp dữ liệu hiện tại không. Nếu truy vấn cần phần lớn bảng thì Seq Scan có thể là lựa chọn đúng.

**Sâu:** So estimated và actual rows, rồi đọc buffers và điều kiện tại node. Có thể thử thay đổi cấu hình scan cục bộ để so plan trong môi trường thử. **Bẫy follow-up.** Ép bỏ Seq Scan để đo phản chứng chỉ cho biết chi phí của plan khác với fixture đó.

### Q: Lệch estimated rows rất lớn sau một đợt nhập dữ liệu thì sửa gì?
> type: production | difficulty: middle | priority: P1 | skills: postgresql | project: -

**Ngắn:** Tôi xác nhận phân phối vừa đổi và xem lần cập nhật thống kê gần nhất. Tôi chạy ANALYZE khi phù hợp rồi đo lại cùng tham số để xem estimate đã sát hơn chưa.

**Sâu:** Nếu thống kê từng cột có vẻ đúng nhưng bộ lọc kết hợp vẫn ước lượng lệch do các cột liên quan, cân nhắc extended statistics cho nhóm cột đó. **Bẫy follow-up.** Tăng thống kê có thể giúp chọn plan tốt hơn mà tên node vẫn giữ nguyên ở một số input. [PostgreSQL 17, Statistics Used by the Planner](https://www.postgresql.org/docs/17/planner-stats.html)

### Q: JOIN để sửa N+1 có làm sai LIMIT của danh sách không?
> type: follow-up | difficulty: senior | priority: P0 | skills: postgresql | project: -

**Ngắn:** Có thể. LIMIT sau JOIN cắt số dòng đã ghép, nên một cha nhiều con có thể chiếm gần hết trang. Tôi lấy trang cha trước rồi mới JOIN hoặc batch con theo ID.

**Sâu:** Phân trang cha cần `ORDER BY` có khóa phân xử đồng hạng. Sau khi JOIN, sắp xếp kết quả cuối theo thứ tự mong muốn và gom con. **Bẫy follow-up.** Hai statement batch ở READ COMMITTED có thể đọc hai snapshot khác nhau. Xem bài 5.3 nếu API cần chúng nhất quán theo cùng snapshot.

### Q: Tạo index trên bảng đang có ghi thì bạn triển khai thế nào?
> type: production | difficulty: senior | priority: P0 | skills: postgresql | project: -

**Ngắn:** Tôi cân nhắc CREATE INDEX CONCURRENTLY để các ghi thông thường vẫn chạy. Tôi đặt lệnh ở bước migration chạy ngoài transaction block và theo dõi đến khi index hợp lệ.

**Sâu:** Build concurrent cần nhiều lượt quét và có thể chờ transaction hoặc snapshot cũ. Nếu thất bại, có thể để lại index invalid. Kiểm tra catalog và xử lý index đó trước khi chạy lại. **Bẫy follow-up.** Tên index đã tồn tại chưa chứng minh nó valid hay đúng định nghĩa. [PostgreSQL 17, CREATE INDEX](https://www.postgresql.org/docs/17/sql-createindex.html)

### Q: Vì sao có index occurred_at mà ép sang ngày vẫn quét rộng?
> type: practical | difficulty: middle | priority: P1 | skills: postgresql | project: -

**Ngắn:** Index sắp theo timestamp gốc, còn query lọc kết quả sau khi biến đổi timestamp. Tôi tính hai mốc đầu ngày theo múi giờ đã chọn rồi so trực tiếp với cột theo khoảng nửa mở.

**Sâu:** Dùng `>= start` và `< end` để hai ngày kề nhau không lấy trùng phần tử biên. Với ngày địa phương, tính hai mốc theo lịch địa phương để xử lý ngày đổi giờ. **Bẫy follow-up.** Expression index là một lựa chọn nếu biểu thức thích hợp, hợp lệ cho index và query khớp với biểu thức đó.

## cases

### Case: Trang tác giả phát sinh một lượt gọi DB cho mỗi thẻ
> group: performance | tech: postgresql | priority: P0 | project: -

#### Scenario
Case minh họa: Endpoint lấy một trang tác giả và hiện danh sách bài viết bên dưới mỗi người. Một tác giả chưa có bài.

#### Symptom
Fixture có ba tác giả, log ghi bốn statement. Tăng số tác giả khiến số statement tăng tương ứng.

#### Root Cause
Đoạn dựng kết quả gọi query con trong vòng lặp. Đây là chi phí do hình dạng truy cập ở backend.

#### Reproduction
Chạy từng block JS độc lập. Hàm giả lập đếm số lần gọi DB. So JSON của cả hai bản và số statement. Khi thử trên SQL thật, batch tương ứng với `SELECT author_id, title FROM posts WHERE author_id = ANY($1::int[]) ORDER BY author_id, id`.

#### Debugging
Gắn request ID rồi nhóm các câu con cùng mẫu theo request. Kiểm tra cả tác giả không có bài để yêu cầu về hình dạng JSON được giữ nguyên.

#### Tools
Log truy vấn của ứng dụng, tracing và bộ đếm trong fixture.

#### Solution
Đọc con một lần qua tập ID, rồi nhóm theo ID của cha.

#### Code Before
```js run
const authors = [1, 2, 3];
const posts = [{ author: 1, title: "A" }, { author: 3, title: "B" }];
let statements = 0;
function getAuthors() {
  statements++;
  return authors;
}

function getPosts(ids) {
  statements++;
  return posts.filter(post => ids.includes(post.author));
}

const ids = getAuthors();
const result = ids.map(id => [id, getPosts([id]).map(post => post.title)]);
console.log(JSON.stringify(result), statements);
```
```output
[[1,["A"]],[2,[]],[3,["B"]]] 4
```

#### Code After
```js run
const authors = [1, 2, 3];
const posts = [{ author: 1, title: "A" }, { author: 3, title: "B" }];
let statements = 0;
function getAuthors() {
  statements++;
  return authors;
}

function getPosts(ids) {
  statements++;
  return posts.filter(post => ids.includes(post.author));
}

const ids = getAuthors();
const byAuthor = new Map(ids.map(id => [id, []]));
for (const post of getPosts(ids)) byAuthor.get(post.author).push(post.title);
const result = ids.map(id => [id, byAuthor.get(id)]);
console.log(JSON.stringify(result), statements);
```
```output
[[1,["A"]],[2,[]],[3,["B"]]] 2
```

#### Trade-off
Batch thêm bộ nhớ để nhóm con. Giới hạn kích thước trang và chọn trường cần trả, nhất là khi một cha có nhiều con.

#### Prevention
Kiểm số statement với một trang có nhiều cha, đồng thời so thứ tự và mảng rỗng trong payload.

#### Interview Answer
Tôi sẽ đếm số query theo từng request. Nếu trùng mẫu truy vấn con và chỉ đổi ID, tôi lấy một lô theo danh sách ID của trang rồi nhóm lại. Tôi kiểm cả số câu SQL và kết quả API để tránh đổi trải nghiệm người dùng.

### Case: Lọc báo cáo theo ngày UTC làm mất khoảng quét timestamp
> group: performance | tech: postgresql | priority: P0 | project: -

#### Scenario
Case minh họa: Báo cáo cần đúng một ngày UTC trên bảng sự kiện. Mã hiện tại đổi timestamp của từng dòng sang ngày rồi mới so.

#### Symptom
Kết quả đúng nhưng plan có thể lọc nhiều dòng dù ngày cần lấy chỉ chiếm một phần nhỏ.

#### Root Cause
Index có khóa là timestamp gốc. Điều kiện hiện tại áp vào một biểu thức khác với khóa đó.

#### Reproduction
Chạy setup rồi chạy cả hai EXPLAIN. Chạy riêng SELECT trong mỗi EXPLAIN để thấy cả hai đều trả 24. Bản sau có thể dùng khoảng thời gian làm `Index Cond`.

```sql
CREATE TEMP TABLE event_log (occurred_at timestamptz NOT NULL);
INSERT INTO event_log
SELECT TIMESTAMPTZ '2026-01-01 00:00+00' + n * INTERVAL '1 hour'
FROM generate_series(0, 23999) AS g(n);
CREATE INDEX event_log_at_idx ON event_log (occurred_at);
ANALYZE event_log;
```

#### Debugging
So điều kiện tại `Filter` với `Index Cond` và số dòng bị loại. Kiểm tra UTC được giữ ở cả hai biên.

#### Tools
`psql` và `EXPLAIN (ANALYZE, BUFFERS)`.

#### Solution
Viết lại thành khoảng nửa mở trên cột index đã có.

#### Code Before
```sql
EXPLAIN (ANALYZE, BUFFERS)
SELECT COUNT(*) FROM event_log
WHERE (occurred_at AT TIME ZONE 'UTC')::date = DATE '2026-02-05';
```

#### Code After
```sql
EXPLAIN (ANALYZE, BUFFERS)
SELECT COUNT(*) FROM event_log
WHERE occurred_at >= TIMESTAMPTZ '2026-02-05 00:00+00'
  AND occurred_at <  TIMESTAMPTZ '2026-02-06 00:00+00';
```

#### Trade-off
Ứng dụng phải tính đúng hai mốc nếu nhận ngày và múi giờ địa phương. Việc quét theo khoảng có lợi nhất khi lọc được một phần nhỏ dữ liệu.

#### Prevention
Test sự kiện ngay tại đầu và cuối ngày. So kết quả đếm của hai cách với dữ liệu quanh các mốc.

#### Interview Answer
Tôi sẽ kiểm xem bộ lọc nằm ở Index Cond hay Filter. Với ngày UTC, tôi đổi sang hai mốc UTC và so trực tiếp timestamp gốc. Sau đó tôi kiểm số đếm và plan với cùng fixture.

### Case: Planner vẫn ước lượng trạng thái hiếm theo dữ liệu trước đợt đồng bộ
> group: performance | tech: postgresql | priority: P1 | project: -

#### Scenario
Case minh họa: Một đợt đồng bộ chuyển phần lớn dòng trong bảng sang trạng thái cần xử lý. Báo cáo vẫn chạy với thống kê thu thập khi trạng thái đó hiếm.

#### Symptom
Plan ước lượng ít dòng `ready` hơn nhiều so với 9000 dòng thực tế. Dữ liệu và kết quả SELECT vẫn đúng.

#### Root Cause
Lần ANALYZE cuối diễn ra trước khi phân phối đổi. Bảng tạm trong fixture cũng không được autovacuum xử lý.

#### Reproduction
Chạy setup và Code Before. Sau đó chạy Code After trên cùng session. So `rows` ước lượng với `rows` thực tại node scan.

```sql
CREATE TEMP TABLE import_work (id integer, status text NOT NULL);
INSERT INTO import_work
SELECT n, CASE WHEN n <= 10 THEN 'ready' ELSE 'closed' END
FROM generate_series(1, 10000) AS g(n);
ANALYZE import_work;
UPDATE import_work SET status = 'ready' WHERE id <= 9000;
```

#### Debugging
Tra phân phối thực bằng GROUP BY và so với tần suất thống kê. Trong hệ thống thật, kiểm tra thời điểm ANALYZE tự động và thủ công.

#### Tools
`EXPLAIN (ANALYZE, BUFFERS)`, `pg_stats` và `pg_stat_all_tables`.

#### Solution
Thu lại thống kê sau thay đổi phân phối lớn, rồi đo cùng câu SQL.

#### Code Before
```sql
EXPLAIN (ANALYZE, BUFFERS)
SELECT id FROM import_work WHERE status = 'ready';
```

#### Code After
```sql
ANALYZE import_work;
EXPLAIN (ANALYZE, BUFFERS)
SELECT id FROM import_work WHERE status = 'ready';
```

#### Trade-off
ANALYZE dùng thời gian và tài nguyên. Thường lên lịch theo đợt đổi dữ liệu hoặc điều chỉnh ngưỡng cho bảng thay đổi mạnh, dựa trên sai lệch đã đo.

#### Prevention
Đo plan sau lần nạp có phân phối mới, nhất là nếu estimate sai có thể đẩy JOIN lớn vào một plan kém phù hợp.

#### Interview Answer
Tôi sẽ so số dòng thực với estimate ở node scan. Nếu phân phối vừa đổi, tôi cập nhật thống kê rồi đo lại. Trong fixture này, tên scan có thể giữ nguyên mà estimate đã sát dữ liệu hơn.

### Case: Bước tạo chỉ mục dừng ngay trong migration có transaction
> group: deployment | tech: postgresql | priority: P0 | project: -

#### Scenario
Case minh họa: Migration thêm index cho bảng đang phục vụ ghi. Lệnh concurrent được đặt dưới transaction do runner mở sẵn.

#### Symptom
PostgreSQL trả `25001` và dừng bước tạo index.

#### Root Cause
`CREATE INDEX CONCURRENTLY` cần quản lý nhiều giai đoạn bằng transaction riêng. PostgreSQL cấm lệnh này bên trong transaction block.

#### Reproduction
Trong database thử nghiệm, tạo bảng thường bằng lệnh dưới và giữ `psql` ở autocommit mặc định. Chạy Code Before từng statement, gồm cả ROLLBACK sau lỗi. Sau đó chạy Code After như một statement riêng. Khi xong, có thể dọn fixture bằng `DROP TABLE build_demo`.

```sql
CREATE TABLE build_demo (id integer, account_id integer);
```

#### Debugging
Xem log runner để xác định ai mở transaction. Sau build, kiểm tra `indisvalid` trong `pg_index` cho chính index.

#### Tools
`psql`, SQLSTATE, `pg_stat_progress_create_index` và `pg_index`.

#### Solution
Tách statement concurrent thành bước runner thực thi ngoài transaction block. Giữ cùng định nghĩa index.

#### Code Before
```sql
BEGIN;
CREATE INDEX CONCURRENTLY build_demo_account_idx ON build_demo (account_id);
ROLLBACK;
```

#### Code After
```sql
CREATE INDEX CONCURRENTLY build_demo_account_idx ON build_demo (account_id);
```

#### Trade-off
Build concurrent cho phép DML thông thường tiếp tục nhưng dùng tài nguyên, có thể chờ transaction cũ và không nằm trong cùng lần rollback của các bước DDL khác.

#### Prevention
Thử migration bằng cùng cấu hình runner. Khi retry sau lỗi build đã khởi động, kiểm tra xem có index invalid cần dọn rồi mới tạo lại.

#### Interview Answer
Tôi sẽ tìm transaction bao quanh câu CREATE INDEX. Với CONCURRENTLY, tôi chuyển riêng lệnh đó ra bước chạy autocommit, rồi kiểm tra tiến độ và trạng thái valid trước khi xác nhận hoàn tất.

## cv-mapping

| Skill | CV Section | Project | Evidence | Evidence Level | Interview Application |
|---|---|---|---|---|---|
| PostgreSQL | Technical Skills + Experience | DNA Explorer | Đóng gói ứng dụng Node.js và PostgreSQL bằng Docker Compose. | Có minh chứng dự án | Dẫn chứng khi nói về stack ứng dụng. Kiến thức bổ trợ phỏng vấn về index, EXPLAIN và N+1 nên giải thích bằng cách đo trên fixture hoặc tình huống giả định. |

## english

### EN: Why might PostgreSQL scan the whole table?

**VI:** Vì sao PostgreSQL có thể quét cả bảng?

**Answer:** The query may need most of the rows. A sequential scan can cost less than many separate visits to the table through an index.

**Answer VI:** Truy vấn có thể cần phần lớn dòng. Quét tuần tự có thể ít tốn kém hơn nhiều lượt truy cập riêng lẻ vào bảng qua index.

**Vocabulary:** sequential /sɪˈkwɛnʃəl/ tuần tự; separate /ˈsɛpərət/ riêng lẻ

**Grammar:** `Less than` diễn tả so sánh ít hơn.

### EN: How do you choose the first column of a composite index?

**VI:** Bạn chọn cột đầu của index ghép như thế nào?

**Answer:** I look at the common filters and sort order. For a query that fixes one account and reads a range of dates, I can put the account column first.

**Answer VI:** Tôi xem bộ lọc và thứ tự sắp xếp thường dùng. Với query cố định một tài khoản và đọc một khoảng ngày, tôi có thể đặt cột tài khoản trước.

**Vocabulary:** filter /ˈfɪltɚ/ bộ lọc; range /reɪndʒ/ khoảng

**Grammar:** `That fixes one account` bổ nghĩa cho `a query`.

### EN: Does EXPLAIN ANALYZE execute an update?

**VI:** EXPLAIN ANALYZE có thực thi UPDATE không?

**Answer:** Yes. PostgreSQL runs the update to measure the real work. I would test a write on a safe copy of the data.

**Answer VI:** Có. PostgreSQL thực thi UPDATE để đo công việc thực tế. Tôi sẽ thử câu ghi trên một bản sao dữ liệu phù hợp.

**Vocabulary:** execute /ˈɛksəˌkjut/ thực thi; measure /ˈmɛʒɚ/ đo

**Grammar:** `To measure` chỉ mục đích của hành động chạy UPDATE.

### EN: Why can an index-only scan visit the table?

**VI:** Vì sao Index Only Scan vẫn có thể truy cập bảng?

**Answer:** The database needs to know if the row is visible. If the page is not marked all-visible, PostgreSQL checks the row in the table.

**Answer VI:** Database cần biết dòng có khả kiến hay không. Nếu trang chưa được đánh dấu all-visible, PostgreSQL kiểm tra dòng trong bảng.

**Vocabulary:** visible /ˈvɪzəbəl/ có thể thấy; marked /mɑrkt/ được đánh dấu

**Grammar:** `Is marked` dùng bị động để mô tả trạng thái của trang.

### EN: How would you cut the number of SQL calls for a page of authors?

**VI:** Bạn giảm số lượt gọi SQL cho một trang tác giả như thế nào?

**Answer:** I would load the authors first. Then I would load their posts in one query and group the posts by author ID.

**Answer VI:** Tôi sẽ nạp tác giả trước. Sau đó tôi nạp các bài của họ bằng một câu truy vấn và nhóm bài theo ID tác giả.

**Vocabulary:** load /loʊd/ nạp; group /ɡrup/ gom nhóm

**Grammar:** `First` và `then` nêu thứ tự các bước.

### EN: What does the loops value tell you in a plan?

**VI:** Giá trị loops cho biết gì trong plan?

**Answer:** It shows how many times the node ran. The actual time and row count shown for the node are averages per run.

**Answer VI:** Nó cho biết node đã chạy bao nhiêu lượt. Actual time và số dòng hiển thị ở node là trung bình mỗi lượt.

**Vocabulary:** node /noʊd/ nút; average /ˈævərɪdʒ/ trung bình

**Grammar:** `How many times the node ran` là câu hỏi gián tiếp, giữ thứ tự chủ ngữ trước động từ.

## quick-review

### Key concepts

- B-tree ghép có thứ tự từ cột dẫn đầu. Thiết kế cho điều kiện, thứ tự trả dữ liệu và những query cần dùng chung index.
- Index Only Scan cần đủ giá trị từ index. Bit all-visible quyết định khi nào có thể bỏ qua kiểm tra heap cho trang.

### Mechanisms

- Estimate sai có thể dẫn đến lựa chọn sai ở node cha. So estimated rows với actual rows trung bình mỗi loop ở node bắt đầu lệch.
- Dùng Buffers để quan sát block, execution time cho lần chạy statement và log theo request để phát hiện số statement.

### Common mistakes

- Đọc cost như mili giây, cộng thời gian node cha lẫn node con, hoặc dùng Nested Loop làm bằng chứng cho N+1 ở API.
- Chạy EXPLAIN ANALYZE trên câu ghi mà chưa tính tác động. Đưa CREATE INDEX CONCURRENTLY vào transaction của migration.

### Production solutions

- Batch dữ liệu con hoặc phân trang cha trước khi JOIN. So cả số query lẫn thứ tự và số dòng trả về.
- Chọn fixture có phân phối đại diện. Đo lại với cùng tham số và kiểm tác động của index lên đường ghi.

### Interview keywords

- Selectivity, Index Cond, Filter, Heap Fetches, all-visible, cardinality estimate, query count.

### Câu hỏi đào sâu

- Nếu bỏ điều kiện status khỏi query ở ví dụ 1 nhưng vẫn sắp theo ngày, thứ tự khóa của index có còn cung cấp thứ tự toàn trang không?
- Nếu shared reads tăng sau một lần chạy lạnh nhưng plan giữ nguyên, cần đo thêm gì để phân biệt cache với thay đổi khối lượng công việc?
