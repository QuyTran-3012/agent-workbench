Bảng nào sở hữu dữ liệu, một dòng đại diện cho điều gì và database phải từ chối trạng thái nào? Bài này dùng SQL để biến các câu trả lời đó thành khóa, ràng buộc và truy vấn có kết quả kiểm chứng được. CV ghi nhận việc đóng gói ứng dụng Node.js và PostgreSQL bằng Docker Compose ở DNA Explorer. Phần thiết kế schema dưới đây giúp bạn luyện trả lời các câu hỏi mở rộng từ kinh nghiệm đó.

## objectives

- Chọn được khóa định danh và khai báo đúng quan hệ một-một, một-nhiều hoặc nhiều-nhiều từ quy tắc nghiệp vụ.
- Tìm được phụ thuộc hàm và giải thích cách tách bảng từ 1NF đến 3NF trên một ví dụ cụ thể.
- Dự đoán số dòng của một phép JOIN và kết quả đếm khi phía con vắng mặt.
- Dùng constraint để chặn dữ liệu sai và dùng tham số SQL để truyền giá trị từ ứng dụng.
- Phân biệt dữ liệu chuẩn hóa, bản sao dẫn xuất và thông tin cần giữ theo lịch sử.

## vocabulary

| Technical Term | American IPA | Nghĩa tiếng Việt | Ý nghĩa kỹ thuật |
|---|---|---|---|
| relational database | /rɪˈleɪʃənəl ˈdeɪtəˌbeɪs/ | cơ sở dữ liệu quan hệ | Tổ chức dữ liệu theo cấu trúc quan hệ và hỗ trợ thao tác trên dữ liệu đó |
| candidate key | /ˈkændədət ki/ | khóa ứng viên | Tập thuộc tính tối thiểu đủ để xác định duy nhất một dòng |
| primary key | /ˈpraɪˌmɛri ki/ | khóa chính | Khóa được chọn để định danh dòng, giá trị duy nhất và bắt buộc có |
| foreign key | /ˈfɔrən ki/ | khóa ngoại | Ràng buộc tính hợp lệ của tham chiếu sang khóa đích |
| composite key | /kəmˈpɑzət ki/ | khóa ghép | Khóa chứa nhiều cột, xét giá trị của cả bộ |
| cardinality | /ˌkɑrdəˈnæləti/ | lực lượng của quan hệ | Trong thiết kế, chỉ số bản ghi có thể liên kết ở mỗi phía |
| junction table | /ˈdʒʌŋkʃən ˌteɪbəl/ | bảng liên kết | Lưu từng cặp của quan hệ nhiều-nhiều và thuộc tính của cặp |
| functional dependency | /ˈfʌŋkʃənəl dɪˈpɛndənsi/ | phụ thuộc hàm | Hai dòng đồng giá trị ở X thì phải đồng giá trị ở Y nếu X xác định Y |
| normalization | /ˌnɔrmələˈzeɪʃən/ | chuẩn hóa | Phân tích khóa và phụ thuộc để giảm dư thừa cùng bất thường khi ghi |
| referential integrity | /ˌrɛfəˈrɛnʃəl ɪnˈtɛɡrəti/ | toàn vẹn tham chiếu | Mỗi tham chiếu bắt buộc trỏ đến bản ghi đích hợp lệ |

## fundamentals

### WHAT: Mô hình quan hệ, PostgreSQL và SQL

Mô hình quan hệ dùng thuộc tính và tuple để biểu diễn dữ kiện. PostgreSQL là hệ quản trị thực thi SQL, lưu dữ liệu và kiểm tra các ràng buộc đã khai báo. SQL mô tả tập kết quả hoặc thay đổi cần thực hiện. Ví dụ, `SELECT` đọc dữ liệu, `INSERT` và `UPDATE` sửa dữ liệu, còn `CREATE TABLE` định nghĩa cấu trúc. Một bảng SQL có kiểu dữ liệu, có thể chứa `NULL` và có thể có dòng trùng nếu schema cho phép. Kết quả chỉ có thứ tự được bảo đảm theo khóa sắp xếp khi dùng `ORDER BY`.

### WHY: Một quy tắc nghiệp vụ có thể có nhiều đường ghi

Nếu mã tài liệu chỉ cần duy nhất trong từng workspace và cả workspace lẫn mã đều bắt buộc, đặt `NOT NULL` trên hai cột rồi bảo vệ tính duy nhất theo cặp `(workspace_id, code)`. Frontend có thể kiểm tra trước để phản hồi nhanh, còn `UNIQUE (workspace_id, code)` bảo vệ mọi đường ghi vào bảng, kể cả import. Nếu một hồ sơ mở rộng chỉ thuộc một tài khoản và mỗi tài khoản có tối đa một hồ sơ, bảng hồ sơ có thể dùng cùng cột làm khóa chính lẫn khóa ngoại. Quy tắc này vẫn cho phép tài khoản chưa có hồ sơ. [PostgreSQL 17, Constraints](https://www.postgresql.org/docs/17/ddl-constraints.html)

### HOW: Xác định đơn vị của dòng trước khi chọn khóa

Quan hệ một-nhiều đặt khóa ngoại ở phía nhiều. Thêm `NOT NULL` nếu mỗi dòng con bắt buộc có cha. Với nhiều-nhiều, tạo bảng liên kết chứa hai khóa ngoại. Nếu mỗi cặp chỉ được xuất hiện một lần, khóa chính ghép bảo vệ đúng quy tắc đó. Nếu một cặp có thể lặp theo từng phiên, cần tính cả định danh phiên vào quy tắc duy nhất.

Xét bảng ghi danh có khóa ứng viên `(student_id, course_id)`. Giả sử mỗi khóa học có một giảng viên. Mỗi giảng viên có thể dạy nhiều khóa học và có một email công việc. Email được phép trùng giữa các giảng viên. Ở bước 1NF, mô hình hóa một lượt ghi danh thành một dòng với một giá trị đúng miền cho mỗi thuộc tính, thay cho nhóm cột lặp kiểu `course_1`, `course_2`. Để đạt 2NF, mỗi thuộc tính không nằm trong bất kỳ khóa ứng viên nào phải phụ thuộc đầy đủ vào từng khóa ứng viên. `course_title`, `instructor_id` và `instructor_email` phụ thuộc `course_id`, nên chuyển chúng sang bảng khóa học ở bước này. [Codd, Further Normalization of the Data Base Relational Model](https://apollo.inf.upol.cz/~urbanec/teaching/2021/data2/files/codd2.pdf)

3NF xử lý tiếp `course_id → instructor_id → instructor_email`. Đưa email vào bảng giảng viên thì mỗi lần đổi email chỉ sửa một dòng. Theo định nghĩa 3NF, với mỗi phụ thuộc hàm không tầm thường `X → A`, X phải là siêu khóa hoặc A phải thuộc ít nhất một khóa ứng viên. Siêu khóa là tập thuộc tính đủ để định danh một dòng, dù có thể chứa cột dư. [Zaniolo, A New Normal Form for the Design of Relational Database Schemata](https://web.cs.ucla.edu/~zaniolo/papers/tods82b.pdf)

### Khi nào dùng, khi nào không

- Dùng cột có kiểu rõ và khóa ngoại cho dữ liệu được tra cứu, chia sẻ hoặc kiểm tra độc lập, như thành viên hay trạng thái do bảng danh mục quản lý.
- Dùng `jsonb` cho metadata có cấu trúc thay đổi và được đọc như một giá trị. Nếu cần kiểm tra tham chiếu cho từng phần tử hoặc cập nhật từng phần tử theo vòng đời riêng, tách bảng sẽ biểu diễn được các quy tắc đó bằng constraint thông thường. [PostgreSQL 17, JSON Types](https://www.postgresql.org/docs/17/datatype-json.html)
- Lưu giá xuất hóa đơn theo dòng hóa đơn khi cần giữ dữ kiện tại thời điểm chốt. Với giá hiện hành, đọc cột giá từ danh mục sản phẩm. Hai giá trị trả lời hai câu hỏi nghiệp vụ khác nhau.

### Hiểu lầm thường gặp

- Thêm `id` đơn vào bảng vẫn để nguyên phụ thuộc giữa các thuộc tính nghiệp vụ. Kiểm tra tất cả khóa ứng viên, kể cả khóa duy nhất do nghiệp vụ quy định.
- Khóa ngoại nullable cho phép bỏ trống tham chiếu. `CHECK (quantity > 0)` cũng chấp nhận `NULL` vì kết quả kiểm tra là unknown. Dùng thêm `NOT NULL` khi dữ kiện bắt buộc.
- JOIN một-nhiều có thể trả nhiều dòng cho một cha. Trước khi đưa `DISTINCT` vào, kiểm lại hợp đồng kết quả và điều kiện JOIN.

## internals

Xét quan hệ `workspaces → documents` và một màn hình đếm tài liệu. Có workspace chưa có tài liệu. Màn hình vẫn cần hiện workspace đó với số đếm bằng 0.

| Bước | Quy tắc logic | Hệ quả trên dữ liệu |
|---|---|---|
| 1. Xác định phía cha | Một dòng workspace có khóa `id` | Có thể chọn workspace độc lập với tài liệu |
| 2. Khớp dòng con | `LEFT JOIN ... ON d.workspace_id = w.id` | Mỗi tài liệu khớp tạo một dòng kết quả cho workspace |
| 3. Bổ sung dòng thiếu | Khi không có bản ghi khớp, các cột phía tài liệu nhận `NULL` | Workspace rỗng vẫn có một dòng sau JOIN |
| 4. Áp điều kiện `WHERE` | Điều kiện chỉ giữ kết quả true | `WHERE d.status = 'open'` sẽ loại cả dòng được bổ sung NULL |
| 5. Gom nhóm và đếm | `GROUP BY w.id` và `COUNT(d.id)` | Khóa tài liệu chỉ được đếm khi có giá trị, nên workspace rỗng trả 0 |

Để đếm riêng tài liệu mở, đặt `d.status = 'open'` trong `ON` nếu workspace luôn phải xuất hiện. Nếu cùng truy vấn cần đếm cả tổng số lẫn số mở, dùng `COUNT(d.id)` và `COUNT(d.id) FILTER (WHERE d.status = 'open')` sau khi JOIN toàn bộ tài liệu. Với một phép JOIN khác cũng là một-nhiều, hai tập con độc lập có thể nhân số dòng. Kiểm tra đơn vị của mỗi dòng trung gian trước khi gom nhóm. [PostgreSQL 17, Table Expressions](https://www.postgresql.org/docs/17/queries-table-expressions.html)

Ở phía ghi, khóa đích thường là `PRIMARY KEY` hoặc `UNIQUE`. PostgreSQL tự tạo unique B-tree index cho hai constraint đó. Foreign key không tự tạo index trên cột tham chiếu của bảng con. Khi xóa khóa cha, PostgreSQL cần kiểm tra các tham chiếu từ bảng con, và index phù hợp ở phía con có thể giúp tìm các dòng đó. Xem bài 5.2 để chọn index theo query thực tế. [PostgreSQL 17, Constraints](https://www.postgresql.org/docs/17/ddl-constraints.html)

### Mô hình đơn giản hóa và implementation thực tế

Bảng trên diễn tả thứ tự logic để suy ra kết quả SQL. PostgreSQL lập execution plan riêng và có thể đổi thứ tự hoặc đẩy điều kiện xuống sớm khi vẫn giữ đúng kết quả. Tương tự, chuẩn hóa là phép phân tích quy tắc của miền dữ liệu. PostgreSQL thực thi khóa và constraint được khai báo, còn việc nhận ra `instructor_id → instructor_email` đến từ nghiệp vụ. Đọc lựa chọn của planner ở bài 5.2 và kiểm tra hai lượt ghi đồng thời ở bài 5.3.

## workflow

```flow
title: Từ quy tắc nghiệp vụ đến bảng và truy vấn
Định nghĩa một dòng | Viết rõ mỗi dòng mô tả một đối tượng, một liên kết hay một sự kiện.
Ghi các phụ thuộc | Liệt kê thuộc tính nào xác định thuộc tính nào và khóa ứng viên tương ứng.
Chọn quan hệ | Đặt khóa ngoại theo số lượng liên kết và khả năng vắng mặt.
Khai báo constraint | Để PostgreSQL từ chối các trạng thái nghiệp vụ cấm.
Thử bằng dữ liệu nhỏ | Chạy câu ghi sai và truy vấn với 0, 1, nhiều dòng con.
```

Đọc từ trên xuống và giữ cùng một quy tắc xuyên suốt. Ví dụ, «mỗi tài liệu chỉ gắn một nhãn tối đa một lần» dẫn tới một dòng cho mỗi cặp tài liệu–nhãn. Sau khi tạo bảng, thử cặp có thật, cặp trùng và cặp có nhãn không tồn tại. Khi đọc, thử cả tài liệu chưa có nhãn để xác nhận hình dạng kết quả trả về API.

## code

Chạy các ví dụ SQL trên PostgreSQL 17 trong một session thử nghiệm. Bảng tạm dùng riêng cho từng ví dụ hoặc case. Mở session mới khi muốn chạy lại đoạn tạo bảng tạm cùng tên.

### Ví dụ 1: Dùng khóa ghép cho bảng liên kết

Mỗi tài liệu có nhiều nhãn và mỗi nhãn dùng cho nhiều tài liệu. Thời điểm gắn nhãn thuộc về cặp.

```sql
CREATE TEMP TABLE doc (id integer PRIMARY KEY);
CREATE TEMP TABLE label (id integer PRIMARY KEY, name text NOT NULL);
CREATE TEMP TABLE doc_label (
  doc_id integer REFERENCES doc (id),
  label_id integer REFERENCES label (id),
  assigned_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (doc_id, label_id)
);
INSERT INTO doc VALUES (1);
INSERT INTO label VALUES (7, 'review'), (8, 'draft');
INSERT INTO doc_label (doc_id, label_id) VALUES (1, 7), (1, 8);
SELECT l.name
FROM doc_label AS dl JOIN label AS l ON l.id = dl.label_id
WHERE dl.doc_id = 1 ORDER BY l.id;
```

Kết quả theo thứ tự là `review`, `draft`. Hai FK kiểm tra đầu mút liên kết. Khóa ghép buộc hai cột có giá trị và cấm lặp cả cặp. Chạy lại câu chèn hai cặp sẽ báo `23505`. Thử `INSERT INTO doc_label (doc_id, label_id) VALUES (1, 99)` để thấy `23503`.

**Lỗi thường gặp** Dùng `UNIQUE (doc_id)`, khiến mỗi tài liệu chỉ có tối đa một nhãn.

**Ứng dụng production** Đặt thông tin như thời điểm gắn hoặc người gắn vào bảng liên kết nếu vòng đời của thông tin đi theo cặp.

### Ví dụ 2: Đếm dòng con qua LEFT JOIN

Đoán hai số đếm khi có một workspace chưa có tài liệu. Block JavaScript mô phỏng đúng fixture của phép JOIN ngay sau đó.

```js run
const workspaces = [1, 2];
const documents = [{ id: 10, workspaceId: 1 }, { id: 11, workspaceId: 1 }];

for (const id of workspaces) {
  const matching = documents.filter(doc => doc.workspaceId === id);
  const joined = matching.length ? matching : [{ id: null }];
  console.log(id, joined.length, joined.filter(doc => doc.id !== null).length);
}
```
```output
1 2 2
2 1 0
```

```sql
WITH workspaces(id) AS (VALUES (1), (2)),
     documents(id, workspace_id) AS (VALUES (10, 1), (11, 1))
SELECT w.id, COUNT(*) AS joined_rows, COUNT(d.id) AS document_count
FROM workspaces AS w LEFT JOIN documents AS d ON d.workspace_id = w.id
GROUP BY w.id ORDER BY w.id;
```

SQL trả cùng ba cột theo từng dòng. Phép JOIN bảo toàn workspace thứ hai bằng một dòng có phía tài liệu là NULL. `COUNT(*)` đếm dòng đó, `COUNT(d.id)` bỏ qua giá trị NULL.

**Lỗi thường gặp** Trả `COUNT(*)` làm số tài liệu, khiến màn hình báo một tài liệu cho workspace rỗng.

**Ứng dụng production** Khi chuyển bộ đếm từ UI xuống SQL, đưa bản ghi cha rỗng vào test của API.

### Ví dụ 3: Truyền tham số SQL có kiểu rõ ràng

API tìm tài liệu theo workspace và mã. Mã hợp lệ trong fixture chứa dấu nháy đơn.

```sql
CREATE TEMP TABLE lookup_doc (
  workspace_id integer NOT NULL,
  code text NOT NULL,
  title text NOT NULL,
  PRIMARY KEY (workspace_id, code)
);
INSERT INTO lookup_doc VALUES (1, 'QA''s', 'Draft'), (2, 'QA''s', 'Final');

PREPARE find_doc(integer, text) AS
SELECT title FROM lookup_doc WHERE workspace_id = $1 AND code = $2;
EXECUTE find_doc(1, 'QA''s');
DEALLOCATE find_doc;
```

Kết quả là một dòng `Draft`. `PREPARE` cố định cấu trúc câu SQL và kiểu của hai tham số. `EXECUTE` dùng hai giá trị để chọn dòng. Trong literal SQL `'QA''s'`, hai dấu nháy đơn liền nhau biểu diễn một dấu nháy trong giá trị. Trong ứng dụng, truyền giá trị trực tiếp qua API bind tham số của driver. [PostgreSQL 17, PREPARE](https://www.postgresql.org/docs/17/sql-prepare.html)

**Lỗi thường gặp** Nối input với chuỗi SQL hoặc thử bind tên cột như bind một giá trị. Nếu hỗ trợ sắp xếp động, ánh xạ lựa chọn của người dùng sang các cột cho phép trong mã.

**Ứng dụng production** Giữ điều kiện phạm vi workspace trong câu truy vấn, kể cả khi các workspace tình cờ chưa có mã trùng trong môi trường thử.

## comparison

| Cấu trúc | Ưu điểm | Nhược điểm | Khi dùng |
|---|---|---|---|
| Cột có kiểu và FK | Kiểm được kiểu, tham chiếu và hành vi khi xóa đích bằng constraint | Đọc dữ kiện từ bảng khác cần JOIN hoặc truy vấn riêng | Dữ kiện dùng chung và có chủ sở hữu rõ |
| Bảng liên kết với khóa ghép | Kiểm trùng đúng theo cặp và lưu được thuộc tính của liên kết | Đọc đầu mút thường cần JOIN, cần quy định cách xóa liên kết | Tag tài liệu hoặc ghi danh khóa học |
| JSONB | Linh hoạt với thuộc tính tùy loại và đọc cả khối tiện | Ràng buộc tham chiếu từng phần tử và truy vấn báo cáo phức tạp hơn | Metadata tùy biến, ít quan hệ độc lập |
| Bản sao dẫn xuất | Giảm việc tính lại ở đường đọc đã đo được | Cần quy tắc cập nhật, kiểm tra độ mới và sửa khi lệch | Số liệu tổng hợp có nguồn chuẩn và giới hạn trễ rõ |

## questions

### Q: PostgreSQL là gì?
> type: fundamental | difficulty: junior | priority: P1 | skills: postgresql | project: -

**Ngắn:** PostgreSQL là hệ quản trị cơ sở dữ liệu quan hệ. Tôi dùng SQL để mô tả dữ liệu cần đọc hay thay đổi, còn database thực thi truy vấn, kiểm tra constraint và quản lý transaction.

**Sâu:** SQL là ngôn ngữ, PostgreSQL là hệ quản trị hỗ trợ SQL cùng các khả năng riêng như `jsonb`. **Bẫy follow-up.** Đầu vào API có dạng cây JSON vẫn có thể được lưu thành bảng quan hệ rồi dựng lại khi đọc.

### Q: Primary key khác foreign key thế nào?
> type: fundamental | difficulty: junior | priority: P0 | skills: postgresql | project: -

**Ngắn:** Primary key định danh một dòng trong bảng của nó, nên vừa duy nhất vừa bắt buộc có. Foreign key kiểm tra dòng đang trỏ tới đối tượng hợp lệ. Nhiều dòng con có thể dùng chung một khóa ngoại.

**Sâu:** Một cột có thể mang cả hai vai trò, như `profile.user_id PRIMARY KEY REFERENCES users(id)`. **Bẫy follow-up.** FK mặc định có thể nhận NULL nếu cột cho phép, và FK có thể tham chiếu khóa duy nhất phù hợp ngoài primary key.

### Q: INNER JOIN khác LEFT JOIN thế nào?
> type: fundamental | difficulty: junior | priority: P0 | skills: postgresql | project: -

**Ngắn:** INNER JOIN giữ các cặp khớp. LEFT JOIN còn giữ dòng từ bên trái khi không có dòng bên phải khớp, với các cột bên phải mang NULL.

**Sâu:** Với một cha có ba con khớp, cả hai phép JOIN đều tạo ba dòng. **Bẫy follow-up.** `WHERE child.status = 'open'` loại dòng được bổ sung NULL. Đặt điều kiện trong `ON` khi cần giữ cha và chỉ ghép con mở.

### Q: Normalization là gì?
> type: fundamental | difficulty: middle | priority: P0 | skills: postgresql | project: -

**Ngắn:** Tôi dùng chuẩn hóa để đặt mỗi dữ kiện ở chỗ khóa thực sự xác định nó. Ví dụ tên khóa học do mã khóa học quyết định, nên tôi sửa tên ở bảng khóa học và để bảng ghi danh giữ liên kết.

**Sâu:** Khi tách bảng, cần ghép lại được các dòng gốc bằng JOIN mà không sinh tổ hợp giả. Đồng thời xem các phụ thuộc quan trọng còn kiểm tra được ở đâu. **Bẫy follow-up.** Bảng có nhiều cột hoặc cần nhiều JOIN tự nó chưa cho biết bảng đạt chuẩn nào.

### Q: Mô hình hóa quan hệ nhiều-nhiều như thế nào?
> type: practical | difficulty: junior | priority: P1 | skills: postgresql | project: -

**Ngắn:** Tôi dùng bảng liên kết có một khóa ngoại cho mỗi đầu mút. Nếu mỗi cặp chỉ xuất hiện một lần, tôi đặt primary key ghép trên hai cột đó.

**Sâu:** Nếu muốn ID riêng để bảng khác tham chiếu liên kết, vẫn khai báo `UNIQUE` trên cặp khi nghiệp vụ cấm trùng. **Bẫy follow-up.** Thêm ngày tham gia vào khóa chỉ phù hợp khi cùng cặp có thể có nhiều lượt theo ngày.

### Q: Thêm id tự sinh có xử lý được vi phạm 2NF không?
> type: mechanism | difficulty: middle | priority: P1 | skills: postgresql | project: -

**Ngắn:** Chỉ thêm ID thì dữ kiện vẫn lặp. Nếu cặp học viên và khóa học vẫn là khóa ứng viên, tên khóa học vẫn chỉ phụ thuộc một phần của cặp đó.

**Sâu:** Tôi chuyển tên khóa học về bảng khóa học, giữ cặp ghi danh duy nhất và nối bằng FK. **Bẫy follow-up.** Bỏ constraint trên cặp có thể làm mất cách database bảo vệ quy tắc duy nhất, dù nghiệp vụ vẫn xem cặp là định danh.

### Q: Hai lần LEFT JOIN làm tổng tiền tăng gấp đôi dù từng bảng con đúng, bạn tìm ở đâu?
> type: production | difficulty: senior | priority: P0 | skills: postgresql | project: -

**Ngắn:** Tôi xem dữ liệu trước GROUP BY. Nếu một hóa đơn có ba dòng hàng và hai khoản thu, JOIN cả hai tập con theo mã hóa đơn tạo sáu dòng. Tôi tính tổng từng tập theo hóa đơn rồi mới ghép hai kết quả.

**Sâu:** Sau mỗi phép gom nhóm, khóa hóa đơn xuất hiện tối đa một lần. Lúc đó phép ghép giữ đúng đơn vị của báo cáo. **Bẫy follow-up.** `SUM(DISTINCT amount)` gộp cả hai dòng hợp lệ có cùng số tiền.

### Q: CHECK (score >= 0) có chặn score NULL không?
> type: mechanism | difficulty: middle | priority: P1 | skills: postgresql | project: -

**Ngắn:** NULL làm biểu thức ra unknown. PostgreSQL từ chối CHECK khi biểu thức ra false, nên nếu điểm là bắt buộc, tôi thêm NOT NULL.

**Sâu:** `0` qua cả hai constraint, `-1` vướng CHECK còn NULL vướng NOT NULL. **Bẫy follow-up.** Điều kiện `WHERE score >= 0` loại NULL vì WHERE chỉ giữ true, dù biểu thức giống CHECK.

### Q: Khi nào nên lưu giá sản phẩm trực tiếp vào dòng hóa đơn?
> type: follow-up | difficulty: middle | priority: P1 | skills: postgresql | project: -

**Ngắn:** Tôi lưu giá đã thỏa thuận nếu hóa đơn cần tái hiện giao dịch. Khi bảng giá đổi, hóa đơn cũ vẫn phải hiện đúng số tiền đã chốt.

**Sâu:** Khóa sản phẩm xác định giá hiện hành, còn định danh dòng hóa đơn xác định giá giao dịch. **Bẫy follow-up.** Nếu nghiệp vụ cho sửa hóa đơn nháp sau khi đổi giá, tôi làm rõ lúc nào giá được chốt thay vì tự cập nhật mọi bản ghi.

### Q: ON DELETE CASCADE phù hợp với quan hệ nào?
> type: practical | difficulty: middle | priority: P1 | skills: postgresql | project: -

**Ngắn:** Tôi dùng CASCADE khi dòng con sống cùng dòng cha, như liên kết tag của tài liệu đã xóa. Với hóa đơn cần lưu, tôi chọn hành vi chặn xóa và xử lý yêu cầu ngừng sử dụng ở tầng nghiệp vụ.

**Sâu:** `SET NULL` hợp lý nếu có thể bỏ tham chiếu và cột cho phép NULL. `NO ACTION` có thể trì hoãn kiểm tra nếu constraint được khai báo deferrable và được defer. `RESTRICT` kiểm tra hành vi xóa ngay. **Bẫy follow-up.** Trước khi bật cascade, thử chuỗi quan hệ để biết những dòng nào sẽ bị xóa theo.

### Q: UUID của tài liệu là duy nhất toàn cục, vì sao vẫn cần kiểm cả workspace khi tạo liên kết?
> type: production | difficulty: senior | priority: P0 | skills: postgresql | project: -

**Ngắn:** UUID chỉ giúp biết tài liệu nào. Nếu liên kết cũng khai báo workspace, database cần kiểm tra tài liệu thuộc chính workspace đó. Tôi có thể dùng foreign key ghép để hai giá trị phải khớp cùng một dòng đích.

**Sâu:** Khai báo khóa duy nhất trên cặp ở bảng đích và dùng cặp tương ứng ở bảng con. Nếu workspace có thể suy ra an toàn từ tài liệu và không cần lưu ở dòng con, cân nhắc bỏ cột dư. **Bẫy follow-up.** FK đảm bảo toàn vẹn dữ liệu, còn quyền của người gọi cần kiểm ở luồng xác thực và phân quyền.

## cases

### Case: Tài liệu bị gắn sang workspace của dòng phản hồi khác
> group: data-consistency | tech: postgresql | priority: P0 | project: -

#### Scenario
Case minh họa: Bảng phản hồi giữ workspace và mã tài liệu. Import ghép nhầm một tài liệu ở workspace khác vào dòng phản hồi.

#### Symptom
Dòng `(workspace_id, doc_id) = (2, 10)` được lưu dù tài liệu 10 thuộc workspace 1.

#### Root Cause
FK chỉ kiểm `doc_id`. Điều kiện «cùng workspace» chưa được mô tả ở schema.

#### Reproduction
Chạy setup rồi chọn một bản DDL. Dùng session mới với cùng setup cho bản còn lại. Bản đầu báo `INSERT 0 1`, bản sau báo `23503`.

```sql
CREATE TEMP TABLE scoped_doc (
  id integer PRIMARY KEY,
  workspace_id integer NOT NULL,
  UNIQUE (workspace_id, id)
);
INSERT INTO scoped_doc VALUES (10, 1);
```

#### Debugging
Đối chiếu `workspace_id` ở hai bảng qua `doc_id`. Đọc định nghĩa FK để xác định những cột nó kiểm tra.

#### Tools
`psql`, `\d feedback_link` và `\errverbose` sau lỗi.

#### Solution
Khai báo foreign key ghép tham chiếu khóa duy nhất tương ứng.

#### Code Before
```sql
CREATE TEMP TABLE feedback_link (
  workspace_id integer NOT NULL,
  doc_id integer NOT NULL,
  FOREIGN KEY (doc_id) REFERENCES scoped_doc (id)
);
INSERT INTO feedback_link VALUES (2, 10);
```

#### Code After
```sql
CREATE TEMP TABLE feedback_link (
  workspace_id integer NOT NULL,
  doc_id integer NOT NULL,
  FOREIGN KEY (workspace_id, doc_id) REFERENCES scoped_doc (workspace_id, id)
);
INSERT INTO feedback_link VALUES (2, 10);
```

#### Trade-off
Khóa đích ghép cần thêm cấu trúc duy nhất trong schema này. Nếu bỏ được `workspace_id` khỏi bảng con, JOIN lấy workspace từ tài liệu giúp giảm dữ liệu lưu và công duy trì.

#### Prevention
Test một cặp đúng và một cặp sai phạm vi dù cả hai ID đều hợp lệ. Khi áp dụng cho dữ liệu cũ, rà các cặp đang lệch trước.

#### Interview Answer
Tôi sẽ kiểm tra FK đang xác nhận chính xác điều gì. Ở đây tài liệu tồn tại nhưng thuộc workspace khác. Tôi dùng FK ghép để PostgreSQL kiểm tra hai giá trị trên cùng một bản ghi.

### Case: Dashboard ẩn đội chỉ có phiếu đã đóng
> group: database | tech: postgresql | priority: P1 | project: -

#### Scenario
Case minh họa: Dashboard phải liệt kê mọi đội và số phiếu đang mở, kể cả đội có số đếm bằng 0.

#### Symptom
Đội 2 biến mất dù vẫn tồn tại và có một phiếu đã đóng.

#### Root Cause
Điều kiện trạng thái nằm ở `WHERE`, nên dòng của đội bị lọc sau khi JOIN.

#### Reproduction
Chạy riêng hai câu dưới. Bản đầu ra `(1, 1)`. Bản sau thêm `(2, 0)`.

#### Debugging
Bỏ phần gom nhóm khi thử và xem kết quả ngay sau JOIN. Dòng của đội 2 hiện trạng thái `closed` trước khi vào WHERE.

#### Tools
`psql` và truy vấn nhỏ bằng `VALUES`.

#### Solution
Đưa điều kiện trạng thái vào phép ghép. Giữ `COUNT(t.id)` để bỏ giá trị NULL do JOIN bổ sung.

#### Code Before
```sql
WITH team(id) AS (VALUES (1), (2)),
     ticket(id, team_id, status) AS (VALUES (10, 1, 'open'), (11, 2, 'closed'))
SELECT a.id, COUNT(t.id)
FROM team AS a LEFT JOIN ticket AS t ON t.team_id = a.id
WHERE t.status = 'open'
GROUP BY a.id ORDER BY a.id;
```

#### Code After
```sql
WITH team(id) AS (VALUES (1), (2)),
     ticket(id, team_id, status) AS (VALUES (10, 1, 'open'), (11, 2, 'closed'))
SELECT a.id, COUNT(t.id)
FROM team AS a LEFT JOIN ticket AS t ON t.team_id = a.id AND t.status = 'open'
GROUP BY a.id ORDER BY a.id;
```

#### Trade-off
Ghép riêng phiếu mở phù hợp với một bộ đếm. Nếu cùng lúc cần thêm số phiếu đóng, có thể JOIN toàn bộ rồi dùng hai aggregate có `FILTER`.

#### Prevention
Kiểm thử cả đội không có phiếu lẫn đội chỉ có phiếu đóng.

#### Interview Answer
Tôi sẽ đối chiếu danh sách đội trước và sau WHERE. Lọc trạng thái trong ON cho phép đội không có phiếu mở vẫn xuất hiện. Khi đó đếm ID phiếu cho kết quả 0.

### Case: Phiếu nhập kho thiếu số lượng vẫn được lưu
> group: data-consistency | tech: postgresql | priority: P1 | project: -

#### Scenario
Case minh họa: Luồng nhập kho yêu cầu số lượng là số nguyên dương. Một client gửi NULL cho cột số lượng.

#### Symptom
Database lưu dòng thiếu số lượng dù cột có `CHECK (quantity > 0)`.

#### Root Cause
Phép so sánh với NULL cho unknown. CHECK cho phép unknown.

#### Reproduction
Chạy hai block trong hai session riêng. Bản sau trả lỗi `23502`. Thay NULL bằng `0` để kiểm tra CHECK vẫn hoạt động.

#### Debugging
Chạy `SELECT (NULL::integer > 0) IS UNKNOWN;` rồi đối chiếu constraint và thuộc tính nullable.

#### Tools
`psql`, `\d intake_line` và SQLSTATE.

#### Solution
Thêm NOT NULL. Giữ nguyên kiểm tra `quantity > 0`.

#### Code Before
```sql
CREATE TEMP TABLE intake_line (
  id integer PRIMARY KEY,
  quantity integer CHECK (quantity > 0)
);
INSERT INTO intake_line VALUES (1, NULL);
```

#### Code After
```sql
CREATE TEMP TABLE intake_line (
  id integer PRIMARY KEY,
  quantity integer NOT NULL CHECK (quantity > 0)
);
INSERT INTO intake_line VALUES (1, NULL);
```

#### Trade-off
Mọi client cần gửi số lượng hợp lệ. Nếu cần lưu bản nháp thiếu số lượng, quy tắc có thể phụ thuộc trạng thái nháp thay vì áp chung cho mọi dòng.

#### Prevention
Kiểm tra riêng giá trị thiếu, NULL, 0, số âm và số dương ở cả đường API lẫn script nhập dữ liệu.

#### Interview Answer
Tôi sẽ kiểm tra hai điều kiện riêng. Có giá trị là NOT NULL, còn giá trị dương là CHECK. Với cột bắt buộc, PostgreSQL cần cả hai.

### Case: Hai mục trong danh mục hiển thị hai tên của cùng nhà cung cấp
> group: data-consistency | tech: postgresql | priority: P1 | project: -

#### Scenario
Case minh họa: Danh mục cần hiện tên hiện hành của nhà cung cấp. Một thao tác đổi tên áp dụng từ màn hình chi tiết một mục.

#### Symptom
Hai mục cùng `supplier_id = 7` hiện lần lượt `New Supply` và `Old Supply`.

#### Root Cause
`supplier_id` xác định tên hiện hành nhưng tên lưu ở từng mục. Thao tác đổi tên chỉ sửa một bản sao.

#### Reproduction
Chạy mỗi block trong session riêng. So cột tên của hai dòng. Bản sau trả `New Supply` cho cả hai.

#### Debugging
Gom dữ liệu cũ theo `supplier_id` và tìm nhóm có `COUNT(DISTINCT supplier_name) > 1`.

#### Tools
`psql` và truy vấn gom nhóm để phát hiện dữ liệu cần đối soát.

#### Solution
Đưa tên hiện hành về bảng nhà cung cấp. Cập nhật một dòng và JOIN khi đọc các mục.

#### Code Before
```sql
CREATE TEMP TABLE catalog_item (
  id integer PRIMARY KEY, supplier_id integer NOT NULL,
  supplier_name text NOT NULL
);
INSERT INTO catalog_item VALUES (1, 7, 'Old Supply'), (2, 7, 'Old Supply');
UPDATE catalog_item SET supplier_name = 'New Supply' WHERE id = 1;
SELECT id, supplier_name FROM catalog_item ORDER BY id;
```

#### Code After
```sql
CREATE TEMP TABLE supplier (id integer PRIMARY KEY, name text NOT NULL);
CREATE TEMP TABLE catalog_item (
  id integer PRIMARY KEY, supplier_id integer NOT NULL REFERENCES supplier (id)
);
INSERT INTO supplier VALUES (7, 'Old Supply');
INSERT INTO catalog_item VALUES (1, 7), (2, 7);
UPDATE supplier SET name = 'New Supply' WHERE id = 7;
SELECT i.id, s.name AS supplier_name
FROM catalog_item AS i JOIN supplier AS s ON s.id = i.supplier_id ORDER BY i.id;
```

#### Trade-off
Đường đọc thêm JOIN và dữ liệu cũ có thể cần chọn lại tên đúng từ nguồn nghiệp vụ. Nếu cần tên đã in trên chứng từ, lưu giá trị lịch sử riêng theo chứng từ.

#### Prevention
Thêm test đổi tên rồi đọc mọi mục thuộc cùng nhà cung cấp. Định nghĩa rõ trường tên hiện hành và trường lịch sử ở API.

#### Interview Answer
Tên hiện hành thuộc về nhà cung cấp. Tôi chuyển phép đổi tên về một dòng ở bảng đó rồi JOIN các mục để đọc. Trước lúc chuyển dữ liệu, tôi đối soát các mã đã có nhiều tên.

## cv-mapping

| Skill | CV Section | Project | Evidence | Evidence Level | Interview Application |
|---|---|---|---|---|---|
| PostgreSQL | Technical Skills + Experience | DNA Explorer | Đóng gói ứng dụng Node.js và PostgreSQL bằng Docker Compose. | Có minh chứng dự án | Dẫn chứng khi giới thiệu stack và việc đóng gói. Kiến thức bổ trợ phỏng vấn về khóa, JOIN và chuẩn hóa có thể trình bày qua một schema giả định. |

## english

### EN: What makes a primary key useful?

**VI:** Khóa chính có ích ở điểm nào?

**Answer:** A primary key identifies one row. Each key value must be unique, and no key column can be null.

**Answer VI:** Khóa chính định danh một dòng. Mỗi giá trị khóa phải duy nhất và mọi cột thuộc khóa phải có giá trị.

**Vocabulary:** identify /aɪˈdɛntəˌfaɪ/ định danh; unique /juˈnik/ duy nhất

**Grammar:** `Must + động từ nguyên mẫu` diễn tả yêu cầu bắt buộc.

### EN: How do you store a many-to-many relationship?

**VI:** Bạn lưu quan hệ nhiều-nhiều như thế nào?

**Answer:** I use a junction table with two foreign keys. If each pair can occur only once, I make the pair unique.

**Answer VI:** Tôi dùng bảng liên kết với hai khóa ngoại. Nếu mỗi cặp chỉ xuất hiện một lần, tôi đặt ràng buộc duy nhất cho cặp đó.

**Vocabulary:** junction /ˈdʒʌŋkʃən/ chỗ liên kết; occur /əˈkɝ/ xuất hiện

**Grammar:** `If + hiện tại đơn` nêu điều kiện để áp dụng quy tắc.

### EN: Why can a left join return more rows than its left table?

**VI:** Vì sao LEFT JOIN có thể trả nhiều dòng hơn bảng bên trái?

**Answer:** A row on the left can match several rows on the right. The result contains one row for each match.

**Answer VI:** Một dòng bên trái có thể khớp nhiều dòng bên phải. Kết quả có một dòng cho mỗi cặp khớp.

**Vocabulary:** match /mætʃ/ khớp; contain /kənˈteɪn/ chứa

**Grammar:** `Each + danh từ số ít` nói về từng phần tử của một tập.

### EN: What problem does normalization help prevent?

**VI:** Chuẩn hóa giúp ngăn vấn đề nào?

**Answer:** It helps prevent different copies of the same fact from getting out of sync. For example, I keep the current supplier name in the supplier table.

**Answer VI:** Chuẩn hóa giúp tránh việc nhiều bản sao của cùng một dữ kiện bị lệch. Ví dụ, tôi lưu tên hiện hành của nhà cung cấp ở bảng nhà cung cấp.

**Vocabulary:** prevent /prɪˈvɛnt/ ngăn; supplier /səˈplaɪɚ/ nhà cung cấp

**Grammar:** `Prevent + danh từ + from + V-ing` diễn tả việc ngăn một hành động.

### EN: When would you keep the unit price on an invoice line?

**VI:** Khi nào bạn lưu đơn giá trực tiếp trên dòng hóa đơn?

**Answer:** I would store it when the invoice needs the price from the sale. The current product price may change later.

**Answer VI:** Tôi sẽ lưu khi hóa đơn cần giữ giá tại lúc bán. Giá hiện hành của sản phẩm có thể thay đổi về sau.

**Vocabulary:** invoice /ˈɪnvɔɪs/ hóa đơn; sale /seɪl/ giao dịch bán

**Grammar:** `May + động từ nguyên mẫu` diễn tả khả năng xảy ra.

### EN: Where do you check whether a required value is missing?

**VI:** Bạn kiểm tra một giá trị bắt buộc có bị thiếu ở đâu?

**Answer:** I check it in the API to give the user a clear message. I also add a NOT NULL constraint so the database rejects null values. If an insert omits the column and it has a non-null default, PostgreSQL uses that default.

**Answer VI:** Tôi kiểm tra ở API để người dùng nhận thông báo rõ ràng. Tôi cũng thêm NOT NULL để database từ chối NULL. Nếu bỏ cột khi chèn và cột có giá trị mặc định khác NULL, PostgreSQL sẽ dùng giá trị mặc định.

**Vocabulary:** required /rɪˈkwaɪɚd/ bắt buộc; reject /rɪˈdʒɛkt/ từ chối

**Grammar:** `So + mệnh đề` nối việc làm với kết quả mong muốn.

## quick-review

### Key concepts

- Trước khi viết schema, nói rõ một dòng đại diện cho gì và những tập thuộc tính nào đủ định danh dòng.
- Một-nhiều dùng FK ở phía nhiều. Một-một thêm duy nhất phía con. Nhiều-nhiều dùng bảng liên kết và khóa theo quy tắc lặp của liên kết.

### Mechanisms

- Xét phụ thuộc theo thứ tự. Bỏ nhóm cột lặp, tìm thuộc tính chỉ phụ thuộc một phần khóa, rồi xét phụ thuộc qua thuộc tính không phải khóa.
- LEFT JOIN bổ sung NULL khi thiếu phía phải. WHERE giữ true. COUNT theo cột bỏ giá trị NULL.

### Common mistakes

- Dùng ID tự sinh rồi quên constraint duy nhất của mã nghiệp vụ.
- Dùng CHECK cho dữ kiện bắt buộc mà thiếu NOT NULL, hoặc vô tình đếm dòng bổ sung bằng COUNT(*).

### Production solutions

- Với khóa ngoại ghép, thử ghi dữ liệu có hai ID hợp lệ nhưng thuộc sai phạm vi.
- Khi JOIN hai tập con độc lập, xác nhận đơn vị của dòng ngay trước aggregate. Chuẩn bị fixture có nhiều con ở cả hai phía.

### Interview keywords

- Candidate key, functional dependency, referential integrity, null-extended row, lossless join.

### Câu hỏi đào sâu

- Nếu thay khóa ghép bằng một UUID, những quy tắc duy nhất nào phải được khai báo lại?
- Với cùng tên nhà cung cấp hiện ở danh mục và hóa đơn cũ, trường nào phải đổi khi cập nhật tên và vì sao?
