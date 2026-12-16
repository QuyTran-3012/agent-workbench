Hai request đều đọc dữ liệu hợp lệ, vì sao kết quả sau khi cả hai ghi có thể sai? Bài này dùng lịch chạy hai session để phân biệt snapshot, thời gian chờ khóa và lỗi mà ứng dụng phải xử lý. Bạn sẽ luyện trả lời về PostgreSQL từ hành vi quan sát được, như một request phải chờ hay một transaction cần chạy lại.

## objectives

- Xác định được ranh giới transaction và giải thích từng thuộc tính ACID qua một thao tác nhiều bước.
- Vẽ được các phiên bản của một dòng và dự đoán kết quả hai lần SELECT dưới READ COMMITTED và REPEATABLE READ.
- Tái hiện được lỗi `40001` khi ghi cạnh tranh và giải thích cách SSI xử lý write skew.
- Chọn được UPDATE có điều kiện, `FOR UPDATE` hoặc `SKIP LOCKED` theo quy tắc nghiệp vụ cụ thể.
- Tạo được chu trình chờ gây `40P01`, rồi phá chu trình bằng thứ tự lấy khóa chung.

## vocabulary

| Technical Term | American IPA | Nghĩa tiếng Việt | Ý nghĩa kỹ thuật |
|---|---|---|---|
| transaction | /trænˈzækʃən/ | giao dịch | Đơn vị công việc kết thúc bằng commit hoặc rollback |
| atomicity | /ˌætəˈmɪsəti/ | tính nguyên tử | Toàn bộ thay đổi thuộc transaction thành công cùng nhau hoặc bị hoàn tác |
| durability | /ˌdʊrəˈbɪləti/ | tính bền vững | Bảo toàn commit đã được xác nhận theo cam kết lưu bền của hệ thống |
| isolation level | /ˌaɪsəˈleɪʃən ˈlɛvəl/ | mức cô lập | Quy định hành vi thấy và tương tác với giao dịch đồng thời |
| concurrency control | /kənˈkɝənsi kənˈtroʊl/ | kiểm soát đồng thời | Cơ chế phối hợp đọc và ghi giữa các transaction |
| snapshot | /ˈsnæpˌʃɑt/ | ảnh chụp khả kiến | Thông tin PostgreSQL dùng để xét phiên bản nào một lượt đọc có thể thấy |
| row lock | /roʊ lɑk/ | khóa dòng | Điều phối các thao tác ghi hoặc lấy khóa xung đột trên cùng dòng |
| write skew | /raɪt skju/ | lệch ghi | Hai giao dịch sửa các dòng khác nhau dựa trên giả định chung rồi phá quy tắc liên dòng |
| serialization failure | /ˌsɪriələˈzeɪʃən ˈfeɪljɚ/ | lỗi tuần tự hóa | Lỗi `40001` mà ứng dụng có thể cần xử lý bằng cách chạy lại toàn bộ transaction |
| deadlock | /ˈdɛdˌlɑk/ | khóa chết | Chu trình chờ khiến các bên trong chu trình không tự tiến tiếp được |

## fundamentals

### WHAT: Transaction và bốn thuộc tính ACID

`BEGIN` mở transaction tường minh. `COMMIT` kết thúc thành công, còn `ROLLBACK` hoàn tác công việc của transaction. Khi gửi từng statement ngoài khối transaction trong chế độ autocommit, mỗi statement thường là một transaction riêng. Các lệnh của một transaction ứng dụng cần đi trên cùng kết nối PostgreSQL.

- **Atomicity.** Khi chuyển giá trị giữa hai tài khoản, hai thay đổi cùng được commit hoặc được hoàn tác.
- **Consistency.** Transaction phải đưa dữ liệu từ trạng thái hợp lệ sang trạng thái hợp lệ. Database kiểm các constraint đã khai báo. Ứng dụng vẫn phải mô tả quy tắc liên dòng như «luôn có ít nhất một người trực».
- **Isolation.** Mức cô lập xác định các ảnh hưởng đồng thời được phép quan sát, chẳng hạn hai lần đọc có được thấy dữ liệu khác nhau hay không.
- **Durability.** Với cấu hình lưu bền thông thường, WAL giúp khôi phục thay đổi đã commit sau sự cố. Các tùy chọn như `synchronous_commit = off` thay đổi thời điểm xác nhận commit so với việc flush WAL, nên có thể mất một số commit mới được xác nhận khi server gặp sự cố. [PostgreSQL 17, Transactions](https://www.postgresql.org/docs/17/tutorial-transactions.html), [PostgreSQL 17, Asynchronous Commit](https://www.postgresql.org/docs/17/wal-async-commit.html)

### WHY: Bao nhiều lệnh trong BEGIN rồi COMMIT vẫn có thể sai

Nếu hai request cùng đọc tồn kho bằng 10 rồi gửi `SET stock = 9`, cả hai có thể báo thành công trong READ COMMITTED. Khóa dòng làm hai lệnh UPDATE lần lượt chạy, còn số 9 đã được tính từ dữ kiện cũ ở ứng dụng. Với quy tắc gói trong một dòng, dùng `SET stock = stock - 1 WHERE stock > 0 RETURNING stock` để kiểm và cập nhật trên phiên bản mà database thực sự ghi.

### HOW: Tách visibility, lock và quyết định retry

MVCC là Multi-Version Concurrency Control. Một UPDATE trên bảng heap thông thường tạo phiên bản tuple mới và đánh dấu phiên bản cũ. Plain SELECT dựa vào snapshot để quyết định phiên bản nào visible, nên thông thường vẫn đọc được bản đã commit trong khi writer còn giữ khóa dòng. UPDATE và locking SELECT vẫn có thể phải chờ giao dịch khác. Snapshot không phải bản sao đầy đủ của bảng. [PostgreSQL 17, MVCC](https://www.postgresql.org/docs/17/mvcc-intro.html)

- **READ COMMITTED, mặc định.** Plain SELECT dùng snapshot mới mỗi statement, thấy dữ liệu đã commit trước lúc câu lệnh bắt đầu và các thay đổi trước đó của chính transaction. Khi UPDATE đụng dòng bị thay đổi đồng thời, nó có thể chờ rồi đánh giá lại WHERE trên phiên bản mới đã commit.
- **REPEATABLE READ.** PostgreSQL triển khai Snapshot Isolation. Snapshot ổn định từ statement đầu tiên ngoài nhóm lệnh điều khiển transaction lấy snapshot. Các lần SELECT theo cùng điều kiện không thấy phantom do giao dịch khác commit sau snapshot đó. Nếu định ghi hoặc khóa một dòng đã đổi kể từ snapshot, transaction có thể nhận `40001`. Hai giao dịch sửa các dòng khác nhau vẫn có thể gây write skew.
- **SERIALIZABLE.** PostgreSQL dùng Serializable Snapshot Isolation, gọi tắt là SSI. Nó theo dõi phụ thuộc đọc–ghi, gồm cả phạm vi đọc, rồi hủy một transaction khi phát hiện mẫu phụ thuộc có nguy cơ phá tính tuần tự hóa. Những transaction SERIALIZABLE commit thành công có hiệu ứng tương đương một thứ tự chạy tuần tự. SQLSTATE `40001` có thể đến khi chạy lệnh hoặc lúc commit. PostgreSQL xử lý READ UNCOMMITTED như READ COMMITTED. [PostgreSQL 17, Transaction Isolation](https://www.postgresql.org/docs/17/transaction-iso.html)

### Khi nào dùng, khi nào không

- Giữ READ COMMITTED cho thao tác đơn giản có thể viết thành một câu ghi có điều kiện, và kiểm kết quả `RETURNING`.
- Dùng REPEATABLE READ khi báo cáo nhiều statement cần chung một snapshot. Nếu có ghi, xử lý lỗi cập nhật cạnh tranh và giữ transaction đủ ngắn để PostgreSQL có thể dọn phiên bản cũ.
- Dùng SERIALIZABLE khi các đường ghi cùng cần bảo vệ quy tắc qua nhiều dòng và có thể retry. Với READ COMMITTED và khóa tường minh, mọi đường ghi liên quan cần khóa cùng một đối tượng đại diện cho quy tắc rồi kiểm bằng một statement riêng để lấy snapshot mới.

### Hiểu lầm thường gặp

- `FOR UPDATE` khóa các dòng được chọn. Truy vấn trả rỗng chưa khóa được một dòng đại diện cho đối tượng chưa tồn tại. Dùng unique constraint khi quy tắc là cấm tạo trùng.
- `SKIP LOCKED` bỏ qua khóa dòng xung đột, có thể đi qua công việc cũ nhất để nhận công việc tiếp theo. PostgreSQL vẫn lấy khóa ở cấp bảng như bình thường. [PostgreSQL 17, SELECT Locking Clause](https://www.postgresql.org/docs/17/sql-select.html#SQL-FOR-UPDATE-SHARE)
- Một giao dịch chờ khóa chưa phải deadlock. Deadlock có chu trình chờ; SQLSTATE là `40P01`. Lỗi `40001` liên quan đến tính nhất quán của lịch giao dịch và có thể xảy ra khi không có chu trình chờ khóa. [PostgreSQL 17, Error Codes](https://www.postgresql.org/docs/17/errcodes-appendix.html)

## internals

Xét bảng tồn kho với dòng `id = 1`. Tồn kho ban đầu là 10. Transaction A đọc trước, B đổi tồn kho thành 9, rồi A đọc và thử ghi lại.

| Bước | Điều PostgreSQL xem xét | Kết quả quan sát được |
|---|---|---|
| 1. A đọc stock | Executor lấy snapshot thích hợp với mức cô lập | Cả READ COMMITTED và REPEATABLE READ thấy 10 |
| 2. B UPDATE | B tạo phiên bản mới và giữ khóa ghi đến khi kết thúc transaction | Plain SELECT của A vẫn có thể thấy bản đã commit là 10 trong lúc B chưa commit |
| 3. B COMMIT | Phiên bản B tạo có thể visible cho snapshot đủ mới | Câu SELECT mới ở READ COMMITTED thấy 9, REPEATABLE READ vẫn thấy 10 |
| 4. A tìm và ghi dòng | READ COMMITTED có thể áp lên bản mới. REPEATABLE READ phát hiện bản mục tiêu đã đổi kể từ snapshot | Với `SET stock = stock - 1`, READ COMMITTED có thể ghi 8. REPEATABLE READ trong lịch này báo `40001` |
| 5. Kết thúc | Commit công việc hợp lệ, hoặc rollback giao dịch lỗi | Khi retry sau `40001`, tạo transaction mới và tính lại từ dữ liệu đọc mới |

Khóa dòng `FOR UPDATE` xung đột với các writer và mọi chế độ locking SELECT trên cùng dòng. Nó thường được giữ đến khi transaction kết thúc. Rollback về savepoint cũng có thể giải phóng khóa đã lấy sau savepoint. `FOR NO KEY UPDATE` yếu hơn và có thể cùng tồn tại với `FOR KEY SHARE`. Deadlock có thể xảy ra với UPDATE thông thường vì lệnh ghi tự lấy khóa. [PostgreSQL 17, Explicit Locking](https://www.postgresql.org/docs/17/explicit-locking.html)

Với SSI, một phụ thuộc đọc–ghi xuất hiện khi A đọc một dòng hoặc phạm vi và B ghi thay đổi có thể ảnh hưởng kết quả A đã đọc. Hai người cùng đọc danh sách trực rồi mỗi người tự bỏ trực có thể tạo phụ thuộc theo cả hai chiều. PostgreSQL ghi nhận thông tin đọc bằng predicate locks, có thể xuất hiện dưới tên `SIReadLock` trong `pg_locks`. Các khóa theo dõi này không chặn writer như khóa dòng. Chúng cho PostgreSQL dữ liệu để phát hiện mẫu nguy hiểm và hủy giao dịch khi cần. [PostgreSQL 17, Serializable Isolation Level](https://www.postgresql.org/docs/17/transaction-iso.html#XACT-SERIALIZABLE)

### Mô hình đơn giản hóa và implementation thực tế

Khi vẽ lịch, đánh dấu «bản 10» và «bản 9» giúp dự đoán kết quả. PostgreSQL thật xét metadata bên trong tuple, trong đó có thông tin transaction tạo hoặc sửa tuple, kết hợp trạng thái transaction và snapshot. Snapshot cũ có thể giữ một phiên bản còn cần đọc, ảnh hưởng lúc VACUUM dọn được dòng cũ. Chuẩn SQL mô tả các mức cô lập theo hành vi được bảo đảm. Chi tiết snapshot và SSI trong bài là cách PostgreSQL triển khai các mức đó.

## workflow

```seq
title: Đọc thường và đọc có khóa khi A chưa commit
actors: A | PostgreSQL | B
A -> PostgreSQL: BEGIN và UPDATE stock 10 thành 9
B -> PostgreSQL: SELECT stock
PostgreSQL --> B: 10 từ phiên bản đã commit
B -> PostgreSQL: BEGIN READ COMMITTED rồi SELECT FOR UPDATE
note: B chờ khóa dòng A giữ
A -> PostgreSQL: COMMIT
PostgreSQL --> B: 9 và B giữ khóa dòng
B -> PostgreSQL: COMMIT
```

Đọc từ trên xuống. Lần SELECT thường của B kết thúc được ngay. Sau đó B mở transaction để khóa dòng, phải chờ A, rồi nhận phiên bản mới nếu dòng vẫn khớp điều kiện. Tách hai chuyện khi phân tích. Một phiên bản có thể được đọc trong snapshot, còn quyền khóa dòng để làm tiếp phải chờ.

Trong simulator `tx-lock`, bấm **Mẫu: deadlock** và tìm trong log thời điểm T1 chờ T2 trước khi xuất hiện `40P01`. Nếu muốn dừng ở từng bước, dùng **Thực thi statement** để cho T1 ghi dòng A, T2 ghi dòng B, rồi lần lượt yêu cầu dòng của bên kia. Đối chiếu với case hai tài khoản trên PostgreSQL thật. Khi thử lại, transaction bị chọn hủy có thể khác với mô phỏng. Dùng **Mẫu: lỗi 40001** để so với việc ghi vào một dòng đã đổi dưới REPEATABLE READ.

## code

Dùng PostgreSQL 17 và hai cửa sổ `psql` trỏ vào cùng database thử nghiệm khi ví dụ có session A và B. Gửi từng câu theo thứ tự ghi bên dưới. Với bảng thường dùng cho nhiều session, có thể `DROP TABLE` đúng bảng fixture sau khi các transaction kết thúc. Bật `\set VERBOSITY verbose` trong `psql` nếu muốn thấy SQLSTATE ngay trên dòng lỗi.

### Ví dụ 1: Hai phép ghi được rollback cùng nhau

Chuyển 5 đơn vị trong cùng transaction, rồi mô phỏng việc hủy thao tác trước lúc commit.

```sql
CREATE TEMP TABLE tx_balance (id integer PRIMARY KEY, amount integer NOT NULL);
INSERT INTO tx_balance VALUES (1, 20), (2, 10);

BEGIN;
UPDATE tx_balance SET amount = amount - 5 WHERE id = 1;
UPDATE tx_balance SET amount = amount + 5 WHERE id = 2;
SELECT id, amount FROM tx_balance ORDER BY id;
ROLLBACK;

SELECT id, amount FROM tx_balance ORDER BY id;
```

Lần đọc trong transaction trả `(1, 15), (2, 15)`. Sau rollback, kết quả trở về `(1, 20), (2, 10)`. Hai phép ghi cùng thuộc một transaction và phiên hiện tại thấy thay đổi của chính mình trước khi commit.

**Lỗi thường gặp** Để từng lời gọi tự lấy kết nối từ pool, khiến BEGIN, các UPDATE và COMMIT có thể chạy ở các session khác nhau.

**Ứng dụng production** Giữ một kết nối đến khi commit hoặc rollback. Chỉ báo giao dịch thành công sau khi đã nhận xác nhận commit.

### Ví dụ 2: Cùng một lịch đọc, hai kết quả snapshot

Đoán lần SELECT thứ hai của A khi B đã commit. Block JS mô phỏng giá trị của hai snapshot, rồi đối chiếu với SQL.

```js run
function readTwice(reuseSnapshot) {
  let committedStock = 10;
  const firstRead = committedStock;
  committedStock = 9;
  const secondRead = reuseSnapshot ? firstRead : committedStock;
  return [firstRead, secondRead].join(" ");
}

console.log("READ COMMITTED", readTwice(false));
console.log("REPEATABLE READ", readTwice(true));
```
```output
READ COMMITTED 10 9
REPEATABLE READ 10 10
```

```sql
-- Setup, chạy một lần ở ngoài transaction
CREATE TABLE tx_snapshot_stock (id integer PRIMARY KEY, stock integer NOT NULL);
INSERT INTO tx_snapshot_stock VALUES (1, 10);

-- A: chạy hai lệnh đầu
BEGIN ISOLATION LEVEL REPEATABLE READ;
SELECT stock FROM tx_snapshot_stock WHERE id = 1;

-- B: chạy ở autocommit sau khi A đọc xong
UPDATE tx_snapshot_stock SET stock = 9 WHERE id = 1;

-- A: quay lại chạy hai lệnh cuối
SELECT stock FROM tx_snapshot_stock WHERE id = 1;
COMMIT;
```

Lần đầu ra `10`, lần hai vẫn `10`. Đặt lại stock bằng 10 sau COMMIT, rồi chạy lịch với READ COMMITTED để lần hai ra `9`. Mô hình JS chỉ giữ hai giá trị đã commit để minh họa kết quả, còn PostgreSQL giữ thông tin khả kiến của phiên bản.

**Lỗi thường gặp** Cho B commit sau BEGIN của A nhưng trước SELECT đầu tiên, rồi kỳ vọng REPEATABLE READ chắc chắn thấy giá trị từ trước BEGIN.

**Ứng dụng production** Khi hai truy vấn báo cáo phải đồng bộ theo cùng một snapshot, xác định lúc lượt đọc đầu tiên thực sự chạy.

### Ví dụ 3: Lấy khóa trong snapshot cũ nhận 40001

Dùng bảng `tx_snapshot_stock` của ví dụ 2. Đặt lại stock thành 10 bên ngoài transaction rồi làm theo lịch. Đọc thường và khóa dòng xảy ra trên cùng session A.

```sql
-- A
BEGIN ISOLATION LEVEL REPEATABLE READ;
SELECT stock FROM tx_snapshot_stock WHERE id = 1;

-- B: thực thi và commit ở autocommit
UPDATE tx_snapshot_stock SET stock = 9 WHERE id = 1;

-- A
SELECT stock FROM tx_snapshot_stock WHERE id = 1 FOR UPDATE;
ROLLBACK;
```

A đọc `10` ban đầu rồi nhận `40001` ở locking SELECT vì B đã cập nhật dòng kể từ snapshot của A. Với cùng lịch dưới READ COMMITTED, locking SELECT lấy được dòng hiện có và trả `9`. Trước khi chạy lại, kết thúc transaction đang lỗi bằng rollback.

**Lỗi thường gặp** Retry riêng câu SELECT FOR UPDATE trong cùng transaction đã lỗi. Một lần retry cần đọc lại dữ kiện làm cơ sở cho quyết định.

**Ứng dụng production** Đặt số lần retry có giới hạn quanh toàn bộ giao dịch. Xem bài 4.7 cho idempotency và chính sách retry ở biên API. [PostgreSQL 17, Serialization Failure Handling](https://www.postgresql.org/docs/17/mvcc-serialization-failure-handling.html)

## comparison

| Mức cô lập PostgreSQL | Snapshot cho SELECT thường | Ưu điểm | Nhược điểm | Khi dùng |
|---|---|---|---|---|
| READ COMMITTED | Một snapshot mới cho mỗi statement | Phù hợp nhiều câu ghi có điều kiện trên một dòng | Hai lần đọc có thể khác, quyết định qua nhiều câu dễ dùng giá trị cũ | Luồng CRUD thường, giảm tồn có điều kiện |
| REPEATABLE READ | Snapshot giao dịch, thấy thêm thay đổi của chính mình | Đọc ổn định và tránh phantom trong PostgreSQL | Có thể gặp `40001` khi ghi cùng dòng, vẫn có write skew | Báo cáo nhiều câu SELECT cần một snapshot |
| SERIALIZABLE | Snapshot giao dịch và theo dõi phụ thuộc bằng SSI | Giao dịch commit có hiệu ứng tương đương thực thi tuần tự | Có chi phí theo dõi và cần retry khi bị hủy | Quy tắc liên dòng hoặc predicate cần chống write skew giữa các đường giao dịch tham gia |

| Cách điều phối | Ưu điểm | Nhược điểm | Khi dùng |
|---|---|---|---|
| UPDATE có điều kiện và RETURNING | Kiểm và ghi trong cùng câu lệnh | Phù hợp nhất khi đủ dữ kiện kiểm trực tiếp trên dòng đích | Trừ tồn, đổi trạng thái theo trạng thái hiện tại |
| SELECT FOR UPDATE | Giữ quyền cập nhật khi quyết định qua nhiều câu lệnh | Giữ khóa lâu làm request khác phải chờ, có rủi ro deadlock | Chọn và khóa bản ghi đã tồn tại để làm nhiều bước ngắn |
| FOR UPDATE SKIP LOCKED | Worker lấy được việc khác khi đầu hàng đang bị khóa | Kết quả có thể thiếu dòng và thứ tự xử lý có thể đổi | Nhiều worker giành việc theo cơ chế claim |

## questions

### Q: Transaction là gì?
> type: fundamental | difficulty: junior | priority: P0 | skills: postgresql | project: -

**Ngắn:** Transaction là một đơn vị công việc của database. Tôi dùng BEGIN khi muốn nhiều câu SQL cùng thành công ở COMMIT hoặc cùng được hủy bằng ROLLBACK.

**Sâu:** Session khác thường chỉ đọc thấy các thay đổi đã được commit theo snapshot của nó. Connection pool phải giữ nguyên kết nối cho transaction. **Bẫy follow-up.** Gọi HTTP trong khoảng BEGIN đến COMMIT không biến thao tác HTTP thành một phần có thể rollback.

### Q: ACID là gì?
> type: fundamental | difficulty: junior | priority: P0 | skills: postgresql | project: -

**Ngắn:** Atomicity là cùng thành công hoặc cùng hủy. Consistency là giữ các quy tắc dữ liệu, isolation quy định những gì giao dịch đồng thời có thể ảnh hưởng, còn durability là khả năng giữ commit đã xác nhận theo cam kết lưu bền.

**Sâu:** Với chuyển giá trị, hai UPDATE thuộc cùng một transaction để tránh trừ mà chưa cộng. Quy tắc như số dư tối thiểu vẫn cần biểu diễn bằng constraint hoặc câu ghi có điều kiện. **Bẫy follow-up.** Isolation theo mặc định READ COMMITTED vẫn cho phép hai lần đọc khác nhau.

### Q: MVCC là gì?
> type: fundamental | difficulty: middle | priority: P0 | skills: postgresql | project: -

**Ngắn:** PostgreSQL giữ nhiều phiên bản của dòng để mỗi lượt đọc chọn bản phù hợp với snapshot. Vì vậy SELECT thường có thể đọc giá trị cũ đã commit trong khi một transaction khác đang ghi giá trị mới.

**Sâu:** UPDATE tạo tuple mới và thông tin transaction trên các phiên bản giúp quyết định visibility. VACUUM dọn bản cũ khi không còn lượt đọc cần nó. **Bẫy follow-up.** Hai writer cập nhật cùng một dòng vẫn có thể phải chờ nhau.

### Q: Deadlock là gì?
> type: fundamental | difficulty: junior | priority: P0 | skills: postgresql | project: -

**Ngắn:** Deadlock là một chu trình chờ. Ví dụ A giữ dòng 1 và chờ dòng 2, B giữ dòng 2 và chờ dòng 1. PostgreSQL hủy một giao dịch và báo 40P01 để giao dịch còn lại có thể tiến tiếp.

**Sâu:** Khóa có thể đến từ UPDATE, DELETE hoặc các thao tác gián tiếp, nên kiểm toàn bộ thứ tự lấy khóa. **Bẫy follow-up.** Có thể nhìn thấy A chờ B trong một request chậm mà chưa có deadlock nếu B vẫn tiến được.

### Q: READ COMMITTED khác REPEATABLE READ thế nào?
> type: mechanism | difficulty: middle | priority: P0 | skills: postgresql | project: -

**Ngắn:** READ COMMITTED lấy snapshot mới cho mỗi SELECT. REPEATABLE READ giữ một snapshot cho các lần đọc trong giao dịch, nên vẫn thấy dữ liệu cũ nếu người khác commit sau snapshot. Khi tranh ghi cùng dòng, REPEATABLE READ có thể trả 40001.

**Sâu:** Cả hai thấy thay đổi đã thực hiện của chính transaction. PostgreSQL lấy snapshot REPEATABLE READ ở statement thích hợp đầu tiên, thường là SELECT đầu. **Bẫy follow-up.** REPEATABLE READ của PostgreSQL giữ luôn tập dòng theo predicate khi chỉ có giao dịch khác chèn thêm sau snapshot.

### Q: Vì sao hai UPDATE trên hai dòng vẫn có thể dẫn tới lỗi 40001 ở SERIALIZABLE?
> type: follow-up | difficulty: senior | priority: P0 | skills: postgresql | project: -

**Ngắn:** Hai transaction có thể đọc chung một quy tắc, rồi mỗi bên ghi một dòng dựa vào dữ liệu cũ của bên kia. Với SERIALIZABLE, SSI có thể phát hiện phụ thuộc đó và buộc một bên retry.

**Sâu:** Nếu A thấy B trực và B thấy A trực rồi cả hai xin nghỉ, cả hai UPDATE đều hợp lệ trên snapshot riêng. Kết quả hai người cùng nghỉ không thể đến từ một lượt chạy tuần tự có kiểm điều kiện. **Bẫy follow-up.** Chỉ đổi isolation cho một đường ghi chưa đủ để áp cam kết SERIALIZABLE cho mọi tác nhân cùng sửa quy tắc đó.

### Q: SELECT FOR UPDATE dùng để làm gì?
> type: practical | difficulty: middle | priority: P0 | skills: postgresql | project: -

**Ngắn:** Tôi dùng nó để khóa các dòng đã chọn khi phần xử lý sau còn cần dựa vào dữ liệu đó để ghi. Khóa sống trong transaction và chặn các thao tác ghi hoặc lấy khóa xung đột trên cùng dòng.

**Sâu:** Để lấy khóa và cập nhật trong hai câu, mở transaction tường minh trên cùng kết nối. **Bẫy follow-up.** Plain SELECT từ session khác vẫn có thể đọc bản visible, và locking SELECT chạy riêng dưới autocommit sẽ nhả khóa trước câu ghi tiếp theo.

### Q: SKIP LOCKED phù hợp với worker queue vì sao?
> type: practical | difficulty: middle | priority: P0 | skills: postgresql | project: -

**Ngắn:** Worker có thể bỏ qua dòng đang bị worker khác khóa và claim dòng sẵn tiếp theo. Tôi cập nhật trạng thái nhận việc trong cùng transaction rồi commit sớm để phần xử lý dài chạy sau.

**Sâu:** Khi không còn dòng sẵn, lúc đó có thể chỉ còn việc đang bị khóa. Cần chính sách thu hồi việc khi worker chết sau commit. **Bẫy follow-up.** SKIP LOCKED chỉ tác động khóa dòng và không bảo đảm FIFO nghiêm ngặt hay xử lý đúng một lần.

### Q: Nhận 40001 hoặc 40P01 tại backend thì retry đoạn nào?
> type: production | difficulty: middle | priority: P0 | skills: postgresql | project: -

**Ngắn:** Tôi kết thúc transaction lỗi rồi thử lại cả luồng đọc, tính và ghi trong transaction mới nếu thao tác cho phép. Tôi đặt giới hạn số lần thử và tránh lặp tác động bên ngoài.

**Sâu:** `40001` và `40P01` có thể được xử lý bằng retry transaction, nhưng deadlock lặp lại cần rà thứ tự khóa. Không xác nhận thành công trước COMMIT. **Bẫy follow-up.** Nếu mất kết nối ngay lúc COMMIT và chưa rõ đã commit chưa, vấn đề là xác minh kết quả hoặc dùng khóa idempotency. Nó khác trường hợp server trả mã xác nhận transaction bị hủy. Xem bài 4.7 cho retry ở API.

### Q: Tại sao SELECT FOR UPDATE trả rỗng chưa ngăn được hai request cùng INSERT?
> type: follow-up | difficulty: senior | priority: P0 | skills: postgresql | project: -

**Ngắn:** Khi chưa có dòng khớp, không có dòng mục tiêu để khóa. Nếu quy tắc là chỉ tạo một bản ghi cho một mã, tôi đặt UNIQUE trên mã đó rồi xử lý kết quả khi hai lượt chèn cạnh tranh.

**Sâu:** Nếu quy tắc là giới hạn số dòng theo nhóm, có thể dùng READ COMMITTED, khóa bản ghi cha đã tồn tại rồi kiểm số dòng bằng statement kế tiếp. Các đường ghi cần tuân theo cùng quy ước. **Bẫy follow-up.** Predicate lock ở SSI dùng để theo dõi phụ thuộc ngay cả khi phép đọc trả rỗng. Nó không buộc writer chờ như FOR UPDATE.

### Q: Bạn truy ngược request bị chờ khóa bằng gì?
> type: production | difficulty: middle | priority: P1 | skills: postgresql | project: -

**Ngắn:** Tôi dùng pg_stat_activity để tìm backend đang chờ, rồi dùng pg_blocking_pids để tìm phiên chặn nó. Tôi xem tuổi transaction và query của phiên đó trước khi quyết định sửa đường ghi nào.

**Sâu:** Một backend có thể đang idle in transaction mà vẫn giữ khóa. `pg_locks` bổ sung thông tin về lock mode và đối tượng chờ. **Bẫy follow-up.** Lỗi timeout khi lấy khóa phản ánh giới hạn chờ đã đặt. Deadlock cần bằng chứng về chu trình hoặc SQLSTATE `40P01`.

## cases

### Case: Hai lượt đặt hàng cùng thành công nhưng tồn kho chỉ giảm một
> group: race-condition | tech: postgresql | priority: P0 | project: -

#### Scenario
Case minh họa: Hai request đều đọc stock rồi tính giá trị mới ở ứng dụng. Mỗi request muốn trừ một đơn vị từ cùng một mặt hàng.

#### Symptom
Cả hai lệnh ghi báo thành công. Stock cuối là 9 thay vì 8.

#### Root Cause
Hai request cùng đọc 10 và gửi giá trị tuyệt đối 9. Khóa lúc UPDATE tuần tự hóa thao tác ghi lên cùng dòng, nhưng không tính lại số 9 của ứng dụng.

#### Reproduction
Chạy setup một lần. Trong mỗi biến thể, cho cả A và B chạy BEGIN và SELECT trước. Cho A UPDATE và COMMIT rồi cho B UPDATE và COMMIT. Đặt lại stock thành 10 giữa hai biến thể.

```sql
CREATE TABLE tx_inventory (
  id integer PRIMARY KEY, stock integer NOT NULL CHECK (stock >= 0)
);
INSERT INTO tx_inventory VALUES (1, 10);
```

#### Debugging
Đối chiếu stock đọc được với SQL đã phát đi. Hai lần UPDATE có giá trị gán giống nhau dù là hai lượt đặt độc lập.

#### Tools
Hai cửa sổ `psql`, log tham số SQL và giá trị `RETURNING`.

#### Solution
Đưa phép trừ và guard số lượng vào câu UPDATE. Nếu không có dòng trả về, lượt đặt không giữ được tồn kho.

#### Code Before
```sql
-- Chạy cùng khối này ở cả A lẫn B, theo lịch ở trên
BEGIN ISOLATION LEVEL READ COMMITTED;
SELECT stock FROM tx_inventory WHERE id = 1;
UPDATE tx_inventory SET stock = 9 WHERE id = 1 RETURNING stock;
COMMIT;
```

#### Code After
```sql
-- Chạy cùng khối này ở cả A lẫn B, theo lịch ở trên
BEGIN ISOLATION LEVEL READ COMMITTED;
SELECT stock FROM tx_inventory WHERE id = 1;
UPDATE tx_inventory SET stock = stock - 1 WHERE id = 1 AND stock > 0 RETURNING stock;
COMMIT;
```

#### Trade-off
Phép kiểm trên một dòng gọn và chính xác. Nếu một lượt đặt gồm nhiều mặt hàng, cần xác định cách rollback cả đơn khi thiếu một mặt hàng và lấy khóa theo thứ tự chung.

#### Prevention
Test với stock ban đầu bằng 1. Hai lượt cạnh tranh phải cho đúng một `RETURNING` có dòng. SELECT trước đó có thể bỏ nếu ứng dụng chỉ cần kết quả giữ chỗ.

#### Interview Answer
Tôi sẽ kiểm tra app đang gửi một giá trị đã tính hay yêu cầu database trừ trên dòng hiện tại. Tôi đặt guard cùng câu UPDATE và dùng RETURNING để biết request nào thực sự giữ được một đơn vị.

### Case: Hai người tự bỏ trực khiến ca làm không còn ai
> group: data-consistency | tech: postgresql | priority: P0 | project: -

#### Scenario
Case minh họa: Mỗi ca luôn phải có ít nhất một người trực. Mỗi người có thể bỏ trực nếu một người khác vẫn đang trực trong ca.

#### Symptom
Hai transaction dưới REPEATABLE READ cùng commit. Cả hai dòng cuối cùng có `on_call = false`.

#### Root Cause
Hai transaction thấy trạng thái ban đầu giống nhau và sửa hai dòng khác nhau. Snapshot Isolation cho phép lịch write skew này.

#### Reproduction
Tạo bảng và chạy khối chung ở hai cửa sổ. Trong A, gõ `\set doctor 1`. Trong B, gõ `\set doctor 2`. Chạy BEGIN và SELECT ở cả hai trước khi cho A rồi B chạy UPDATE. Sau đó thử COMMIT ở cả hai. Đặt cả hai dòng về true giữa hai biến thể. Ở bản SERIALIZABLE, một bên có thể lỗi ngay ở UPDATE hoặc ở COMMIT. Rollback giao dịch lỗi và đếm lại số người đang trực.

```sql
CREATE TABLE tx_roster (id integer PRIMARY KEY, on_call boolean NOT NULL);
INSERT INTO tx_roster VALUES (1, true), (2, true);
```

#### Debugging
Ghi lại hai tập dòng được đọc và hai ID được ghi. Cả hai bên đều dùng trạng thái của dòng bên kia để quyết định.

#### Tools
`psql`, SQLSTATE `40001` và truy vấn `SELECT COUNT(*) FROM tx_roster WHERE on_call`.

#### Solution
Chạy cả hai đường đổi ca dưới SERIALIZABLE. Retry cả transaction với cùng quy tắc. Khi retry sau khi người kia đã nghỉ, UPDATE có điều kiện trả 0 dòng.

#### Code Before
```sql
BEGIN ISOLATION LEVEL REPEATABLE READ;
SELECT id FROM tx_roster WHERE on_call ORDER BY id;
UPDATE tx_roster SET on_call = false
WHERE id = :doctor
  AND EXISTS (SELECT 1 FROM tx_roster WHERE id <> :doctor AND on_call)
RETURNING id;
COMMIT;
```

#### Code After
```sql
BEGIN ISOLATION LEVEL SERIALIZABLE;
SELECT id FROM tx_roster WHERE on_call ORDER BY id;
UPDATE tx_roster SET on_call = false
WHERE id = :doctor
  AND EXISTS (SELECT 1 FROM tx_roster WHERE id <> :doctor AND on_call)
RETURNING id;
COMMIT;
```

#### Trade-off
SSI có chi phí theo dõi phụ thuộc và có thể hủy giao dịch để retry. Nếu có bản ghi đại diện cho ca, một cách khác là dùng READ COMMITTED, khóa bản ghi đó rồi kiểm bằng statement riêng sau khi lấy được khóa.

#### Prevention
Kiểm bằng lịch xen kẽ có kiểm soát. Xác nhận ít nhất một người còn trực sau commit, rồi chạy retry để kiểm nhánh điều kiện không còn thỏa.

#### Interview Answer
Hai người sửa hai dòng nên không có xung đột ghi cùng dòng, nhưng mỗi người lại dựa vào trạng thái của người kia. Tôi sẽ để SERIALIZABLE phát hiện lịch đó, rồi retry toàn bộ thao tác để tính lại điều kiện còn người trực.

### Case: Worker thứ hai đứng đợi đầu hàng dù vẫn còn việc
> group: reliability | tech: postgresql | priority: P1 | project: -

#### Scenario
Case minh họa: Hai worker cùng claim một công việc pending. Worker A vừa đổi trạng thái job 1 và chưa commit.

#### Symptom
Worker B chờ job 1 trong khi job 2 đang sẵn sàng.

#### Root Cause
Locking SELECT theo thứ tự ID gặp job 1 đang được khóa. Theo mặc định nó chờ thay vì tìm job sẵn tiếp theo.

#### Reproduction
Tạo bảng. Với mỗi biến thể, chạy BEGIN và câu WITH ở A, giữ transaction mở. Chạy BEGIN và câu WITH ở B. Bản trước đợi đến lúc A COMMIT rồi mới lấy job 2. Bản sau lấy job 2 ngay khi A chưa commit. Commit ở cả hai rồi đặt hai dòng về pending để so lại.

```sql
CREATE TABLE tx_job (id integer PRIMARY KEY, status text NOT NULL);
INSERT INTO tx_job VALUES (1, 'pending'), (2, 'pending');
```

#### Debugging
Kiểm session B đang chờ ai và so thời điểm câu WITH trả kết quả với thời điểm A commit.

#### Tools
`psql`, `pg_stat_activity`, `pg_blocking_pids`.

#### Solution
Thêm SKIP LOCKED vào truy vấn chọn việc và giữ việc cập nhật claim trong cùng statement.

#### Code Before
```sql
BEGIN ISOLATION LEVEL READ COMMITTED;
WITH next AS (
  SELECT id FROM tx_job WHERE status = 'pending'
  ORDER BY id LIMIT 1 FOR UPDATE
)
UPDATE tx_job AS j SET status = 'running'
FROM next WHERE j.id = next.id RETURNING j.id;
COMMIT;
```

#### Code After
```sql
BEGIN ISOLATION LEVEL READ COMMITTED;
WITH next AS (
  SELECT id FROM tx_job WHERE status = 'pending'
  ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED
)
UPDATE tx_job AS j SET status = 'running'
FROM next WHERE j.id = next.id RETURNING j.id;
COMMIT;
```

#### Trade-off
Việc bị giữ khóa có thể chạy sau dù ID nhỏ hơn. Worker chết sau khi claim cần cơ chế thu hồi việc, như mốc hết hạn claim và xử lý lặp an toàn.

#### Prevention
Thử hai worker khi đang có hai việc và khi chỉ còn một việc bị khóa. Theo dõi tuổi job pending và running để phát hiện job bị kẹt.

#### Interview Answer
Tôi sẽ kiểm worker thứ hai đang chờ dòng nào. Nếu thứ tự xử lý cho phép, tôi dùng SKIP LOCKED để lấy việc khác và đổi trạng thái ngay trong lúc claim. Worker chỉ thực thi việc sau khi commit thành công.

### Case: Hai lượt chuyển ngược chiều tạo chu trình chờ
> group: database | tech: postgresql | priority: P0 | project: -

#### Scenario
Case minh họa: Một lượt chuyển 5 từ tài khoản 1 sang 2. Lượt kia chuyển 7 từ 2 sang 1. Mỗi lượt cập nhật tài khoản nguồn trước.

#### Symptom
Một session bị hủy với `40P01`, session còn lại tiếp tục.

#### Root Cause
A đầu tiên giữ dòng 1, B đầu tiên giữ dòng 2. Sau đó mỗi bên đòi dòng do bên kia giữ.

#### Reproduction
Chạy setup. Trước sửa, chạy BEGIN và UPDATE đầu mỗi bên. Gửi UPDATE thứ hai ở A rồi B. Một bên lỗi và cần ROLLBACK, bên sống sót có thể COMMIT. Đặt lại cả hai số dư bằng 100. Sau sửa, cho A chạy BEGIN và câu khóa, rồi cho B chạy BEGIN và câu khóa. B chờ ngay tại câu khóa. Cho A chạy hai UPDATE và COMMIT, rồi cho B hoàn tất. Kết quả sau cả hai commit là `(1, 102), (2, 98)`.

```sql
CREATE TABLE tx_transfer (id integer PRIMARY KEY, amount integer NOT NULL);
INSERT INTO tx_transfer VALUES (1, 100), (2, 100);
```

#### Debugging
Tái tạo đến khi A chờ B, dùng session quan sát để xác nhận cạnh chờ. Khi cạnh thứ hai xuất hiện, ghi nhận thông báo deadlock và thứ tự câu lệnh trong mỗi session.

#### Tools
Hai cửa sổ `psql` cho A và B, thêm một cửa sổ xem `pg_blocking_pids`, và log PostgreSQL.

#### Solution
Mỗi bên khóa cả hai tài khoản theo thứ tự ID ổn định trước khi chạy các UPDATE. Mọi đường chuyển cần tuân theo quy ước này.

#### Code Before
```sql
-- A
BEGIN ISOLATION LEVEL READ COMMITTED;
UPDATE tx_transfer SET amount = amount - 5 WHERE id = 1;
UPDATE tx_transfer SET amount = amount + 5 WHERE id = 2;
COMMIT;

-- B
BEGIN ISOLATION LEVEL READ COMMITTED;
UPDATE tx_transfer SET amount = amount - 7 WHERE id = 2;
UPDATE tx_transfer SET amount = amount + 7 WHERE id = 1;
COMMIT;
```

#### Code After
```sql
-- A
BEGIN ISOLATION LEVEL READ COMMITTED;
SELECT id FROM tx_transfer WHERE id IN (1, 2) ORDER BY id FOR UPDATE;
UPDATE tx_transfer SET amount = amount - 5 WHERE id = 1;
UPDATE tx_transfer SET amount = amount + 5 WHERE id = 2;
COMMIT;

-- B
BEGIN ISOLATION LEVEL READ COMMITTED;
SELECT id FROM tx_transfer WHERE id IN (1, 2) ORDER BY id FOR UPDATE;
UPDATE tx_transfer SET amount = amount - 7 WHERE id = 2;
UPDATE tx_transfer SET amount = amount + 7 WHERE id = 1;
COMMIT;
```

#### Trade-off
Phiên đến sau vẫn chờ. Lấy khóa sớm chỉ phù hợp nếu giữ phần còn lại ngắn và các ID dùng để sắp thứ tự ổn định. Những bảng hoặc luồng ghi khác vẫn có thể gây chu trình khác.

#### Prevention
Đặt một quy ước thứ tự khóa dùng chung. Test hai chiều chuyển và quan sát cả thời gian chờ lẫn số transaction bị hủy.

#### Interview Answer
Tôi sẽ vẽ ai giữ dòng nào và đang đợi ai. Ở đây hai lượt chuyển đụng cùng hai tài khoản theo thứ tự ngược. Tôi khóa cả hai theo ID trước khi ghi, để bên đến sau chờ ngay đầu giao dịch và không giữ dòng còn lại.

## cv-mapping

| Skill | CV Section | Project | Evidence | Evidence Level | Interview Application |
|---|---|---|---|---|---|
| PostgreSQL | Technical Skills + Experience | DNA Explorer | Đóng gói ứng dụng Node.js và PostgreSQL bằng Docker Compose. | Có minh chứng dự án | Dẫn chứng khi giới thiệu stack. Kiến thức bổ trợ phỏng vấn về isolation, khóa và retry có thể giải thích bằng các lịch chạy hai session trong bài. |

## english

### EN: When would you group two writes in one transaction?

**VI:** Khi nào bạn gom hai thao tác ghi vào một transaction?

**Answer:** I do that when both changes must succeed together. For a transfer, the debit and the credit should be part of the same transaction.

**Answer VI:** Tôi làm vậy khi hai thay đổi phải cùng thành công. Khi chuyển tiền, thao tác trừ và cộng nên thuộc cùng transaction.

**Vocabulary:** debit /ˈdɛbɪt/ khoản ghi nợ; credit /ˈkrɛdɪt/ khoản ghi có

**Grammar:** `Should + động từ nguyên mẫu` diễn tả cách nên làm.

### EN: Can two reads see different values in Read Committed?

**VI:** Hai lần đọc có thể thấy giá trị khác nhau trong READ COMMITTED không?

**Answer:** Yes. Each plain SELECT gets a new snapshot. The second read can see a change that another transaction committed between the two reads.

**Answer VI:** Có. Mỗi câu SELECT thường nhận snapshot mới. Lần đọc thứ hai có thể thấy thay đổi mà giao dịch khác commit giữa hai lần đọc.

**Vocabulary:** statement /ˈsteɪtmənt/ câu lệnh; between /bɪˈtwin/ ở giữa

**Grammar:** `That another transaction committed` là mệnh đề bổ nghĩa cho `a change`.

### EN: Why can two writes to different rows still break a rule?

**VI:** Vì sao hai thao tác ghi khác dòng vẫn có thể phá một quy tắc?

**Answer:** Both transactions can read the same old state. Each change can look safe on its own, but the two changes together can break the rule.

**Answer VI:** Cả hai giao dịch có thể đọc cùng một trạng thái cũ. Mỗi thay đổi có vẻ hợp lệ khi xét riêng, nhưng hai thay đổi cộng lại có thể phá quy tắc.

**Vocabulary:** state /steɪt/ trạng thái; together /təˈɡɛðɚ/ cùng nhau

**Grammar:** `On its own` diễn tả một thứ được xét riêng.

### EN: What happens when two transactions wait for each other?

**VI:** Điều gì xảy ra khi hai transaction chờ lẫn nhau?

**Answer:** They form a deadlock. PostgreSQL aborts one transaction so the other can continue.

**Answer VI:** Hai giao dịch tạo deadlock. PostgreSQL hủy một giao dịch để giao dịch còn lại tiếp tục.

**Vocabulary:** abort /əˈbɔrt/ hủy; continue /kənˈtɪnju/ tiếp tục

**Grammar:** `So + mệnh đề` liên kết hành động với kết quả.

### EN: Why would a worker skip a locked row?

**VI:** Vì sao một worker có thể bỏ qua dòng đang bị khóa?

**Answer:** The row may belong to a job another worker is claiming. With SKIP LOCKED, this worker can try to claim the next available job.

**Answer VI:** Dòng có thể tương ứng với việc mà worker khác đang nhận. Với SKIP LOCKED, worker này có thể thử nhận việc sẵn tiếp theo.

**Vocabulary:** claim /kleɪm/ nhận việc; available /əˈveɪləbəl/ đang sẵn

**Grammar:** `Is claiming` chỉ hành động đang diễn ra.

### EN: What do you retry after a serialization failure?

**VI:** Bạn thử lại phần nào sau serialization failure?

**Answer:** I retry the whole transaction when it is safe to do so. I read the data again and make the decision with the new values.

**Answer VI:** Tôi thử lại toàn bộ transaction khi có thể làm an toàn. Tôi đọc lại dữ liệu và quyết định dựa trên các giá trị mới.

**Vocabulary:** retry /ˌriˈtraɪ/ thử lại; decision /dɪˈsɪʒən/ quyết định

**Grammar:** `When it is safe to do so` chỉ điều kiện, với `do so` thay cho hành động retry.

## quick-review

### Key concepts

- Transaction gom công việc cần cùng commit. Snapshot chọn phiên bản có thể đọc. Row lock điều phối quyền ghi và lấy khóa.
- READ COMMITTED dùng snapshot theo statement. REPEATABLE READ là snapshot isolation. SERIALIZABLE thêm theo dõi phụ thuộc bằng SSI.

### Mechanisms

- READ COMMITTED có thể chờ writer rồi kiểm lại WHERE trên phiên bản mới của dòng mục tiêu.
- Hai transaction ghi hai dòng khác nhau vẫn có thể phá quy tắc liên dòng. SSI theo dõi đọc–ghi và có thể hủy một giao dịch.

### Common mistakes

- Tính giá trị tuyệt đối ở ứng dụng rồi UPDATE từ số cũ. Giữ FOR UPDATE qua một lệnh HTTP chậm.
- Dùng SKIP LOCKED cho màn hình cần đủ bản ghi hoặc cho hệ thống yêu cầu FIFO nghiêm ngặt.

### Production solutions

- Dùng UPDATE có điều kiện và RETURNING cho quyết định trên một dòng. Khóa theo thứ tự chung khi phải đụng nhiều dòng.
- Theo dõi `40001`, `40P01` và thời gian chờ. Khi retry, chạy lại từ bước đọc mà quyết định phụ thuộc.

### Interview keywords

- Snapshot isolation, write skew, SSI, row lock, wait-for cycle, full transaction retry.

### Câu hỏi đào sâu

- Nếu B commit sau BEGIN nhưng trước SELECT đầu của A, REPEATABLE READ của A thấy phiên bản nào?
- Nếu hai transaction cùng cần kiểm «chưa có dòng nào», bạn chọn constraint, khóa dòng cha hay SSI theo loại quy tắc nào?
