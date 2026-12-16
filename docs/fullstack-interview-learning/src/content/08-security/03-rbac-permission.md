Một người có role manager trong phòng Sales được xem tài liệu nào, và quyền đó có đi theo họ sang organization khác không? Bài này chuyển câu hỏi đó thành policy có thể kiểm thử từ API đến truy vấn dữ liệu. CV có role-based permissions ở DNA Explorer và role setup, department restrictions, per-project permissions ở Attainia.

## objectives

- Mô hình hóa được user, membership, role, permission và grant có phạm vi.
- Xác định được hành động nào được phép ở organization, department và project bằng dữ kiện do server xác lập.
- Viết được phép kiểm default deny, có quy tắc xử lý xung đột rõ.
- Giữ được cùng phạm vi quyền khi đọc chi tiết, liệt kê, xuất dữ liệu hoặc ghi.
- Thiết kế được kiểm thử thu hồi quyền, quyền quản trị và thay đổi đồng thời.

## vocabulary

| Technical Term | American IPA | Nghĩa tiếng Việt | Ý nghĩa kỹ thuật |
|---|---|---|---|
| role | /roʊl/ | vai trò | Tập các quyền nghiệp vụ được gán cho principal |
| permission | /pɚˈmɪʃən/ | quyền | Hành động trên một loại tài nguyên hoặc đối tượng |
| membership | /ˈmɛmbɚˌʃɪp/ | tư cách thành viên | Liên hệ giữa người dùng và organization hoặc nhóm |
| grant | /ɡrænt/ | bản gán quyền | Role hoặc quyền được cấp trong phạm vi cụ thể |
| scope | /skoʊp/ | phạm vi | Ranh giới organization, department hoặc project của một grant |
| tenant | /ˈtɛnənt/ | đơn vị thuê hệ thống | Ranh giới dữ liệu của một khách hàng hoặc tổ chức trong thiết kế này |
| inheritance | /ɪnˈhɛrətəns/ | kế thừa | Quy tắc cho phép role hoặc scope bao hàm quyền khác |
| least privilege | /ˌlist ˈprɪvəlɪdʒ/ | đặc quyền tối thiểu | Chỉ cấp quyền cần cho nhiệm vụ |
| default deny | /dɪˈfɔlt dɪˈnaɪ/ | mặc định từ chối | Từ chối khi thiếu điều kiện cấp quyền |
| audit trail | /ˈɔdɪt ˌtreɪl/ | vết kiểm toán | Lịch sử quyết định hoặc thay đổi quyền để đối soát |
| delegation | /ˌdɛləˈɡeɪʃən/ | ủy quyền quản trị | Cho phép người quản trị cấp quyền trong giới hạn cụ thể |

## fundamentals

### WHAT: Role quy định hành động, grant đưa role vào phạm vi

RBAC gom permissions thành role rồi gán role cho người dùng. Chẳng hạn `editor` chứa `document:read` và `document:update`. Nếu gán role theo từng project, cùng một người có thể là editor của project A và viewer của project B. Các ràng buộc tenant, phòng ban và project là lựa chọn của ứng dụng. Core RBAC mô tả quan hệ user–role và permission–role; role hierarchy và constraints là các khả năng bổ sung. [NIST, Role Based Access Control](https://csrc.nist.gov/projects/role-based-access-control)

### WHY: Một quyết định quyền cần đủ actor, action và resource

Phiên hợp lệ cho backend biết actor. Backend cần lấy membership đang hoạt động và metadata đáng tin cậy của resource. Một request có thể mang `organizationId` để chọn context. Quyết định phải dựa vào membership và organization của resource lấy từ server. Với policy minh họa trong bài, thi hành biên tenant trước, sau đó xét quyền và scope.

Organization có thể cấp role bao phủ phạm vi của tổ chức. Department giới hạn nhóm tài nguyên mang department tương ứng. Project-level grant áp vào project được gán. Việc department role bao phủ project con, project grant có được vượt biên department hay không, và tài nguyên thuộc nhiều phòng được xét ra sao đều là quy tắc nghiệp vụ cần ghi tường minh.

### HOW: Đưa policy vào mọi đường đọc và ghi

Dùng `can(actor, action, resource)` cho một đối tượng và chuyển điều kiện tương đương thành predicate của truy vấn danh sách. Lọc trước phân trang, đếm và tổng hợp để trả kết quả thuộc phạm vi cho phép. Export và tác vụ nền cũng cần chạy trong phạm vi quyền được xác định theo policy. Khi ghi, giữ quyết định quyền và cập nhật nhất quán nếu scope hoặc membership có thể đổi đồng thời.

Kiểm quyền ở frontend giúp hiện đúng nút. API phải đưa ra quyết định cuối cùng với dữ liệu tin cậy. Với trao quyền quản trị, tách `role:assign` khỏi danh sách role đích mà actor được phép cấp và phạm vi mà actor quản lý. Ghi audit người cấp, người nhận, scope và thay đổi quyền.

### Khi nào dùng, khi nào không

- Dùng RBAC khi quyền ổn định theo chức năng như viewer, editor, approver. Gắn grant với scope để tránh tạo một tên role cho từng team.
- Thêm điều kiện theo thuộc tính khi quyền phụ thuộc trạng thái đơn, phân loại dữ liệu hay quan hệ người tạo và người duyệt. Nếu quy tắc theo quan hệ chia sẻ quá phức tạp, cân nhắc mô hình quan hệ riêng.
- Với ứng dụng nhỏ, một policy module trong backend thường đủ. Khi tách policy service, cân nhắc chi phí mạng, đồng bộ dữ liệu đầu vào và cách xử lý khi dịch vụ lỗi.

### Hiểu lầm thường gặp

- Tên role `admin` chỉ mang quyền đã khai báo trong scope tương ứng. Tenant admin và platform operator thường có hợp đồng quyền riêng.
- Deny-overrides là một thuật toán gộp của policy, không phải luật mặc định của mọi RBAC. Trong policy dưới đây, biên tenant là cứng, deny tường minh thắng allow, và thiếu grant thì từ chối.
- Bộ quyền trong JWT hoặc cache là snapshot. Sau khi thu hồi grant, backend phải đọc trạng thái mới hoặc dùng cơ chế làm mất hiệu lực snapshot theo cam kết.

## internals

| Bước | Dữ liệu cần có | Quyết định |
|---|---|---|
| 1. Xác lập actor | Principal từ phiên hoặc token đã kiểm | Thiếu principal thì không tiến đến phép kiểm role |
| 2. Xác định context | Tenant đang chọn và membership đang hoạt động | Thiếu membership hoặc tenant mismatch thì từ chối |
| 3. Nạp resource | Organization, department, project và trạng thái từ server | Lookup trong tenant phù hợp; kiểm cây scope nếu có |
| 4. Lấy grants | User, role, scope, thời hạn và trạng thái grant | Chọn grant đang có hiệu lực và khớp tài nguyên |
| 5. Gộp policy | Action, permissions, deny và ràng buộc nghiệp vụ | Allow chỉ khi có grant và không có ràng buộc chặn |
| 6. Thực thi | Predicate đọc hoặc điều kiện ghi, kèm quyết định policy | Bảo toàn phạm vi cho tới lúc trả dữ liệu hoặc commit |

Ví dụ organization O1 có Sales và Finance. Một người có `editor@project-P1` và `viewer@dept-Sales`. Nếu P1 thuộc Sales, tại P1 người đó được đọc và cập nhật theo grant editor. Với tài liệu P2 cùng Sales, quyền đọc đến từ department grant. Sang Finance, cần grant khớp riêng theo chính sách. Với tài nguyên đã khóa, policy có thể chặn cập nhật dù role có quyền chung. Biên tenant được kiểm trước các grant đó.

Cache danh sách grants cần tối thiểu actor, tenant và phiên bản hoặc mốc hiệu lực phù hợp. Nếu cache kết quả quyết định, còn cần action, đối tượng, các thuộc tính tham gia quyết định và phiên bản policy. API đọc phiên bản hiện tại từ nguồn đủ mới hoặc vô hiệu hóa cache khi đổi quyền theo cam kết hệ thống. Khi resource có thể chuyển scope ngay lúc ghi, `UPDATE` có điều kiện scope hoặc transaction với khóa/version check giúp tránh khoảng trống giữa lúc kiểm và lúc ghi.

### Mô hình đơn giản hóa và implementation thực tế

Các block dùng object đã xác thực và danh sách giả lập trong RAM. Một sản phẩm cần quy định khóa tenant/role, ràng buộc tính toàn vẹn của quan hệ organization–department–project, dữ liệu grants hiện hành và hiệu lực của thu hồi. API có thể dùng repository query giới hạn theo tenant và object policy. Nếu dùng kiểm soát ở tầng dữ liệu, cần kiểm cả tài khoản dịch vụ, tác vụ nền và cơ chế đặt tenant context theo request. Bài này không giả định schema hay nền tảng dữ liệu của dự án trong CV.

## workflow

```flow
title: Quyết định cập nhật tài liệu theo phạm vi
Xác thực actor | Lấy principal từ credential hợp lệ.
Chọn organization | Xác nhận membership hoạt động trong tenant được yêu cầu.
Nạp tài liệu | Đọc organization, department và project từ nguồn tin cậy.
Đánh giá policy | Tìm quyền update trong grant đúng scope và xét ràng buộc.
Ghi có điều kiện | Giữ tenant và điều kiện scope phù hợp khi cập nhật.
Ghi nhận kết quả | Lưu quyết định tối thiểu và trả phản hồi theo hợp đồng.
```

Đọc từ trên xuống. Mỗi bước cần dữ kiện server tin cậy. Nếu bị từ chối, dừng trước thao tác ghi. Trong simulator **RBAC với phạm vi phòng ban và project**, so Bob với action `read` trên `invoice-1` và `salary-3`. Chọn Dave với `salary-3` để xem rule bảo mật HR thắng allow của admin trong policy mô phỏng. Dùng nút thử quyết định API trong simulator để đối chiếu kết quả server với trạng thái hiển thị của UI.

## code

### Ví dụ 1: Role tách khỏi phạm vi của grant

Một editor tại P1 và viewer ở cả Sales cần được quyết định riêng cho đọc và ghi. Giả sử các object được lấy từ dữ liệu server.

```js run
const permissions = { viewer: ["read"], editor: ["read", "update"] };
const actor = {
  org: "O1",
  active: true,
  grants: [
    { role: "viewer", department: "sales" },
    { role: "editor", project: "P1" },
    { role: "viewer" }, // Grant thiếu scope trong fixture.
  ],
};

function can(action, resource) {
  if (!actor.active || actor.org == null || actor.org !== resource.org) return false;
  return actor.grants.some(grant => {
    const inScope = grant.project != null
      ? grant.project === resource.project
      : grant.department != null && grant.department === resource.department;
    return inScope && Object.hasOwn(permissions, grant.role) && permissions[grant.role].includes(action);
  });
}

const p2 = { org: "O1", department: "sales", project: "P2" };
console.log(can("read", p2), can("update", p2));
console.log(can("update", { ...p2, project: "P1" }));
console.log(can("read", { org: "O1" }));
```
```output
true false
true
false
```

Biên tenant được xét trước. Với P2 chỉ có viewer của Sales khớp. Với P1, editor của project khớp action update. Grant thiếu scope bị bỏ qua, kể cả khi tài nguyên cũng thiếu scope. Fixture có hai loại scope. Production nên khai báo loại bằng field tường minh.

**Lỗi thường gặp** Gộp quyền thành một danh sách phẳng rồi quên mỗi quyền đến từ grant nào.

**Ứng dụng production** Tái sử dụng evaluator trong detail và write; giữ thông tin grant để giải thích một quyết định quyền khi cần đối soát.

### Ví dụ 2: Deny ghi đè allow theo policy đã công bố

Giả sử bước kiểm tenant đã xong. Role có quyền cập nhật, nhưng tài liệu khóa phải từ chối ở workflow này.

```js run
function decide({ grantsUpdate, locked }) {
  if (locked) return { allowed: false, reason: "locked" };
  if (grantsUpdate) return { allowed: true, reason: "grant" };
  return { allowed: false, reason: "no-grant" };
}

for (const row of [
  { grantsUpdate: true, locked: true },
  { grantsUpdate: false, locked: false },
  { grantsUpdate: true, locked: false },
]) {
  const result = decide(row);
  console.log(result.allowed, result.reason);
}
```
```output
false locked
false no-grant
true grant
```

Nhánh locked được xét trước allow. Khi tài liệu mở nhưng không có grant, policy trả default deny. Mã lý do dùng nội bộ có thể khác response gửi ra ngoài.

**Lỗi thường gặp** Return sớm ngay khi tìm thấy role allow, làm nhánh locked không chạy.

**Ứng dụng production** Lập bảng test cho mọi cặp allow và deny, gồm cả khi thêm role mới có quyền rộng.

### Ví dụ 3: Lọc danh sách trước khi phân trang

Fixture bắt chước công đoạn lọc dữ liệu. Kết quả gồm số dòng có quyền và trang đầu.

```js run
const rows = [
  { id: "a", org: "O2", project: "P1" },
  { id: "b", org: "O1", project: "P1" },
  { id: "c", org: "O1", project: "P2" },
  { id: "d", org: "O1", project: "P1" },
];

const allowed = rows.filter(row => row.org === "O1" && row.project === "P1");
const firstPage = allowed.slice(0, 1);
console.log(allowed.length, firstPage[0].id);
```
```output
2 b
```

Predicate kết hợp tenant và project. Sau lọc mới đếm và lấy trang. Sản phẩm đẩy điều kiện xuống truy vấn để tránh materialize dữ liệu ngoài phạm vi về ứng dụng.

**Lỗi thường gặp** Lấy trang trước rồi lọc, dẫn tới trang thiếu mục và total biểu diễn nhầm tập bản ghi.

**Ứng dụng production** Dùng cùng điều kiện tenant và grants cho danh sách, total, export. Sort ổn định, thêm ID phân xử khi nhiều dòng có cùng khóa sort.

## comparison

| Thiết kế | Ưu điểm | Nhược điểm | Khi dùng |
|---|---|---|---|
| Role toàn organization | Ít cấu hình, dễ giải thích | Quá rộng nếu cùng role cần quyền khác nhau theo project | Tác vụ cấp org như quản lý nhóm theo policy |
| Role gắn department | Gom quyền theo cấu trúc nghiệp vụ | Khi chuyển phòng cần cập nhật quan hệ và cache | Tài liệu và workflow theo phòng ban |
| Role gắn project | Cấp đúng nhóm nhỏ, hỗ trợ tham gia nhiều dự án | Nhiều grant hơn, thao tác list cần query phù hợp | Nhóm cộng tác theo dự án hoặc phân hệ |
| RBAC thêm điều kiện theo thuộc tính | Diễn tả trạng thái và phân loại tài nguyên | Cần test ma trận và giải thích thứ tự áp policy | Khóa tài liệu, phân tách người tạo và người duyệt |

## questions

### Q: RBAC là gì?
> type: fundamental | difficulty: junior | priority: P1 | skills: rbac | project: -

**Ngắn:** RBAC quản lý quyền qua role. Tôi gán các quyền nghiệp vụ cho role, rồi gán role cho người dùng trong phạm vi phù hợp với ứng dụng.

**Sâu:** Role grouping giảm số phép gán lẻ. Policy nhiều tenant thường mô hình role assignment tách khỏi tên role, có org hoặc project rõ ràng. **Bẫy follow-up.** Role hierarchy là khả năng bổ sung và không tự suy ra từ cấp tổ chức.

### Q: Role và permission khác nhau thế nào?
> type: fundamental | difficulty: junior | priority: P1 | skills: rbac | project: -

**Ngắn:** Permission là một quyền cụ thể như `invoice:approve`. Role là tập các quyền, ví dụ approver. Grant quyết định role đó áp được ở phạm vi nào.

**Sâu:** Khi xử lý API, tôi kiểm action cần thiết và tài nguyên thật. Điều này cho phép đổi cách gom role mà không phải đổi toàn bộ handler. **Bẫy follow-up.** Tên `manager` trong UI không đủ để khẳng định được phép duyệt.

### Q: Nguyên tắc least privilege là gì?
> type: fundamental | difficulty: junior | priority: P1 | skills: rbac | project: -

**Ngắn:** Tôi chỉ cấp quyền đủ cho nhiệm vụ, trong phạm vi và thời gian cần thiết. Người cộng tác một project thường không cần role có quyền trên toàn organization.

**Sâu:** Cân nhắc action, tập tài nguyên, thời gian và quyền cấp lại. Grant rộng có thể tiện khi triển khai, nhưng tạo thêm tác động khi cấu hình sai. **Bẫy follow-up.** Role chỉ đọc vẫn có thể quá rộng nếu bao gồm dữ liệu nhạy cảm ngoài nhiệm vụ.

### Q: Nên kiểm tra quyền ở frontend hay backend?
> type: fundamental | difficulty: junior | priority: P1 | skills: rbac | project: -

**Ngắn:** Backend phải kiểm ở mỗi thao tác cần quyền. Frontend hiển thị đúng nút để người dùng biết họ làm được gì, còn backend kiểm lại action và tài nguyên thật.

**Sâu:** Áp policy cả cho route gốc, export, bulk operation và background job theo danh tính thích hợp. Frontend có thể tải capability từ API để giảm lệch rule. **Bẫy follow-up.** Endpoint trả capability không cấp thêm quyền cho request sau.

### Q: Một người là editor ở P1 và viewer ở Sales thì được sửa P2 không?
> type: mechanism | difficulty: middle | priority: P1 | skills: rbac | project: -

**Ngắn:** Với policy ví dụ, nếu P2 thuộc Sales, người đó chỉ đọc được nhờ viewer. Grant editor gắn với P1 nên không cấp quyền sửa P2. Tôi kiểm role và scope của cùng một grant.

**Sâu:** Xác định org và department của P2 từ nguồn server, sau đó lấy các grant hợp lệ có action tương ứng. **Bẫy follow-up.** Nếu project có thể chuyển phòng, cần quyết định grant department theo vị trí hiện tại hay snapshot đã duyệt.

### Q: Khi allow và deny cùng khớp, kết quả là gì?
> type: follow-up | difficulty: middle | priority: P1 | skills: rbac | project: -

**Ngắn:** Kết quả tùy thuật toán gộp quyền. Nếu policy chọn deny-overrides, tài liệu bị khóa sẽ từ chối update dù role cho phép. Tôi ghi thứ tự này thành test.

**Sâu:** Tách các invariant như ranh giới tenant và quy tắc xung đột của các grant. Fail closed khi không có allow hoặc dữ kiện bắt buộc bị thiếu. **Bẫy follow-up.** Thứ tự các phần tử trong danh sách role không được vô tình thay policy.

### Q: Làm sao phân trang mà total vẫn khớp quyền của người xem?
> type: practical | difficulty: middle | priority: P1 | skills: rbac | project: -

**Ngắn:** Tôi thêm điều kiện quyền vào truy vấn trước khi đếm và lấy trang. Cả total và kết quả dùng cùng tenant cùng phạm vi; export cũng phải tuân cùng điều kiện.

**Sâu:** Nếu có join nhiều grants cho cùng bản ghi, chọn predicate tồn tại hoặc xử lý trùng trước count và pagination. Khi việc đọc total và page cần cùng snapshot, chọn mức nhất quán phù hợp. **Bẫy follow-up.** Danh sách đúng vẫn có thể đi cùng detail sai nếu detail bỏ qua cùng object policy.

### Q: Cấp role cho người khác cần thêm những điều kiện nào?
> type: production | difficulty: senior | priority: P1 | skills: rbac | project: -

**Ngắn:** Tôi kiểm actor có quyền cấp role, được cấp role đích nào và quản lý scope nào. Tôi cũng kiểm người nhận có membership phù hợp, rồi ghi audit theo giao dịch.

**Sâu:** Quy tắc delegation nên khai báo ma trận role được cấp, điều kiện người nhận và giới hạn tenant. Với quyền nhạy cảm, có thể đòi phê duyệt hoặc tách nhiệm vụ. **Bẫy follow-up.** Sửa permission của role dùng chung có thể đổi quyền của mọi người đang giữ role đó.

### Q: Thu hồi role ngay khi token đang còn hạn bằng cách nào?
> type: production | difficulty: senior | priority: P1 | skills: rbac | project: -

**Ngắn:** Nếu cần hiệu lực ngay, tôi kiểm dữ liệu grants hiện hành hoặc phiên bản quyền đủ mới ở backend. Claims hoặc cache cũ có thể giữ quyền đến lúc làm mới nếu hệ thống chỉ đọc snapshot.

**Sâu:** Xác định thời hạn chấp nhận trạng thái cũ theo nghiệp vụ. Có thể dùng policy version, invalidation và TTL theo cam kết. **Bẫy follow-up.** Cache tra theo user mà không có tenant có thể ghép quyền khi người dùng chuyển organization.

### Q: RBAC và ABAC khác nhau thế nào?
> type: fundamental | difficulty: middle | priority: P1 | skills: rbac | project: -

**Ngắn:** RBAC cấp quyền theo role. ABAC đánh giá thuộc tính của actor, resource, action hoặc môi trường. Tôi có thể dùng role để cấp quyền cơ bản rồi thêm điều kiện theo trạng thái tài liệu.

**Sâu:** Điều kiện ABAC diễn tả quy tắc chi tiết mà không cần nhân số role. Đổi lại phải quản lý nguồn thuộc tính và kiểm tổ hợp điều kiện. **Bẫy follow-up.** Department scope và role là hai chiều khác nhau; dùng thuộc tính department trong policy không buộc bỏ RBAC.

## cases

### Case: Bộ kiểm quyền ghép role với nhầm project
> group: security | tech: rbac | priority: P1 | project: -

#### Scenario
Case minh họa: Policy test có người dùng giữ editor ở P1 và viewer ở P2. Test gọi trực tiếp evaluator với tài liệu P2.

#### Symptom
Assertion cho action update ở P2 nhận `true` dù role editor chỉ được cấp ở P1.

#### Root Cause
Hai phép `some` tìm action và scope từ hai grant khác nhau.

#### Reproduction
Chạy hai block với cùng fixture của evaluator, rồi so kết quả cho P2.

#### Debugging
Ghi tên grant khớp mỗi điều kiện để thấy hai điều kiện không đến từ cùng bản ghi.

#### Tools
Unit test bảng grant theo scope và breakpoint tại predicate.

#### Solution
Kết hợp action và scope bên trong cùng một phép kiểm grant.

#### Code Before
```js run
const grants = [
  { project: "P1", actions: ["read", "update"] },
  { project: "P2", actions: ["read"] },
];
const permits = (action, project) =>
  grants.some(g => g.actions.includes(action)) && grants.some(g => g.project === project);
console.log(permits("update", "P2"));
```
```output
true
```

#### Code After
```js run
const grants = [
  { project: "P1", actions: ["read", "update"] },
  { project: "P2", actions: ["read"] },
];
const permits = (action, project) =>
  grants.some(g => g.actions.includes(action) && g.project === project);
console.log(permits("update", "P2"));
```
```output
false
```

#### Trade-off
Giữ nguyên gốc của quyết định để dễ kiểm. Nếu có deny riêng, vẫn cần evaluator gộp kết quả theo policy đã công bố.

#### Prevention
Test hai grants có phần giao và action chỉ thuộc scope còn lại.

#### Interview Answer
Tôi sẽ kiểm từng grant xem nó có đồng thời thỏa action và scope. Hai phép tìm riêng có thể ghép quyền với sai project. Tôi đưa cả hai điều kiện vào cùng predicate.

### Case: Đổi organization nhưng danh sách quyền vẫn lấy từ cache cũ
> group: state | tech: rbac | priority: P1 | project: -

#### Scenario
Case minh họa: Một người có quyền quản trị ở O1 và quyền đọc ở O2. Adapter cache danh sách grant sau khi tra kho.

#### Symptom
Test chuyển O1 sang O2 vẫn đọc kết quả `admin` từ adapter.

#### Root Cause
Cache key chỉ có user ID và bỏ tenant ID.

#### Reproduction
Chạy hai block với cùng user, lần lượt đọc O1 rồi O2.

#### Debugging
So cache key và tenant của dữ liệu được nạp. Kiểm kết quả cache hit sau khi chuyển tenant.

#### Tools
Fixture Map, cache metrics có tenant ID đã chuẩn hóa và test tích hợp điều hướng tenant.

#### Solution
Đưa user và tenant vào cùng cache key. Lượt cập nhật quyền còn cần invalidation hoặc kiểm phiên bản.

#### Code Before
```js run
const cache = new Map();
const roles = { O1: "admin", O2: "viewer" };
const key = (user, org) => user;
function loadRole(user, org) {
  const id = key(user, org);
  if (!cache.has(id)) cache.set(id, roles[org]);
  return cache.get(id);
}
console.log(loadRole("U1", "O1"), loadRole("U1", "O2"));
```
```output
admin admin
```

#### Code After
```js run
const cache = new Map();
const roles = { O1: "admin", O2: "viewer" };
const key = (user, org) => JSON.stringify([user, org]);
function loadRole(user, org) {
  const id = key(user, org);
  if (!cache.has(id)) cache.set(id, roles[org]);
  return cache.get(id);
}
console.log(loadRole("U1", "O1"), loadRole("U1", "O2"));
```
```output
admin viewer
```

#### Trade-off
Cache có nhiều mục hơn theo số membership. Key đủ chiều xử lý đổi tenant, còn freshness cần cơ chế riêng.

#### Prevention
Test chuyển tenant theo cả hai thứ tự và test thu hồi grant khi cache còn nóng.

#### Interview Answer
Tôi sẽ kiểm key của danh sách quyền. Nếu key chỉ có user, lần chuyển tenant vẫn đụng dữ liệu cũ. Tôi thêm tenant vào key và kiểm riêng invalidation khi quyền thay đổi.

### Case: Tài liệu đổi phòng ban giữa lúc kiểm quyền và lúc ghi
> group: data-consistency | tech: rbac | priority: P1 | project: -

#### Scenario
Case minh họa: Actor được sửa tài liệu tại Sales. Khi request đang xử lý, tác vụ quản trị chuyển tài liệu sang Finance. Repository dùng phiên bản tăng mỗi khi tài liệu đổi scope.

#### Symptom
Test interleaving xác nhận thao tác ghi vẫn thành công sau khi tài liệu rời khỏi phạm vi được cấp.

#### Root Cause
Service kiểm quyền trên snapshot, còn repository cập nhật mà không đối chiếu phiên bản đã được kiểm.

#### Reproduction
Chạy từng block. Fixture authorize ở version 1, mô phỏng chuyển phòng lên version 2 rồi mới gọi repository.

#### Debugging
So version lúc authorize với version lúc ghi. Kiểm repository có đưa điều kiện version vào cùng thao tác cập nhật hay không.

#### Tools
Fixture xen kẽ hai thao tác và integration test dùng hai kết nối trong database kiểm thử.

#### Solution
Giữ điều kiện phiên bản trong cập nhật. Fixture có một tài liệu đã định danh. Repository thật dùng điều kiện ID, tenant và phiên bản trong cùng câu lệnh rồi kiểm số dòng cập nhật.

#### Code Before
```js run
const document = { department: "sales", version: 1, title: "Old" };
function updateTitle(title, expectedVersion) {
  document.title = title;
  document.version++;
  return true;
}
const authorizedVersion = document.department === "sales" ? document.version : null;
document.department = "finance";
document.version++;
console.log(updateTitle("New", authorizedVersion), document.title);
```
```output
true New
```

#### Code After
```js run
const document = { department: "sales", version: 1, title: "Old" };
function updateTitle(title, expectedVersion) {
  if (document.version !== expectedVersion) return false;
  document.title = title;
  document.version++;
  return true;
}
const authorizedVersion = document.department === "sales" ? document.version : null;
document.department = "finance";
document.version++;
console.log(updateTitle("New", authorizedVersion), document.title);
```
```output
false Old
```

#### Trade-off
Kiểm version có thể từ chối cả thay đổi đồng thời vô hại. Khi retry, đọc lại dữ liệu và chạy lại policy. Nếu grants hoặc membership đổi trong bảng riêng, cần bảo vệ thêm trạng thái quyền tương ứng.

#### Prevention
Test cả đường ghi thành công và đường đổi scope trước khi ghi. Quy định mọi thao tác đổi scope phải tăng version.

#### Interview Answer
Tôi sẽ so scope ở lúc kiểm với scope ở lúc ghi. Nếu tài liệu đã chuyển phòng, repository phải từ chối snapshot cũ. Nếu tự thử lại, tôi sẽ nạp dữ liệu mới và kiểm quyền lại từ đầu.

### Case: Quyền quản lý thành viên cấp được role ngoài phạm vi ủy quyền
> group: security | tech: rbac | priority: P1 | project: -

#### Scenario
Case minh họa: Điều phối viên được cấp role viewer cho cùng department. Bài test policy kiểm thêm trường hợp role đích là org-admin.

#### Symptom
Evaluator cho phép cả viewer và org-admin trong fixture cùng department.

#### Root Cause
Kiểm tra action và scope nhưng bỏ allowlist role mà actor được cấp.

#### Reproduction
Chạy hai block với actor và phòng cố định. So hai kết quả theo role đích.

#### Debugging
Lần vết từng điều kiện ủy quyền và đối chiếu ma trận role đích được phép.

#### Tools
Policy unit test và audit trail thay đổi quyền được lập chỉ mục theo action.

#### Solution
Thêm điều kiện về role đích vào cùng phép kiểm ủy quyền.

#### Code Before
```js run
const actor = { canAssign: true, department: "sales", allowedRoles: ["viewer"] };
function mayAssign(role, department) {
  return actor.canAssign && actor.department === department;
}
console.log(mayAssign("viewer", "sales"), mayAssign("org-admin", "sales"));
```
```output
true true
```

#### Code After
```js run
const actor = { canAssign: true, department: "sales", allowedRoles: ["viewer"] };
function mayAssign(role, department) {
  return actor.canAssign && actor.department === department && actor.allowedRoles.includes(role);
}
console.log(mayAssign("viewer", "sales"), mayAssign("org-admin", "sales"));
```
```output
true false
```

#### Trade-off
Allowlist tường minh dễ audit, nhưng khi thêm role mới cần cập nhật và review rule cấp quyền.

#### Prevention
Kiểm mỗi role đích, tenant khác và thay đổi định nghĩa role có ảnh hưởng đến delegation.

#### Interview Answer
Có quyền quản lý thành viên chưa đủ để cấp mọi role. Tôi sẽ kiểm thêm role đích trong danh sách được cấp và giới hạn đúng scope. Sau đó tôi test cả viewer lẫn org-admin.

## cv-mapping

| Skill | CV Section | Project | Evidence | Evidence Level | Interview Application |
|---|---|---|---|---|---|
| Role, Department, Project-level Permission | Experience | DNA Explorer, Attainia | Thêm role-based permissions cho feedback workflow ở DNA Explorer. Làm role setup, department restrictions và per-project permissions ở Attainia. | Có minh chứng dự án | Trình bày đúng tính năng và phần việc. Kiến thức bổ trợ phỏng vấn về policy gộp quyền, grant có scope, thứ tự lọc và phân trang, cache và thu hồi. |

## english

### EN: What does a project role allow a user to do?
**VI:** Role của project cho phép người dùng làm gì?
**Answer:** It gives the user a set of permissions in that project. For example, an editor can update documents in the assigned project.
**Answer VI:** Nó cấp cho người dùng một tập quyền trong project đó. Ví dụ editor có thể cập nhật tài liệu trong project được gán.
**Vocabulary:** assigned /əˈsaɪnd/ được gán; update /ʌpˈdeɪt/ cập nhật
**Grammar:** `Give someone something` diễn tả việc cấp một thứ cho ai.

### EN: How do you check a department restriction?
**VI:** Bạn kiểm giới hạn theo phòng ban như thế nào?
**Answer:** I would load the document's department from the server. Then I would check whether the user's grant covers that department.
**Answer VI:** Tôi sẽ lấy department của tài liệu từ server. Sau đó tôi kiểm grant của người dùng có bao phủ phòng đó hay không.
**Vocabulary:** restriction /rɪˈstrɪkʃən/ giới hạn; cover /ˈkʌvɚ/ bao phủ
**Grammar:** `Then` nối hành động tiếp theo trong trình tự.

### EN: What should happen if no permission rule matches?
**VI:** Điều gì xảy ra nếu không rule cấp quyền nào khớp?
**Answer:** The policy should deny the action by default. The server can log a reason code for review.
**Answer VI:** Policy mặc định từ chối thao tác. Server có thể ghi mã lý do để đối soát.
**Vocabulary:** deny /dɪˈnaɪ/ từ chối; review /rɪˈvju/ đối soát
**Grammar:** `Should + động từ` diễn tả hành vi được kỳ vọng.

### EN: Why should you filter a list before reading a page?
**VI:** Vì sao cần lọc quyền trước khi lấy một trang?
**Answer:** Each page should contain records the user can read. I would use the same filter for the page and the total count.
**Answer VI:** Mỗi trang nên chứa các bản ghi người dùng được đọc. Tôi sẽ dùng cùng bộ lọc cho trang và tổng số.
**Vocabulary:** filter /ˈfɪltɚ/ lọc; count /kaʊnt/ số lượng
**Grammar:** `The same ... for ... and ...` diễn tả hai nơi dùng chung một điều kiện.

### EN: What belongs in a cache key for tenant role grants?
**VI:** Cache key cho role grants theo tenant cần gì?
**Answer:** It should include the user and tenant. A permission version can help the server detect old data.
**Answer VI:** Key nên chứa user và tenant. Phiên bản quyền có thể giúp server nhận ra dữ liệu cũ.
**Vocabulary:** tenant /ˈtɛnənt/ tenant; version /ˈvɝʒən/ phiên bản
**Grammar:** `Help + người/vật + động từ nguyên mẫu` chỉ việc hỗ trợ thực hiện tác vụ.

### EN: Who can grant a role to another user?
**VI:** Ai có thể cấp role cho người dùng khác?
**Answer:** The actor needs permission to assign roles in that scope. The policy also checks which role the actor can assign.
**Answer VI:** Actor cần quyền cấp role trong phạm vi đó. Policy cũng kiểm actor có thể cấp role nào.
**Vocabulary:** assign /əˈsaɪn/ gán; scope /skoʊp/ phạm vi
**Grammar:** `Which + danh từ + chủ ngữ + động từ` tạo câu hỏi gián tiếp sau `checks`.

## quick-review

### Key concepts

- Role gom permission. Grant gắn role với scope. Membership tạo ngữ cảnh organization trước khi xét quyền department hoặc project.
- Quyết định quyền đọc principal và resource từ nguồn server tin cậy. Có thể thêm điều kiện theo trạng thái hoặc quan hệ nghiệp vụ.

### Mechanisms

- Kiểm tenant và membership → chọn grant đúng scope → kiểm action → áp deny hoặc constraints → thực thi có điều kiện.
- Lọc trước count và pagination. Khi ghi, giữ scope đến lúc commit. Cấp quyền cần kiểm role đích và ghi audit.

### Common mistakes

- Lấy scope từ grant này và action từ grant khác. Tin cache chỉ có user hoặc dùng quyền frontend để quyết định ở API.
- Cho tenant admin áp quyền toàn cục. Để grant cũ tiếp tục được dùng vượt thời gian thu hồi đã cam kết.

### Production solutions

- Lập ma trận user × action × resource cho detail, list, export và write. Kiểm chuyển tenant và rút quyền khi cache đang nóng.
- Log mã rule và kết quả ở mức cần thiết. Ghi audit ai thay grant, thay gì, ở scope nào, vào lúc nào.

### Interview keywords

- Scoped grant, membership, least privilege, default deny, deny-overrides, delegation, policy version.

### Câu hỏi đào sâu

- Khi một tài liệu đổi department giữa lúc đọc quyền và ghi, tầng nào giữ điều kiện đúng tới thời điểm commit?
- Nếu hỗ trợ người dùng cùng lúc ở nhiều organization, test nào phát hiện quyền bị ghép từ tenant khác?
