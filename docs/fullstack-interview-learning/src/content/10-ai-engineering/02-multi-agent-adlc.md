Khi nào chia việc cho nhiều agent giúp tiến nhanh, và khi nào hai bản vá riêng lại làm hỏng cùng một luồng? Bài này giải thích cách đưa agent vào SDLC, lập quan hệ phụ thuộc và nhận kết quả qua từng chặng. Điểm liên hệ CV là thiết kế ADLC với vai trò, rules, memory, quyền công cụ và cổng duyệt riêng cho từng chặng.

## objectives

- Phân biệt được vòng đời sản phẩm phần mềm với vòng đời một lượt thực thi của agent.
- Vẽ được đồ thị phụ thuộc cho một thay đổi frontend và backend.
- Xác định được khi nào chia song song, khi nào cần chốt hợp đồng trước hoặc giao cho một agent.
- Thiết kế được handoff có đầu vào, artifact đầu ra, revision và điều kiện chấp nhận.
- Giải thích được cách xử lý tác vụ lỗi, kết quả đến muộn và thay đổi base trong lúc tích hợp.

## vocabulary

| Technical Term | American IPA | Nghĩa tiếng Việt | Ý nghĩa kỹ thuật |
|---|---|---|---|
| lifecycle | /ˈlaɪfˌsaɪkəl/ | vòng đời | Các trạng thái và chuyển tiếp của công việc |
| orchestration | /ˌɔrkəˈstreɪʃən/ | điều phối | Chọn việc sẵn sàng, quản lý lượt chạy và nhận kết quả |
| handoff | /ˈhændˌɔf/ | bàn giao | Chuyển đầu ra đã xác định cho bước tiếp theo |
| artifact | /ˈɑrtəˌfækt/ | sản phẩm bàn giao | Spec, patch, log hoặc báo cáo có thể tra lại |
| dependency | /dɪˈpɛndənsi/ | phụ thuộc | Đầu ra cần có trước để một việc bắt đầu đúng |
| worktree | /ˈwɝkˌtri/ | cây làm việc | Checkout riêng có thể dùng để cô lập file đang sửa |
| baseline | /ˈbeɪsˌlaɪn/ | mốc gốc | Phiên bản dùng làm điểm xuất phát để đọc và kiểm thay đổi |
| retry | /ˌriˈtraɪ/ | thử lại | Tạo lượt thực thi mới sau lỗi có thể phục hồi |
| idempotency | /ˌaɪdəmˈpoʊtənsi/ | tính lũy đẳng | Lặp cùng thao tác hợp lệ giữ nguyên hiệu lực quan sát được |
| integration | /ˌɪntəˈɡreɪʃən/ | tích hợp | Ghép các thay đổi và kiểm hành vi trên tổ hợp cuối |

## fundamentals

### WHAT: SDLC và ADLC ở hai mức

SDLC (software development lifecycle) mô tả công việc để xây dựng và duy trì phần mềm, từ yêu cầu, thiết kế, triển khai code và kiểm thử đến phát hành, vận hành và bảo trì. Các hoạt động có thể lặp và chồng lấn theo cách team làm việc. Trong bài này, ADLC (agentic development lifecycle) là cách tổ chức các hoạt động đó có agent tham gia, với trách nhiệm và điều kiện chuyển bước rõ ràng.

Trong mô hình của CV, mỗi chặng từ requirements tới final review có một vai trò agent, rules, memory, quyền công cụ và cổng duyệt của con người. Một lượt chạy agent nằm trong một chặng. Lượt chạy có thể được xếp hàng, nhận đầu vào, thực hiện, bàn giao, lỗi hoặc bị hủy. Chặng có thể trải qua nhiều lượt thử trước khi đầu ra được nhận.

### WHY: Chia theo đầu ra có thể kiểm và quan hệ phụ thuộc

Ví dụ thêm trường `displayName` vào API và hiển thị ở UI. Hai nhánh có thể không đụng cùng file. Nếu backend coi trường này là nullable còn frontend coi là bắt buộc, cả hai có thể pass test riêng bằng hai bộ mock khác nhau. Chốt hợp đồng trước. Sau đó có thể giao UI và API song song nếu chúng đều dùng chung fixture. Khi tập hợp diff, chạy ca đi từ payload thật tới UI.

### HOW: Từ handoff đến tích hợp

- Chốt tiêu chí nghiệm thu. Giao từng vai trò một artifact cần bàn giao, ví dụ bản mô tả quy tắc fallback, diff adapter hoặc kết quả kiểm luồng có fixture cụ thể.
- Lập đồ thị dựa trên quan hệ tạo và dùng đầu ra. Một nút chỉ sẵn sàng khi mọi điều kiện đầu vào của nó đã được chấp nhận.
- Cấp checkout riêng cho các tác vụ ghi song song. Ghi base, file được sửa và phiên bản hợp đồng trong brief. Cô lập dữ liệu kiểm thử nếu các lượt chạy có thể tác động cùng tài nguyên.
- Khi nhận kết quả, xác thực danh tính task, lượt chạy và đầu vào đã dùng. Kiểm diff và phép kiểm của từng phần rồi chạy lại trên bản tích hợp. Người có thẩm quyền quyết định merge. Bài 10.3 giải thích bằng chứng và approval gate.

### Khi nào dùng, khi nào không

- Chia song song khi các phần có đầu ra độc lập, hợp đồng đã ổn định và chi phí tích hợp thấp hơn thời gian chờ tuần tự.
- Dùng các vai trò nối tiếp khi một bước cần artifact cụ thể của bước trước, như kiểm module sau khi có patch.
- Giao một agent cho thay đổi nhỏ xuyên hai tầng nếu một người có thể kiểm nhanh cả luồng. Mỗi handoff thêm công đọc và xác minh.

### Hiểu lầm thường gặp

- Hai worktree giảm ghi đè file đang làm. Xung đột hành vi ở giao diện giữa module vẫn có thể xuất hiện khi ghép.
- Phiên điều phối giao một phần việc cho subagent. Nguồn ngữ cảnh, quyền kế thừa và cách bàn giao tùy runtime. Brief cần chỉ rõ tài liệu và dữ kiện mà lượt chạy đó phải dùng.
- Worker báo xong là tín hiệu để bước thu nhận bắt đầu. Trạng thái được chấp nhận thuộc phía điều phối.

## internals

Xét thay đổi hiển thị tên trong danh sách. Mẫu dưới đây mô tả một nhóm tổ chức công việc theo từng artifact. Phần rules, memory và quyền chi tiết xem bài 10.3.

| Chặng | Đầu vào và vai trò | Artifact và điều kiện chuyển bước |
|---|---|---|
| Yêu cầu | Agent đọc luồng UI và API, gom trường hợp tên trống | Người duyệt xác nhận ý nghĩa của `null`, trường vắng và chuỗi rỗng |
| Thiết kế | Agent thiết kế interface, chỉ đọc repo và ghi bản thiết kế | Hợp đồng cùng fixture được duyệt và có phiên bản |
| Implement | Hai lượt agent nhận cùng mốc và fixture, ghi từng vùng đã giao | Hai diff được kiểm phạm vi, mỗi diff có kết quả test liên quan |
| Kiểm tích hợp | Agent chạy luồng trên bản ghép, dùng dữ liệu test | Output xác nhận tên có giá trị, `null`, chuỗi rỗng và payload cũ |
| Final review | Reviewer kiểm artifact, diff ghép và thay đổi từ base | Người có thẩm quyền quyết định nhận hoặc trả về bước sửa |

Một bộ điều phối có thể lưu `taskId`, `attemptId`, `baseRevision`, phiên bản input và trạng thái. Khi chạy lại, tạo attempt mới. Nếu kết quả của attempt cũ đến sau, giữ để truy vết và chỉ nhận kết quả còn hợp lệ. Với hai callback cạnh tranh, kiểm và cập nhật trạng thái phải nguyên tử tại nơi lưu chung. Khi base đổi, áp patch lên base đã chọn, giải quyết xung đột rồi kiểm lại tổ hợp. Test pass ở base cũ chỉ nói về lần kiểm cũ.

Phân biệt retry lỗi tạm thời với lỗi hợp đồng. Nếu runner chưa khởi động được, thử lại trong giới hạn hợp lý trên cùng đầu vào. Nếu fixture cho thấy hai API khác nghĩa, quay về chặng thiết kế. Khi callback lặp, dùng khóa nhận kết quả hoặc ràng buộc duy nhất phù hợp để tránh ghi nhận hai lần. Nếu thao tác bàn giao có side effect bên ngoài, thiết kế cơ chế lũy đẳng cho side effect đó, hoặc có cách đối soát trước khi chạy lại.

### Mô hình đơn giản hóa và implementation thực tế

Đồ thị có hướng không chu trình (DAG) bên dưới biểu diễn một đợt triển khai đã chốt yêu cầu. Trong mô hình này, nếu phản hồi làm thay đổi đầu vào đã chốt, tạo revision mới và chạy lại các nút phụ thuộc. ADLC ở đây là thiết kế quy trình của team. Runtime thực tế có thể dùng phiên riêng, subagent hoặc hàng đợi. Các trạng thái và tên artifact trong bài là mô hình dùng để trao đổi, còn cơ chế lưu và phân quyền cần xác định theo hệ thống của team.

## workflow

```graph
title: Hai nhánh dùng chung hợp đồng tên hiển thị
row: spec[Hợp đồng đã duyệt]
row: api[Patch API] | ui[Patch UI]
row: test[Kiểm bản tích hợp]
row: review[Người duyệt merge]
spec -> api: fixture payload
spec -> ui: cùng fixture
api -> test: diff backend
ui -> test: diff frontend
test -> review: kết quả trên bản ghép
```

Đọc mũi tên như điều kiện sẵn sàng. Hai patch bắt đầu sau khi thống nhất hợp đồng, rồi gặp nhau ở phép kiểm bản ghép. Nếu backend phát hiện dữ liệu cũ có trường hợp chưa định nghĩa, tạm dừng phần phụ thuộc vào trường đó và chốt revision hợp đồng mới. Khi tiếp tục, cả hai nhánh phải lấy cùng revision mới.

## code

### Ví dụ 1: Tìm các việc đã đủ đầu vào

Mô hình điều phối ở đây dùng tập các task đã được nhận. Danh sách `accepted` do bên điều phối cập nhật sau kiểm tra.

```js run
const tasks = [
  { id: "contract", needs: [] },
  { id: "api", needs: ["contract"] },
  { id: "ui", needs: ["contract"] },
  { id: "integration", needs: ["api", "ui"] },
];

function ready(accepted) {
  return tasks.filter(({ id, needs }) =>
    !accepted.has(id) && needs.every((need) => accepted.has(need))
  ).map(({ id }) => id).join(", ");
}

console.log(ready(new Set()));
console.log(ready(new Set(["contract"])));
console.log(ready(new Set(["contract", "api", "ui"])));
```
```output
contract
api, ui
integration
```

Đầu tiên chỉ hợp đồng đủ điều kiện. Khi chấp nhận hợp đồng, hai task sẵn sàng cùng lúc. Sau khi nhận cả hai, bước tích hợp mới mở. Ví dụ tính trạng thái sẵn sàng trên một snapshot và giả sử chưa có task nào đang chạy.

**Lỗi thường gặp** Gọi hàm tính việc sẵn sàng nhiều lần rồi mỗi lần đều phát cùng một task vì chưa lấy quyền xử lý task.

**Ứng dụng production** Thêm bước claim nguyên tử trước dispatch. Có giới hạn song song để tránh các lượt chờ vì tranh tài nguyên hoặc quota.

### Ví dụ 2: Đọc kết quả chưa đồng nghĩa nhận vào bản tích hợp

Adapter bàn giao cần xác định đúng task, đúng lượt đang chạy và đúng base. Dùng mô hình chỉ đọc để phân loại một kết quả.

```js run
const lease = { taskId: "ui", attemptId: 2, base: "b8" };
function classify(result) {
  if (result.taskId !== lease.taskId) return "wrong-task";
  if (result.attemptId !== lease.attemptId) return "old-attempt";
  if (result.base !== lease.base) return "wrong-base";
  return "ready-for-review";
}

console.log(classify({ taskId: "ui", attemptId: 1, base: "b8" }));
console.log(classify({ taskId: "ui", attemptId: 2, base: "b7" }));
console.log(classify({ taskId: "ui", attemptId: 2, base: "b8" }));
```
```output
old-attempt
wrong-base
ready-for-review
```

Kiểm định danh trước khi đọc diff giúp tránh review nhầm bản. Hai phản hồi đầu cần truy vết riêng. Phản hồi cuối khớp lượt chạy nên được chuyển cho reviewer để kiểm nội dung.

**Lỗi thường gặp** Dùng tên file `patch.diff` làm định danh, dù nhiều lần chạy có thể tạo file cùng tên.

**Ứng dụng production** Tách thư mục artifact theo task và attempt, lưu tham chiếu immutable khi nhận bàn giao.

### Ví dụ 3: Kiểm cùng fixture tại đường nối API và UI

API mở rộng payload bằng trường nullable. UI cần đọc được payload cũ và mới trên đường gọi thật của ví dụ.

```js run
const toPayload = (row) => ({ id: row.id, displayName: row.fullName ?? null });
const label = (payload) => payload.displayName ?? payload.id;

const old = { id: "A7" };
const current = toPayload({ id: "B2", fullName: "Lee" });
const missing = toPayload({ id: "C3", fullName: null });
const empty = toPayload({ id: "D4", fullName: "" });
for (const payload of [old, current, missing, empty]) {
  const name = label(payload);
  console.log(name === "" ? '(empty string)' : name);
}
```
```output
A7
Lee
C3
(empty string)
```

Ba payload mới đi qua cùng adapter API, sau đó UI áp quy tắc fallback. Payload cũ giữ ca tương thích. Ở ví dụ này, chuỗi rỗng vẫn là chuỗi hợp lệ vì hợp đồng chỉ fallback cho `null` hoặc trường vắng.

**Lỗi thường gặp** UI sử dụng mock có tên hợp lệ ở mọi ca, nên tình huống API trả `null` chỉ lộ sau khi ghép.

**Ứng dụng production** Dùng contract fixture được duyệt và kiểm ít nhất một đường đi qua adapter thật của cả hai phần.

## comparison

| Cách triển khai | Ưu điểm | Nhược điểm | Khi dùng |
|---|---|---|---|
| Một agent trong một checkout | Ít bàn giao, dễ theo đường sửa xuyên tầng | Mọi phần chung ngân sách và thời gian của phiên | Bản vá hẹp, nhiều thao tác phụ thuộc trực tiếp |
| Nhiều agent nối tiếp | Mỗi vai trò nhận đầu ra xác định, dễ chặn bước sau nếu đầu vào sai | Thêm thời gian chờ, có thể phải nạp lại ngữ cảnh | Thiết kế hợp đồng rồi mới sửa phần phụ thuộc |
| Nhiều agent song song | Các lát độc lập có thể hoàn tất đồng thời | Cần cô lập checkout, điều phối tài nguyên và kiểm bản ghép | API và UI dựa trên hợp đồng đã duyệt |
| Agent đọc độc lập để phản biện | Thêm góc đọc mà không tranh file ghi | Có thể trùng lỗi suy luận, reviewer vẫn cần kiểm thử | Diff có nguy cơ bỏ sót caller hoặc cạnh tương thích |

## questions

### Q: SDLC là gì?
> type: fundamental | difficulty: junior | priority: P0 | skills: adlc | project: -

**Ngắn:** SDLC là vòng đời phát triển phần mềm. Nó bao gồm hiểu yêu cầu, thiết kế, xây dựng, kiểm tra rồi đưa vào sử dụng và bảo trì. Team có thể lặp lại các bước khi nhận phản hồi.

**Sâu:** Sơ đồ theo chặng giúp xác định đầu ra và người chịu trách nhiệm qua từng hoạt động. **Bẫy follow-up.** SDLC không mặc định là Waterfall. Một nhóm có thể lặp từng lát giá trị qua nhiều hoạt động trong một vòng ngắn.

### Q: ADLC là gì?
> type: fundamental | difficulty: middle | priority: P0 | skills: adlc | project: -

**Ngắn:** Tôi dùng ADLC để tổ chức SDLC có agent tham gia. Từ yêu cầu đến final review, mỗi chặng có vai trò, rules, memory, quyền công cụ và điểm duyệt của con người.

**Sâu:** Khi kể kinh nghiệm CV, có thể mô tả phần giao code cho agent và tự đọc từng diff. Nếu minh họa thiết kế cho một task mới, nêu artifact mà từng bước giao tiếp với bước sau. **Bẫy follow-up.** Tên ADLC không xác định một bộ chặng chuẩn cho mọi team.

### Q: Multi-agent workflow là gì?
> type: fundamental | difficulty: junior | priority: P0 | skills: multi-agent | project: -

**Ngắn:** Đó là cách chia một công việc cho nhiều agent và điều phối kết quả của họ. Ví dụ, một lượt chuẩn bị contract, hai lượt thực hiện UI và API, rồi một lượt kiểm bản đã ghép.

**Sâu:** Quan hệ phụ thuộc quyết định lượt nào có thể chạy đồng thời. Mỗi lần giao cần đầu vào rõ và một thứ có thể kiểm khi trả về. **Bẫy follow-up.** Nhiều agent vẫn có thể chạy nối tiếp nếu phải chờ dữ liệu của nhau.

### Q: Subagent là gì?
> type: fundamental | difficulty: middle | priority: P0 | skills: multi-agent | project: -

**Ngắn:** Subagent là agent mà phiên điều phối giao một phần việc cụ thể. Ví dụ, nó có thể rà caller của endpoint rồi trả đường dẫn và ghi chú để phiên chính dùng tiếp.

**Sâu:** Runtime có thể khởi tạo ngữ cảnh riêng hoặc cấp một phần thông tin của phiên cha. Kiểm cách đó hoạt động trước khi kỳ vọng subagent đã thấy quyết định cũ. **Bẫy follow-up.** Quyền và file thấy được cũng tùy cấu hình thực thi.

### Q: Khi nào bạn cho hai agent chạy song song?
> type: practical | difficulty: middle | priority: P0 | skills: multi-agent | project: -

**Ngắn:** Tôi sẽ chạy song song khi hai việc đã đủ đầu vào và có vùng ghi độc lập. Với UI và API, tôi chốt contract trước rồi cho cả hai dùng cùng fixture.

**Sâu:** Rà cả file chung như schema, lockfile và trạng thái ngoài checkout như test DB. Nếu việc B cần một artifact thực sự từ A, đặt cạnh phụ thuộc để B chờ. **Bẫy follow-up.** Việc dùng chung DB có thể gây tranh dữ liệu dù hai diff không chạm cùng file.

### Q: Một handoff giữa hai chặng cần những gì?
> type: practical | difficulty: middle | priority: P0 | skills: adlc | project: -

**Ngắn:** Tôi muốn có mục tiêu, phiên bản input, link đến artifact và điều kiện nhận. Ví dụ patch UI cần ghi nó làm theo contract nào và test bằng payload nào.

**Sâu:** Tách quyết định đã duyệt khỏi câu hỏi còn mở. Gắn attempt để biết kết quả đến từ lần chạy nào. **Bẫy follow-up.** Tên artifact giống nhau qua hai lần chạy nên cần thêm revision hoặc định danh bất biến.

### Q: Một lượt agent có thể kết thúc ở những trạng thái nào?
> type: mechanism | difficulty: middle | priority: P0 | skills: multi-agent, adlc | project: -

**Ngắn:** Trong bộ điều phối giả định, tôi phân biệt đã bàn giao kết quả, thất bại, bị hủy và bị chặn. Sau khi nhận artifact, reviewer mới quyết định chấp nhận hay trả lại.

**Sâu:** Hết thời gian có thể xảy ra sau khi worker đã sinh diff nhưng trước khi gửi kết quả. Giữ artifact theo attempt để điều tra và chạy tiếp theo chính sách của team. **Bẫy follow-up.** Timeout ở phía chờ chưa chứng minh tiến trình worker đã dừng.

### Q: Hai patch merge sạch nhưng UI gặp lỗi khi API trả null, bạn tìm gì?
> type: production | difficulty: middle | priority: P0 | skills: multi-agent | project: -

**Ngắn:** Tôi sẽ so payload thật với fixture mà UI dùng. Nếu API trả `null` mà UI chỉ thử chuỗi, hai bên đang kiểm hai hợp đồng khác nhau dù Git ghép được.

**Sâu:** Đưa payload qua đường ghép hai adapter và xác nhận cả contract cũ. Git xem thay đổi văn bản, còn test tích hợp kiểm hành vi. **Bẫy follow-up.** Nếu field đổi nghĩa giữa hai revision, cập nhật fixture cùng hợp đồng trước khi giao sửa tiếp.

### Q: Worker cũ trả kết quả sau khi retry đã hoàn thành thì xử lý thế nào?
> type: follow-up | difficulty: senior | priority: P0 | skills: multi-agent | project: -

**Ngắn:** Tôi sẽ ghi nhận kết quả cũ để truy vết và chỉ cho attempt còn hiệu lực chuyển trạng thái task. Cả hai callback có thể đến gần nhau nên thao tác kiểm rồi cập nhật phải nguyên tử.

**Sâu:** Chuyển trạng thái có điều kiện theo task, attempt và trạng thái hiện tại, rồi đối soát side effect nếu có. **Bẫy follow-up.** Nếu callback gửi lặp cùng attempt hợp lệ, khóa lũy đẳng vẫn cần để tránh áp patch hai lần.

### Q: Khi nào một workflow nhiều agent trở thành gánh nặng?
> type: production | difficulty: middle | priority: P0 | skills: multi-agent, adlc | project: -

**Ngắn:** Nếu phần lớn thời gian dùng để đọc brief, chờ nhau và ghép diff, tôi sẽ gom các việc phụ thuộc chặt lại. Một thay đổi nhỏ xuyên UI và API có thể dễ kiểm hơn khi một lượt chịu trách nhiệm.

**Sâu:** So thời gian tới bản tích hợp đạt yêu cầu, gồm cả review, retry và rework. **Bẫy follow-up.** Số task hoàn tất song song chưa cho biết luồng giao hàng nhanh hơn nếu bước tích hợp là điểm nghẽn.

## cases

### Case: Bước tích hợp mở khi mới nhận một nửa thay đổi
> group: process | tech: multi-agent, adlc | priority: P0 | project: -

#### Scenario
Case minh họa: Bước ghép UI và API chờ hai artifact bắt buộc. Bộ điều phối dùng điều kiện chỉ cần một artifact sẵn sàng.

#### Symptom
Artifact API vừa được nhận, bước tích hợp đã chạy với UI ở base cũ.

#### Root Cause
Điều kiện dùng `some` cho một quan hệ cần đồng thời tất cả dependency.

#### Reproduction
Chạy từng block. Trước hết cung cấp tập chỉ có API, sau đó thêm UI. Output đúng phải chờ ở lượt đầu và mở ở lượt sau.

#### Debugging
In danh sách dependency chưa nhận ngay lúc dispatcher tính việc sẵn sàng. Đối chiếu với tên hai artifact bắt buộc.

#### Tools
Fixture trạng thái Node và log quyết định dispatch của bộ điều phối.

#### Solution
Kiểm mọi dependency bằng `every` trước khi đánh dấu bước ghép sẵn sàng.

#### Code Before
```js run
const needs = ["api", "ui"];
const canIntegrate = (accepted) => needs.some((id) => accepted.has(id));
console.log(canIntegrate(new Set(["api"])));
console.log(canIntegrate(new Set(["api", "ui"])));
```
```output
true
true
```

#### Code After
```js run
const needs = ["api", "ui"];
const canIntegrate = (accepted) => needs.every((id) => accepted.has(id));
console.log(canIntegrate(new Set(["api"])));
console.log(canIntegrate(new Set(["api", "ui"])));
```
```output
false
true
```

#### Trade-off
Bước ghép chờ nhánh chậm hơn vì hợp đồng yêu cầu cả hai. Nếu muốn xem trước từng phần, tạo một bước preview có đầu vào và trạng thái riêng.

#### Prevention
Kiểm tổ hợp thiếu từng artifact và tổ hợp đã có đủ.

#### Interview Answer
Tôi sẽ xem điều kiện readiness trước khi đọc log build. Ở đây thiếu UI mà bước ghép vẫn mở, vì dispatcher chấp nhận bất kỳ dependency nào. Tôi đổi điều kiện thành cần đủ hai rồi thử cả ca thiếu và ca đủ.

### Case: Kết quả trả muộn ghi đè bản vá của lượt retry
> group: race-condition | tech: multi-agent | priority: P0 | project: -

#### Scenario
Case minh họa: Lượt đầu timeout ở phía điều phối. Lượt hai tạo bản sửa mới. Worker của lượt đầu vẫn đang chạy và gửi kết quả sau lượt hai.

#### Symptom
Mục patch đang dùng đổi từ `patch-v2` về `patch-v1`.

#### Root Cause
Callback ghi đè artifact theo task mà bỏ qua attempt. Thứ tự đến quyết định giá trị cuối.

#### Reproduction
Chạy hai block với cùng thứ tự nhận, lượt hai trước rồi đến lượt một.

#### Debugging
So attempt trong payload callback với attempt đang hiệu lực tại thời điểm ghi.

#### Tools
Log điều phối gồm task, attempt và revision. Fixture dưới mô phỏng callback tuần tự của một task.

#### Solution
Chỉ lưu kết quả của attempt hiện hành. Trong hệ thống nhiều tiến trình, gộp điều kiện và cập nhật thành thao tác nguyên tử.

#### Code Before
```js run
const currentAttempt = 2;
let artifact;
function receive(result) {
  artifact = result.patch;
}
receive({ attempt: 2, patch: "patch-v2" });
receive({ attempt: 1, patch: "patch-v1" });
console.log(artifact);
```
```output
patch-v1
```

#### Code After
```js run
const currentAttempt = 2;
let artifact;
function receive(result) {
  if (result.attempt !== currentAttempt) return;
  artifact = result.patch;
}
receive({ attempt: 2, patch: "patch-v2" });
receive({ attempt: 1, patch: "patch-v1" });
console.log(artifact);
```
```output
patch-v2
```

#### Trade-off
Gắn attempt cần thêm metadata và chính sách lưu kết quả cũ. Khi muốn khôi phục patch cũ, đưa qua một lượt đánh giá mới.

#### Prevention
Kiểm callback sai thứ tự và kiểm việc hủy attempt khi lên lịch retry.

#### Interview Answer
Timeout ở dispatcher chưa chắc đã dừng worker. Tôi gắn kết quả với attempt, rồi chỉ cho attempt đang hiệu lực cập nhật artifact của task.

### Case: Hai diff không trùng file nhưng ghép xong mất tên hiển thị
> group: architecture | tech: multi-agent | priority: P0 | project: -

#### Scenario
Case minh họa: Hai agent dùng hai bản nháp khác nhau để thêm tên hiển thị. Backend phát trường `displayName`, frontend dùng `name`.

#### Symptom
UI hiển thị ID `A7` dù API có tên `Lee`.

#### Root Cause
Hai mock riêng khác tên field. Sau khi người duyệt chốt `displayName`, frontend vẫn dùng contract nháp.

#### Reproduction
Chạy block như phiên ghép tối thiểu. Gọi `label` trực tiếp với payload từ `toPayload`.

#### Debugging
Quan sát key trong payload và key được đọc ở UI. Kiểm revision hợp đồng ở cả hai brief.

#### Tools
Payload fixture, diff trên hai checkout và phép kiểm qua đường ghép.

#### Solution
Đọc `displayName` theo hợp đồng đã duyệt. Giữ fallback sang ID cho payload thiếu tên.

#### Code Before
```js run
const toPayload = (row) => ({ id: row.id, displayName: row.fullName });
const label = (payload) => payload.name ?? payload.id;
console.log(label(toPayload({ id: "A7", fullName: "Lee" })));
```
```output
A7
```

#### Code After
```js run
const toPayload = (row) => ({ id: row.id, displayName: row.fullName });
const label = (payload) => payload.displayName ?? payload.id;
console.log(label(toPayload({ id: "A7", fullName: "Lee" })));
```
```output
Lee
```

#### Trade-off
Contract chung giảm lệch giữa hai nhánh nhưng cần quản lý tương thích. Nếu `name` từng được phát hành, phải chốt cách đọc cả hai dạng trong thời gian chuyển đổi.

#### Prevention
Ghi revision contract trong từng brief, cập nhật mock từ contract đó và chạy fixture liên tầng.

#### Interview Answer
Tôi sẽ lấy payload thật sau khi ghép và so với mock của UI. Ở đây sai tên trường, nên fallback làm lỗi trông giống dữ liệu thiếu. Tôi sửa theo contract đã duyệt rồi test cả payload có tên và payload cũ.

### Case: Callback gửi lại tạo hai mục tích hợp cùng bản vá
> group: reliability | tech: multi-agent, adlc | priority: P0 | project: -

#### Scenario
Case minh họa: Worker gửi artifact, chưa nhận xác nhận nên gửi lại cùng event. Bộ thu chuyển cả hai bản nhận sang hàng đợi tích hợp.

#### Symptom
Hàng đợi có hai mục cùng yêu cầu áp `patch-ui`.

#### Root Cause
Bộ thu coi thông điệp nhận lần hai là công việc mới dù cùng mã bàn giao. Cả hai lượt đều tạo một mục.

#### Reproduction
Chạy từng block. Gọi handler hai lần với cùng event, để consumer lấy một mục, rồi gửi lại event. So nội dung và kích thước hàng đợi sau mỗi lần gửi lại.

#### Debugging
So ID event trong log nhận. Nếu giống nhau, kiểm cơ chế ghi hàng đợi có dùng khóa ổn định từ bên gửi hay không.

#### Tools
Log nhận callback và fixture mô phỏng hàng đợi trong bộ nhớ.

#### Solution
Ghi nhận ID event đã nhận vào tập riêng với hàng đợi. Cùng ID trỏ tới cùng artifact bất biến. Khi consumer lấy mục khỏi hàng đợi, dấu đã nhận vẫn còn để loại bỏ callback lặp.

#### Code Before
```js run
const queue = [];
function receive(event) {
  queue.push(event);
}
const event = { id: "ui-attempt-2", patch: "patch-ui" };
receive(event);
receive(event);
console.log(queue.map(({ patch }) => patch).join(", "));
queue.shift();
receive(event);
console.log(queue.length);
```
```output
patch-ui, patch-ui
2
```

#### Code After
```js run
const queue = [];
const received = new Set();
function receive(event) {
  if (received.has(event.id)) return;
  received.add(event.id);
  queue.push(event);
}
const event = { id: "ui-attempt-2", patch: "patch-ui" };
receive(event);
receive(event);
console.log(queue.map(({ patch }) => patch).join(", "));
queue.shift();
receive(event);
console.log(queue.length);
```
```output
patch-ui
0
```

#### Trade-off
Fixture giữ dấu nhận trong bộ nhớ nên mất dấu khi tiến trình khởi động lại. Hệ thống nhiều tiến trình cần ghi dấu nhận và mục hàng đợi cùng nhau một cách nguyên tử, với khóa bền vững. Consumer vẫn cần chống áp patch hai lần nếu hàng đợi giao lại.

#### Prevention
Thử gửi lại cùng event trước và sau khi consumer nhận việc. Kiểm side effect ở tầng thực sự áp bản vá.

#### Interview Answer
Tôi sẽ xem hai thông điệp có cùng ID bàn giao không. Nếu có, ghi hàng đợi theo khóa đó và thiết kế bước áp patch sao cho lần nhận lại không tạo thêm thay đổi.

## cv-mapping

| Skill | CV Section | Project | Evidence | Evidence Level | Interview Application |
|---|---|---|---|---|---|
| Multi-agent Workflows | Technical Skills + Engineering Productivity | Engineering Productivity | Mỗi chặng từ yêu cầu đến final review có vai trò agent riêng. Giao việc code và xem từng diff. | Có minh chứng dự án | Mô tả cách chia vai trò. Kiến thức bổ trợ phỏng vấn về DAG, attempt và ghép diff. |
| SDLC/ADLC | Engineering Productivity | Engineering Productivity | Chuyển SDLC thành ADLC với rules, memory, quyền công cụ và cổng duyệt của con người theo chặng. | Có minh chứng dự án | Nêu các thành phần của một chặng và vai trò của người duyệt. |

## english

### EN: What is an agentic development lifecycle?

**VI:** Vòng đời phát triển có agent là gì?

**Answer:** It is a way to use agents in software development. Each stage can have a role, rules, memory, tool access, and a human approval step.

**Answer VI:** Đây là cách dùng agent trong phát triển phần mềm. Mỗi chặng có thể có vai trò, quy tắc, memory, quyền dùng công cụ và bước duyệt của con người.

**Vocabulary:** lifecycle /ˈlaɪfˌsaɪkəl/ vòng đời, stage /steɪdʒ/ chặng

**Grammar:** `A way to + động từ` mô tả một cách để làm việc gì.

### EN: When can two agent tasks run in parallel?

**VI:** Khi nào hai task của agent có thể chạy song song?

**Answer:** They can run in parallel when both tasks have their inputs ready. I would give them separate places to edit and a common contract to follow.

**Answer VI:** Chúng có thể chạy song song khi cả hai đã có đủ đầu vào. Tôi sẽ cấp vùng sửa riêng và một hợp đồng dùng chung.

**Vocabulary:** parallel /ˈpærəˌlɛl/ song song, separate /ˈsɛpərət/ riêng

**Grammar:** `When + mệnh đề` nêu điều kiện cho khả năng chạy song song.

### EN: What do you include in a handoff?

**VI:** Bạn đưa gì vào một bản bàn giao?

**Answer:** I would include the task, the starting revision, and the expected output. I would also link to the checks the next person can repeat.

**Answer VI:** Tôi sẽ ghi công việc, revision gốc và đầu ra mong đợi. Tôi cũng sẽ dẫn tới các phép kiểm người tiếp theo có thể lặp lại.

**Vocabulary:** revision /rɪˈvɪʒən/ phiên bản, repeat /rɪˈpit/ lặp lại

**Grammar:** `The next person can repeat` bổ nghĩa cho `the checks`.

### EN: Why can two passing patches fail after integration?

**VI:** Vì sao hai patch đều pass mà bản tích hợp lại lỗi?

**Answer:** The two patches may use different assumptions. I would test the real API response with the real UI to check their shared contract.

**Answer VI:** Hai patch có thể dùng hai giả định khác nhau. Tôi sẽ kiểm response thật của API với UI thật để xác nhận hợp đồng dùng chung.

**Vocabulary:** assumption /əˈsʌmpʃən/ giả định, response /rɪˈspɑns/ phản hồi

**Grammar:** `May + động từ` diễn tả một khả năng.

### EN: How would you handle a late result after a retry?

**VI:** Bạn xử lý kết quả đến muộn sau lần thử lại thế nào?

**Answer:** I would check the attempt ID before I accept the result. Only the active attempt can update the task.

**Answer VI:** Tôi sẽ kiểm ID của lượt chạy trước khi nhận kết quả. Chỉ lượt còn hiệu lực mới được cập nhật task.

**Vocabulary:** attempt /əˈtɛmpt/ lượt thử, active /ˈæktɪv/ đang có hiệu lực

**Grammar:** `Only` đứng trước chủ ngữ để giới hạn đối tượng được cập nhật.

### EN: Who decides whether to merge the combined changes?

**VI:** Ai quyết định có merge bản ghép hay không?

**Answer:** An authorized person makes that decision. The person can review the combined diff and the checks for that revision.

**Answer VI:** Người có thẩm quyền đưa ra quyết định đó. Người này có thể xem diff đã ghép và các phép kiểm cho revision đó.

**Vocabulary:** authorized /ˈɔθəˌraɪzd/ có thẩm quyền, combined /kəmˈbaɪnd/ đã ghép

**Grammar:** `That revision` trỏ tới phiên bản đang được xét.

## quick-review

### Key concepts

- SDLC bao quát công việc phát triển và duy trì sản phẩm. ADLC trong bài bổ sung vai trò agent, rules, memory, quyền công cụ và cổng duyệt theo từng chặng.
- Vòng đời một lượt thực thi gồm giao việc, chạy, bàn giao hoặc thất bại. Bộ điều phối quyết định artifact nào được nhận.

### Mechanisms

- Vẽ cạnh từ nơi tạo artifact đến nơi dùng. Chỉ dispatch khi đủ đầu vào và đã claim lượt chạy.
- So task, attempt và base khi nhận kết quả. Tính lại trên revision mới khi một đầu vào làm thay đổi giả định.

### Common mistakes

- Chia theo danh sách file và bỏ qua hợp đồng dữ liệu dùng chung.
- Để callback đến sau ghi đè artifact của lượt đang hiệu lực.
- Lấy thành công của từng diff làm kết quả kiểm bản ghép.

### Production solutions

- Dùng cùng contract fixture cho UI và API. Test cả payload cũ lẫn payload mới ở đường liên tầng.
- Cô lập vùng ghi và tài nguyên test. Gắn khóa bàn giao bất biến để xử lý callback lặp.
- Để người chịu trách nhiệm đọc diff ghép và quyết định merge sau khi có bằng chứng tại revision đích.

### Interview keywords

- DAG, dependency, handoff, artifact, worktree, attempt ID, idempotency, combined diff.

### Câu hỏi đào sâu

- Nếu task cần dữ liệu từ một nhánh vẫn đang chạy, phần nào có thể làm trước bằng hợp đồng đã duyệt?
- Khi timeout xảy ra giữa lúc áp patch và xác nhận receipt, làm sao biết có cần chạy lại thao tác áp patch?
