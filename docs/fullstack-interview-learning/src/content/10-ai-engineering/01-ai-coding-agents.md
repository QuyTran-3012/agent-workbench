Khi dùng Claude Code hoặc Codex, bạn giao một thay đổi trong repo thế nào để nhận được bản vá có thể kiểm tra? Bài này đi từ yêu cầu, cách agent lấy ngữ cảnh và gọi công cụ đến lúc đóng gói một quy trình thành skill. Bạn có thể liên hệ với việc viết skill cho hai công cụ được ghi trong CV.

## objectives

- Mô tả được vòng lặp đọc repo, đề xuất thao tác, nhận kết quả và điều chỉnh của coding agent.
- Viết được brief có phạm vi file, hành vi cần giữ, dữ liệu kiểm thử và điều kiện bàn giao.
- Chẩn đoán được một kết quả sai do sai thư mục, thiếu file tham chiếu hoặc thiếu dữ liệu trong context window.
- Thiết kế được skill có điều kiện kích hoạt, đầu vào, đầu ra và một fixture kiểm tra.
- So sánh được Claude Code và Codex trên cùng một task và cùng tiêu chí nghiệm thu.

## vocabulary

| Technical Term | American IPA | Nghĩa tiếng Việt | Ý nghĩa kỹ thuật |
|---|---|---|---|
| coding agent | /ˈkoʊdɪŋ ˈeɪdʒənt/ | tác nhân lập trình | Dùng model và công cụ để thực hiện thay đổi qua nhiều bước |
| tool call | /ˈtul ˌkɔl/ | lượt gọi công cụ | Yêu cầu có cấu trúc để môi trường thực hiện một thao tác |
| context window | /ˈkɑntɛkst ˌwɪndoʊ/ | cửa sổ ngữ cảnh | Dung lượng token hữu hạn model có thể xử lý trong một lượt |
| working directory | /ˈwɝkɪŋ dəˈrɛktəri/ | thư mục làm việc | Điểm gốc để tiến trình phân giải đường dẫn tương đối |
| skill | /skɪl/ | quy trình tái sử dụng | Gói hướng dẫn và tài nguyên cho một loại công việc |
| fixture | /ˈfɪkstʃɚ/ | dữ liệu kiểm thử chuẩn bị sẵn | Đầu vào xác định để lặp lại phép kiểm |
| acceptance criteria | /əkˈsɛptəns kraɪˈtɪriə/ | tiêu chí nghiệm thu | Hành vi hoặc kết quả cần quan sát được trước khi nhận bản vá |
| patch | /pætʃ/ | bản vá | Tập thay đổi có thể áp dụng và đối chiếu với phiên bản gốc |
| entry point | /ˈɛntri ˌpɔɪnt/ | điểm vào | Đường mà caller thực sự dùng để gọi tính năng |
| trace | /treɪs/ | dấu vết thực thi | Chuỗi thao tác và kết quả dùng để truy lại một lượt chạy |

## fundamentals

### WHAT: Coding agent làm gì với một repo?

Claude Code của Anthropic và Codex của OpenAI là hai công cụ lập trình có thể dùng ngữ cảnh repo và gọi công cụ trong môi trường được cấp. Một lượt làm việc thường gồm đọc mã, chọn điểm sửa, tạo diff và chạy phép kiểm. Model đề xuất thao tác. Phần mềm chạy agent quyết định cách cung cấp ngữ cảnh, điều phối lượt gọi và trả kết quả công cụ. Quyền khả dụng phụ thuộc giao diện, cấu hình và nơi thực thi của phiên. [Claude Code, How it works](https://code.claude.com/docs/en/how-claude-code-works), [OpenAI, Agent approvals & security](https://learn.chatgpt.com/docs/agent-approvals-security)

### WHY: Một yêu cầu đúng mục tiêu vẫn có thể cho bản vá sai

«Sửa bộ lọc trạng thái» có thể dẫn đến sửa component dù dữ liệu bị lọc sai ở API. Nếu UI lọc lại trang đã nhận, hai dòng hiển thị có thể đúng trong khi tổng số dòng và phân trang sai. Brief nên cho agent biết đầu vào tái hiện, điểm vào cần kiểm và bất biến. Ví dụ, với bộ lọc trạng thái ở server, truy vấn dữ liệu và tổng số phải áp dụng cùng bộ lọc. Thông tin đó giúp phân biệt hai bản vá cho cùng một ảnh chụp UI.

### HOW: Giao một lát công việc có đầu ra kiểm được

Đặt mục tiêu bằng một ví dụ cụ thể. Chỉ vị trí hợp đồng đang dùng, liệt kê thư mục được sửa, nêu điều cần giữ cho caller cũ và đưa lệnh kiểm tra từ thư mục phù hợp. Yêu cầu đầu ra gồm diff, lệnh thực sự chạy, kết quả và phần bị chặn. Với thay đổi API, giao cả test tại điểm vào mà client gọi hoặc một fixture xác minh request qua adapter. Người review đối chiếu diff và kết quả ở đúng revision trước khi nhận thay đổi. Bài 10.3 đi sâu vào quyền và gate.

Skill đóng gói một việc lặp lại, như kiểm tra một bản export theo mẫu. Tài liệu của Claude Code và Codex cùng mô tả cách dùng `SKILL.md` để lưu hướng dẫn và metadata. Gói có thể đi kèm script, tài liệu tham chiếu hoặc fixture. Viết rõ lúc dùng, thứ tự các bước và cách kiểm đầu ra. Tra tài liệu của công cụ đang dùng để biết cách nạp và gọi skill. Quy tắc có hiệu lực xuyên các task thuộc về cấu hình hướng dẫn dự án. [OpenAI, Build skills](https://learn.chatgpt.com/docs/build-skills), [Claude Code, Skills](https://code.claude.com/docs/en/skills)

### Khi nào dùng, khi nào không

- Giao thay đổi nhỏ có hợp đồng rõ, như thêm xử lý cho một trường tùy chọn với ba đầu vào kiểm thử xác định.
- Dùng một prompt cho việc chỉ xuất hiện một lần. Đóng thành skill khi nhiều lượt có cùng dữ liệu đầu vào và cùng cách chấm đầu ra.
- Với yêu cầu nghiệp vụ chưa có đáp án, giao việc rà caller và ghi câu hỏi cần chốt. Xác nhận hợp đồng trước khi yêu cầu agent sửa.

### Hiểu lầm thường gặp

- Repo có thể truy cập được và nội dung đã nằm trong context là hai trạng thái khác nhau. Agent cần tìm và đọc những phần liên quan.
- Agent đề xuất một lệnh và môi trường chạy thành công lệnh đó là hai sự kiện riêng. Đọc kết quả thực thi để biết lệnh đã làm gì.
- Skill có thể chuẩn hóa trình tự và định dạng đầu ra. Phép kiểm chạy được mới chỉ ra đầu ra của một lượt có đạt tiêu chí hay không.

## internals

Xét yêu cầu giữ mã SKU có số 0 đầu chuỗi khi xuất báo cáo. Agent có thể thực hiện các bước sau trong một phiên được cấp quyền đọc, sửa và chạy test cục bộ.

| Bước | Dữ liệu hoặc thao tác | Dấu vết để đối chiếu |
|---|---|---|
| 1. Chọn điểm đọc | Từ mô tả lỗi, tìm handler xuất báo cáo và formatter mà handler gọi | Đường dẫn và dòng nhận SKU từ tầng dữ liệu |
| 2. Chọn giả thuyết | So giá trị chuỗi upstream với giá trị ngay trước khi tuần tự hóa | Fixture `"007"` đi vào, số `7` đi ra |
| 3. Gọi công cụ sửa | Tạo patch nhỏ ở phép chuyển kiểu gây mất số 0 | Diff có đúng điểm sửa và fixture hồi quy |
| 4. Nhận kết quả kiểm | Gọi runner đúng package. Đọc exit status, output và danh sách test đã chạy | Kết quả riêng cho fixture `"007"` |
| 5. Bàn giao | Nêu revision, phạm vi diff và kiểm tra còn thiếu | Reviewer có thể chạy lại từ cùng điểm vào |

Context window có dung lượng token hữu hạn. Lịch sử trao đổi, chỉ dẫn, trích đoạn file, định nghĩa công cụ và output có thể cùng chiếm chỗ. Phần mềm chạy agent có thể tóm tắt hoặc chọn lọc nội dung khi phiên dài. Khi đó chi tiết như «SKU là chuỗi» có thể vắng mặt ở lượt sau dù từng xuất hiện. Giữ bất biến trong nguồn dễ tra lại, như spec ngắn và fixture có tên rõ. Khi tiếp tục công việc, cung cấp đường dẫn và yêu cầu agent đọc lại điều kiện liên quan. Với log dài, lấy đoạn theo package và lỗi đầu tiên, giữ output gốc để kiểm chứng.

Nếu phải so sánh công cụ, dùng hai checkout từ cùng base, cùng scope, cùng dữ liệu và cùng bộ kiểm. Ghi công cụ có đọc được file hợp đồng, thực thi được runner và trả diff đúng phạm vi hay không. So các kết quả quan sát được trong điều kiện đó. Một lượt thử cho biết chất lượng của bản vá đã sinh, còn so độ ổn định cần nhiều lượt và nhiều task tương đương.

### Mô hình đơn giản hóa và implementation thực tế

Có thể vẽ «model → yêu cầu thao tác → công cụ → kết quả → model». Ở runtime thực tế, mỗi lượt có thể chọn nhiều thao tác, bị chặn quyền hoặc dừng vì hết ngân sách thực thi. Cách phát hiện và nạp skill, giới hạn context, mặc định quyền và tên lệnh phụ thuộc công cụ và phiên bản. Xác nhận theo tài liệu và phiên đang dùng khi cần cấu hình cụ thể. [Claude Code, The agentic loop](https://code.claude.com/docs/en/how-claude-code-works), [OpenAI, Build skills](https://learn.chatgpt.com/docs/build-skills)

## workflow

```seq
title: Giao và nhận bản vá xuất SKU
actors: Kỹ sư | Agent | Runner
Kỹ sư -> Agent: Cung cấp hợp đồng giữ số 0 và fixture SKU 007
Agent -> Runner: Chạy test qua điểm vào xuất báo cáo
Runner --> Agent: Báo expected 007, actual 7
Agent -> Runner: Chạy lại test sau sửa formatter
Runner --> Agent: Trả kết quả và tên test đã chạy
Agent --> Kỹ sư: Bàn giao diff và thông tin để chạy lại
```

Đọc từ trên xuống. Mũi tên từ Runner cho biết dữ liệu cần lấy từ một lượt chạy. Ở lượt đầu tiên, reviewer muốn thấy fixture thất bại vì mất số 0. Ở lượt sau, kiểm thêm caller cũ dùng SKU không có số 0 đầu. Khi nhận diff, đọc chỗ formatter chuyển kiểu để xác nhận bản vá sửa nguyên nhân và giữ nguyên trường còn lại.

## code

### Ví dụ 1: Biến «xuất đúng SKU» thành tiêu chí nghiệm thu

Đầu bài ghi SKU là định danh chuỗi. Dùng hai đầu vào để kiểm một giá trị có và một giá trị không có số 0 đầu.

```js run
function exportRow(row) {
  return { sku: row.sku, quantity: row.quantity };
}

const fixtures = [
  { input: { sku: "007", quantity: 2 }, expected: '{"sku":"007","quantity":2}' },
  { input: { sku: "A31", quantity: 0 }, expected: '{"sku":"A31","quantity":0}' },
];

for (const { input, expected } of fixtures) {
  const actual = JSON.stringify(exportRow(input));
  if (actual !== expected) throw new Error("unexpected export: " + actual);
  console.log(actual);
}
```
```output
{"sku":"007","quantity":2}
{"sku":"A31","quantity":0}
```

Mỗi fixture đưa một row vào điểm xuất giả lập rồi so đầu ra đã tuần tự hóa. Ca đầu bắt lỗi mất số 0 và lỗi đổi kiểu. Ca hai kiểm SKU có cả chữ lẫn số và xác nhận số lượng `0` được giữ. So chuỗi ở đây để minh họa một định dạng cố định. Nếu hợp đồng chỉ quan tâm các trường JSON, parse và so cấu trúc để tránh buộc thứ tự key.

**Lỗi thường gặp** Chỉ thử SKU `"123"` rồi so giá trị sau khi ép cả hai phía thành số.

**Ứng dụng production** Gửi fixture cùng brief để agent có thể chạy phép kiểm trước khi chọn điểm sửa.

### Ví dụ 2: Cấp ngữ cảnh có chủ đích trước khi đọc log dài

Đây là mô hình chọn trích đoạn theo ngân sách ký tự. Số ký tự minh họa giới hạn, tokenizer thật có cách đếm riêng.

```js run
const items = [
  { name: "spec", text: "SKU is a string." },
  { name: "fixture", text: "007 stays 007." },
  { name: "raw log", text: "info ".repeat(20) },
];

let left = 40;
for (const { name, text } of items) {
  if (text.length > left) continue;
  left -= text.length;
  console.log(name, "included");
}
```
```output
spec included
fixture included
```

Đọc hợp đồng và đầu vào kiểm trước. Khi log không vừa ngân sách minh họa, chưa gửi log vào lượt đó. Nếu triệu chứng còn chưa rõ, lấy đoạn stack quanh lỗi hoặc lọc theo tên test rồi bổ sung. Thứ tự đọc tác động tới tài liệu có mặt khi model đề xuất bản sửa.

**Lỗi thường gặp** Dán toàn bộ stdout rồi chỉ nhắc «xem spec» mà không gửi nội dung hoặc vị trí của spec.

**Ứng dụng production** Đưa path, symbol và câu hỏi vào brief, chẳng hạn xác định nơi `exportRow` nhận SKU và nơi SKU đổi kiểu.

### Ví dụ 3: Viết nội dung lõi cho skill kiểm định bản export

Đoạn sau là nội dung mẫu cho `SKILL.md`. Chọn vị trí đặt và cách gọi theo tài liệu của môi trường thực thi.

```text
---
name: verify-report-export
description: Kiểm hợp đồng khi task thay đổi trường hoặc định dạng của bản export.
---

Nhận đường dẫn hợp đồng, lệnh xuất tại package đích và fixture có đầu ra đã duyệt.
1. Đọc các trường và kiểu dữ liệu trong hợp đồng.
2. Chạy lệnh xuất trên fixture và lấy đầu ra tại điểm vào công khai.
3. So các trường với đầu ra đã duyệt, báo riêng trường thiếu, sai kiểu hoặc sai giá trị.
4. Trả tên fixture, lệnh đã chạy và sai khác quan sát được.
Dừng và hỏi nếu không xác định được phiên bản hợp đồng.
```

Thử quy trình với fixture `"007"` và hai đầu ra lỗi. Với `sku: 7`, báo trường `sku` sai kiểu. Với `sku: "7"`, báo sai giá trị. Nếu chưa có phiên bản hợp đồng, kết quả phải nêu dữ liệu còn thiếu. Sau khi đổi cách đăng ký skill, chạy lại các ca để kiểm trigger và đầu ra trên môi trường mới.

**Lỗi thường gặp** Ghi «review kỹ báo cáo» mà không định nghĩa lỗi nào cần báo và đầu vào nào làm căn cứ.

**Ứng dụng production** Đặt fixture và hợp đồng cạnh quy trình có version để review thay đổi của skill như thay đổi code.

## comparison

| Cách giao việc | Ưu điểm | Nhược điểm | Khi dùng |
|---|---|---|---|
| Prompt riêng cho một task | Chuẩn bị nhanh, nêu được dữ kiện riêng của ticket | Dễ bỏ quên một bước khi lặp nhiều lần | Sửa một lỗi tái hiện rõ tại một điểm vào |
| Skill có fixture mẫu | Lặp cùng đầu vào và tiêu chí, dễ chia sẻ | Cần cập nhật khi hợp đồng hoặc công cụ đổi | Kiểm export, chuyển định dạng test hoặc lập báo cáo theo mẫu |
| Script kiểm tra do agent gọi | Chấm máy được cho quy tắc đã định nghĩa | Chỉ bao phủ tiêu chí đã mã hóa | Validate định dạng và so kết quả xác định |
| Tự sửa rồi dùng agent đọc diff | Giữ quyết định thiết kế trong tay kỹ sư, thêm góc nhìn | Cần người tự thực hiện và xác minh phát hiện | Hợp đồng chưa chốt hoặc thay đổi có nhiều caller |

## questions

### Q: AI coding agent là gì?
> type: fundamental | difficulty: junior | priority: P1 | skills: claude-code, codex | project: -

**Ngắn:** Đó là công cụ dùng model để thực hiện một việc lập trình qua nhiều bước. Chẳng hạn nó có thể tìm chỗ tạo dữ liệu export, sửa code rồi chạy test và dùng kết quả để quyết định bước tiếp theo.

**Sâu:** Model chọn thao tác dựa trên ngữ cảnh. Môi trường thực thi thao tác theo quyền và trả lại dữ liệu quan sát. **Bẫy follow-up.** Có lệnh trong đoạn chat chưa chứng minh đã chạy. Muốn biết, xem log công cụ và kết quả runner.

### Q: Agent skill là gì?
> type: fundamental | difficulty: junior | priority: P1 | skills: agent-skills | project: -

**Ngắn:** Skill là quy trình dùng lại cho một loại việc. Ví dụ, skill kiểm export chỉ rõ phải lấy hợp đồng ở đâu, chạy fixture nào và báo sai khác theo định dạng gì.

**Sâu:** Skill có thể kèm tài liệu và script kiểm. Khi thay contract, cập nhật fixture và chạy thử lại. **Bẫy follow-up.** Có skill trong repo chưa chứng minh runtime phát hiện hoặc sử dụng nó trong phiên. Hãy kiểm theo cơ chế của công cụ.

### Q: Context window là gì?
> type: fundamental | difficulty: junior | priority: P1 | skills: claude-code, codex | project: -

**Ngắn:** Đó là dung lượng nội dung model xử lý được trong một lượt, tính theo token. Prompt, file đã đọc và log đều có thể chiếm chỗ, nên tôi sẽ đưa hợp đồng và fixture quan trọng vào trước.

**Sâu:** Một phiên có thể kéo dài qua nhiều lượt và dùng tóm tắt. Chi tiết đã đọc có thể không còn trong ngữ cảnh hoạt động. **Bẫy follow-up.** Giới hạn token không cho biết agent nhìn thấy những file nào. Kiểm lần đọc file trong dấu vết công cụ.

### Q: Claude Code và Codex khác nhau thế nào?
> type: fundamental | difficulty: middle | priority: P1 | skills: claude-code, codex | project: -

**Ngắn:** Claude Code là công cụ của Anthropic, Codex là của OpenAI. Cả hai hỗ trợ làm việc với repo qua công cụ. Nếu phải chọn cho team, tôi sẽ thử cùng một ticket trên hai checkout và so diff với cùng bộ test.

**Sâu:** So khả năng thực thi trong môi trường team cần, cách nạp quy ước và khả năng bàn giao log có thể kiểm. **Bẫy follow-up.** Nếu một bên chạy ở môi trường có dependencies còn bên kia thiếu, kết quả test phản ánh cả điều kiện thực thi.

### Q: Bạn giao một bug cho agent như thế nào?
> type: practical | difficulty: middle | priority: P1 | skills: codex, claude-code | project: -

**Ngắn:** Nếu gặp lỗi export, tôi sẽ đưa input gây lỗi, output mong đợi, file hợp đồng và giới hạn phạm vi sửa. Tôi sẽ yêu cầu chạy lại fixture qua điểm mà người dùng thực sự gọi.

**Sâu:** Thêm một ca giữ hành vi cũ, chẳng hạn SKU có chữ. Yêu cầu để lại lệnh và tên test đã chạy. **Bẫy follow-up.** Nếu agent chỉ chạy unit test cho helper mới thì cần kiểm xem handler có thật sự dùng helper đó không.

### Q: Khi nào nên tách prompt thành skill?
> type: practical | difficulty: middle | priority: P1 | skills: agent-skills | project: -

**Ngắn:** Tôi sẽ tách thành skill khi team lặp lại cùng một loại đầu vào, các bước và cách kiểm kết quả. Một ví dụ là mỗi thay đổi bản export đều cần đối chiếu các cột với hợp đồng.

**Sâu:** Đóng gói phần ổn định thành quy trình. Giữ tham số như đường dẫn spec và tên package trong brief từng task. **Bẫy follow-up.** Nếu mẫu output đổi, chạy lại các fixture để tìm chỗ quy trình còn dùng mẫu cũ.

### Q: Vì sao agent sửa đúng helper nhưng hành vi API không đổi?
> type: mechanism | difficulty: middle | priority: P1 | skills: claude-code, codex | project: -

**Ngắn:** Có thể handler đang import một helper khác. Tôi sẽ lần từ route vào module được gọi và chạy cùng fixture qua route để xem dòng nào thực sự xử lý dữ liệu.

**Sâu:** Kiểm đường import và build target, nhất là khi có adapter cho nhiều phiên bản. Đặt breakpoint hoặc ghi trace ở cả hai helper trên fixture cục bộ. **Bẫy follow-up.** Tìm thấy tên hàm trong repo chỉ cho biết hàm tồn tại.

### Q: Một lượt chạy skill trả đúng định dạng có đủ để đưa cho cả team dùng không?
> type: production | difficulty: middle | priority: P1 | skills: agent-skills | project: -

**Ngắn:** Tôi sẽ thử cả đầu vào hợp lệ và đầu vào thiếu dữ liệu. Với đầu vào hợp lệ, tôi so nội dung với fixture đã duyệt. Với đầu vào thiếu, tôi xem quy trình có dừng và hỏi đúng chỗ không.

**Sâu:** Tách kiểm nhận diện task, kiểm truy xuất tài liệu và kiểm nội dung kết quả. Giữ cùng fixture khi đổi mô tả skill. **Bẫy follow-up.** Output hợp lệ về schema vẫn có thể gán sai giá trị cho trường.

### Q: Log quá dài che mất lỗi đầu tiên thì xử lý thế nào?
> type: follow-up | difficulty: middle | priority: P1 | skills: claude-code, codex | project: -

**Ngắn:** Tôi sẽ giữ log gốc và lấy đoạn quanh lỗi đầu tiên của package đích. Tôi gửi kèm lệnh, exit status và tên test để agent biết đoạn đó thuộc lượt chạy nào.

**Sâu:** Log có thể chứa cả lỗi gốc lẫn lỗi dây chuyền. Tách chúng theo thứ tự thực thi và kiểm lại ca nhỏ nhất. **Bẫy follow-up.** Nếu công cụ chỉ trả phần cuối log, cần đọc artifact gốc hoặc chạy lại lệnh đích.

### Q: Agent đề xuất cài thư viện mới cho một thay đổi nhỏ, bạn xem gì trước?
> type: production | difficulty: middle | priority: P1 | skills: codex, claude-code | project: -

**Ngắn:** Tôi sẽ xem codebase đã có formatter hoặc validator làm việc đó chưa. Nếu cần thêm thư viện, tôi muốn biết nó giải quyết yêu cầu nào và ảnh hưởng gì tới runtime, lockfile và phần phải bảo trì.

**Sâu:** Kiểm độ phù hợp với package đích và các môi trường build. Với thao tác giữ nguyên chuỗi SKU, thêm thư viện cần lý do ngoài việc chuyển kiểu đơn giản. **Bẫy follow-up.** Hỏi diff lockfile xuất hiện do yêu cầu thật hay do agent đã chạy một lệnh cài đặt ngoài phạm vi.

## cases

### Case: Lệnh kiểm export chạy nhầm package cùng tên script
> group: ai-code | tech: codex, claude-code | priority: P1 | project: -

#### Scenario
Case minh họa: Hai package trong monorepo có script cùng tên `test:export`. Brief chỉ ghi tên lệnh, trong khi tác vụ đích là package báo cáo.

#### Symptom
Runner báo pass ở package catalog. Fixture lỗi của package báo cáo chưa chạy.

#### Root Cause
Thư mục làm việc được giữ từ tác vụ catalog trước đó. Bộ chọn script phân giải theo package hiện tại.

#### Reproduction
Chạy hai block Node độc lập. Dữ liệu mô phỏng gồm hai kết quả cho cùng tên script. Bản đầu chọn catalog, bản sau chọn reports.

#### Debugging
Đối chiếu thư mục chạy và dòng tên suite với package trong diff. Pass ở catalog giải thích được vì sao báo cáo vẫn lỗi.

#### Tools
Log runner, đường dẫn làm việc của tiến trình và hai manifest package. Block dưới mô phỏng việc chọn script.

#### Solution
Gắn thư mục reports vào yêu cầu chạy lệnh. Đọc tên suite khi nhận kết quả, rồi sửa bug theo fixture đã tái hiện.

#### Code Before
```js run
const packages = { catalog: "catalog export: pass", reports: "reports export: fail on 007" };
const cwd = "catalog";
console.log(packages[cwd]);
```
```output
catalog export: pass
```

#### Code After
```js run
const packages = { catalog: "catalog export: pass", reports: "reports export: fail on 007" };
const cwd = "reports";
console.log(packages[cwd]);
```
```output
reports export: fail on 007
```

#### Trade-off
Ghi package đích làm lệnh có thể lặp lại. Khi đổi cấu trúc thư mục, brief hoặc script điều phối cần cập nhật.

#### Prevention
Lưu cả package, lệnh và tên test được chạy trong báo cáo bàn giao.

#### Interview Answer
Nếu agent báo pass mà lỗi vẫn còn, tôi sẽ kiểm thư mục thực thi và tên suite trước. Ở đây hai package dùng cùng tên script, nên chỉ nhìn tên lệnh thì chưa biết phép kiểm chạy ở đâu.

### Case: Fixture mới đi vòng qua đường export cũ
> group: testing | tech: codex, claude-code | priority: P1 | project: -

#### Scenario
Case minh họa: Bản vá tạo formatter mới cho SKU, nhưng adapter xuất báo cáo vẫn trỏ tới formatter cũ.

#### Symptom
Gọi formatter mới trả `"007"`. Gọi điểm vào mà client dùng trả số `7`.

#### Root Cause
Test nhắm vào formatter mới. Adapter thực tế vẫn chọn hàm ép SKU thành số.

#### Reproduction
Chạy từng block. Cả hai in kết quả helper và kiểu của đầu ra tại điểm vào. Ở bản lỗi, hai đường gọi cho kết quả khác nhau.

#### Debugging
Lần từ `exportSku` tới formatter được truyền vào. Xác nhận kiểu đầu ra trước lúc nối với phần tuần tự hóa.

#### Tools
Node, debugger và phép kiểm qua điểm vào. Giữ cùng SKU đầu vào trong hai lượt chạy.

#### Solution
Nối adapter với formatter giữ chuỗi. Thêm ca qua điểm vào vào bộ kiểm đã có.

#### Code Before
```js run
const legacy = (sku) => Number(sku);
const preserve = (sku) => sku;
const exportSku = (sku) => legacy(sku);

console.log(preserve("007"));
console.log(typeof exportSku("007"), exportSku("007"));
```
```output
007
number 7
```

#### Code After
```js run
const legacy = (sku) => Number(sku);
const preserve = (sku) => sku;
const exportSku = (sku) => preserve(sku);

console.log(preserve("007"));
console.log(typeof exportSku("007"), exportSku("007"));
```
```output
007
string 007
```

#### Trade-off
Sửa một điểm nối giải quyết đường xuất đang xét. Nếu formatter cũ còn phục vụ hợp đồng khác, kiểm caller trước khi hợp nhất hoặc xóa.

#### Prevention
Giữ ca hồi quy tại điểm vào công khai, bên cạnh các test riêng của formatter.

#### Interview Answer
Tôi sẽ chạy cùng đầu vào qua helper và qua adapter. Nếu chúng khác nhau, tôi lần import trong adapter rồi kiểm bản sửa bằng chính đường gọi của client.

### Case: Bản tóm tắt bỏ mất điều kiện xuất giá trị rỗng
> group: memory | tech: claude-code, codex | priority: P1 | project: -

#### Scenario
Case minh họa: Hợp đồng CSV nói `null` phải xuất ô trống và chuỗi UID được giữ nguyên. Bản handoff sau phiên dài chỉ giữ câu về UID.

#### Symptom
Báo cáo chứa chữ `null` ở ô mà ứng dụng nhập dữ liệu kỳ vọng để trống.

#### Root Cause
Quyết định được đưa ra dựa trên bản tóm tắt thiếu quy tắc về giá trị rỗng. Formatter gọi `String(null)`.

#### Reproduction
Chạy hai block với `null` và `"007"`. Dùng `JSON.stringify` để nhìn rõ chuỗi rỗng.

#### Debugging
Đối chiếu bản handoff với nguồn hợp đồng. Dừng ở phép chuyển chuỗi và xem đầu vào đang là `null` hay chuỗi `"null"`.

#### Tools
Hợp đồng đã duyệt, bản handoff và fixture Node cho cột UID.

#### Solution
Đọc lại hợp đồng khi tiếp tục phiên. Xử lý đúng `null` trước phép chuyển chuỗi.

#### Code Before
```js run
const toCell = (value) => String(value);
console.log(JSON.stringify([null, "007"].map(toCell)));
```
```output
["null","007"]
```

#### Code After
```js run
const toCell = (value) => value === null ? "" : String(value);
console.log(JSON.stringify([null, "007"].map(toCell)));
```
```output
["","007"]
```

#### Trade-off
Điều kiện cụ thể giữ đúng hành vi `null` của hợp đồng. Nếu `undefined` cũng là đầu vào hợp lệ, cần chốt nghĩa của giá trị đó riêng.

#### Prevention
Gắn link đến hợp đồng và fixture giá trị rỗng vào handoff. Khi bắt đầu lại, đọc nguồn đó trước khi lên phương án sửa.

#### Interview Answer
Tôi sẽ so bản tóm tắt với spec và kiểm giá trị tại formatter. Ở đây `null` đi vào `String`, nên nó thành chữ. Tôi xử lý giá trị rỗng theo hợp đồng rồi thử lại với cả UID bình thường.

### Case: Mô tả skill khớp mọi ticket có chữ báo cáo
> group: ai-code | tech: agent-skills | priority: P1 | project: -

#### Scenario
Case minh họa: Team có skill kiểm hợp đồng xuất báo cáo. Một bộ chọn nội bộ nạp skill mỗi khi ticket có chữ `report`.

#### Symptom
Ticket đổi màu nút báo cáo cũng nạp quy trình đọc fixture và kiểm định dạng export.

#### Root Cause
Tiêu chí chọn dựa vào từ khóa về đối tượng, bỏ qua loại thay đổi. Cả task giao diện và task đổi contract đều chứa `report`.

#### Reproduction
Chạy từng block trên hai ticket mô phỏng đã được gắn loại thay đổi. Bản lỗi chọn cả hai. Bản sửa chỉ chọn task đổi hợp đồng.

#### Debugging
Quan sát giá trị `area` và `change` trước lúc chọn skill. Trong công cụ dùng model để chọn, thử cả một yêu cầu nên khớp và một yêu cầu gần giống nên bỏ qua.

#### Tools
Fixture định tuyến hai task và dấu vết nhận diện skill ở môi trường sử dụng.

#### Solution
Ràng buộc thêm điều kiện loại thay đổi của ticket. Đồng bộ mô tả skill với điều kiện đó để người gọi hiểu phạm vi.

#### Code Before
```js run
const jobs = [
  { area: "report", change: "button-style" },
  { area: "report", change: "export-contract" },
];
const applies = (job) => job.area === "report";
console.log(jobs.filter(applies).map((job) => job.change).join(", "));
```
```output
button-style, export-contract
```

#### Code After
```js run
const jobs = [
  { area: "report", change: "button-style" },
  { area: "report", change: "export-contract" },
];
const applies = (job) => job.area === "report" && job.change === "export-contract";
console.log(jobs.filter(applies).map((job) => job.change).join(", "));
```
```output
export-contract
```

#### Trade-off
Nhãn có cấu trúc giúp định tuyến xác định. Chất lượng phụ thuộc vào việc gắn nhãn đúng. Với task tự do, mô tả và fixture gần ranh giới vẫn cần thiết.

#### Prevention
Giữ bộ mẫu có cả task sửa hợp đồng export và task chỉ đổi giao diện.

#### Interview Answer
Nếu skill hay nạp nhầm, tôi sẽ kiểm những task gần giống nhau về từ ngữ. Tôi nêu rõ loại thay đổi cần skill, rồi thử cả ca đổi contract lẫn ca chỉ đổi nút.

## cv-mapping

| Skill | CV Section | Project | Evidence | Evidence Level | Interview Application |
|---|---|---|---|---|---|
| Claude Code | Technical Skills + Engineering Productivity | Engineering Productivity | Viết skill tạo test case theo định dạng của QC và chuyển sang Jest. | Có minh chứng dự án | Kể phần việc viết skill. Chuẩn bị ví dụ đầu vào và đầu ra thật có thể chia sẻ. |
| Codex | Technical Skills + Engineering Productivity | Engineering Productivity | Viết skill cho cùng quy trình từ test case QC đến Jest. | Có minh chứng dự án | Giải thích phần tiêu chí dùng chung qua hai công cụ. |
| Agent Skills | Technical Skills + Engineering Productivity | Engineering Productivity | Viết skill và local rules dựa trên SonarQube và quy tắc JavaScript/TypeScript. | Có minh chứng dự án | Nêu quy tắc thực tế đã dùng. Kiến thức bổ trợ phỏng vấn về fixture kiểm skill. |

## english

### EN: What does a coding agent do?

**VI:** Coding agent làm gì?

**Answer:** A coding agent can read code, make edits, and run checks. It uses the results to decide what to do next.

**Answer VI:** Coding agent có thể đọc code, chỉnh sửa và chạy các phép kiểm. Nó dùng kết quả để quyết định bước tiếp theo.

**Vocabulary:** edit /ˈɛdɪt/ chỉnh sửa, result /rɪˈzʌlt/ kết quả

**Grammar:** `Can` đi với động từ nguyên mẫu để nói về khả năng.

### EN: What do you put in an agent skill?

**VI:** Bạn đưa gì vào một agent skill?

**Answer:** I would describe when to use it and what input it needs. I would add steps and a sample output for the team to check.

**Answer VI:** Tôi sẽ mô tả khi nào dùng và đầu vào cần thiết. Tôi sẽ thêm các bước và một đầu ra mẫu để team kiểm tra.

**Vocabulary:** sample /ˈsæmpəl/ mẫu, input /ˈɪnˌpʊt/ đầu vào

**Grammar:** `When to use it` là cụm nghi vấn rút gọn diễn tả lúc sử dụng.

### EN: How would you compare Claude Code and Codex for your team?

**VI:** Bạn sẽ so sánh Claude Code và Codex cho team thế nào?

**Answer:** I would give both tools the same ticket and starting code. Then I would compare their patches and run the same tests on each one.

**Answer VI:** Tôi sẽ giao cùng ticket và phiên bản code ban đầu cho cả hai công cụ. Sau đó tôi sẽ so các bản vá rồi chạy cùng bộ test trên từng bản.

**Vocabulary:** compare /kəmˈpɛr/ so sánh, patch /pætʃ/ bản vá

**Grammar:** `Both tools` chỉ cả hai công cụ đang được so sánh.

### EN: What can happen when the context fills up?

**VI:** Điều gì có thể xảy ra khi ngữ cảnh đầy?

**Answer:** The tool may keep a shorter summary of the session. I would ask it to read the main requirements again before it edits the code.

**Answer VI:** Công cụ có thể giữ một bản tóm tắt ngắn hơn của phiên. Tôi sẽ yêu cầu nó đọc lại yêu cầu chính trước khi sửa code.

**Vocabulary:** summary /ˈsʌməri/ bản tóm tắt, requirement /rɪˈkwaɪrmənt/ yêu cầu

**Grammar:** `Before + mệnh đề` diễn tả thứ tự của hai hành động.

### EN: Why does the working directory matter when the agent runs tests?

**VI:** Vì sao thư mục làm việc quan trọng khi agent chạy test?

**Answer:** Two packages may have a script with the same name. The working directory can decide which package runs it.

**Answer VI:** Hai package có thể có script trùng tên. Thư mục làm việc có thể quyết định package nào chạy script đó.

**Vocabulary:** directory /dəˈrɛktəri/ thư mục, script /skrɪpt/ tập lệnh

**Grammar:** `Which package runs it` là câu hỏi gián tiếp về package thực thi.

### EN: What makes a bug report useful to an agent?

**VI:** Báo cáo lỗi cần gì để agent dùng được?

**Answer:** I would give it a small example with an input and an expected result. I would also name the part of the app where the bug appears.

**Answer VI:** Tôi sẽ đưa một ví dụ nhỏ có đầu vào và kết quả mong đợi. Tôi cũng sẽ ghi phần của ứng dụng nơi lỗi xuất hiện.

**Vocabulary:** expected /ɪkˈspɛktɪd/ mong đợi, appear /əˈpɪr/ xuất hiện

**Grammar:** `Where the bug appears` bổ nghĩa cho `the part of the app`.

## quick-review

### Key concepts

- Agent dùng model để chọn thao tác và dùng môi trường thực thi để đọc, sửa, chạy kiểm tra. Claude Code và Codex có cấu hình riêng.
- Skill mô tả một quy trình lặp lại, gồm điều kiện dùng, nguồn cần đọc, đầu ra và cách kiểm.

### Mechanisms

- Từ triệu chứng, tìm điểm vào thực tế rồi lần tới nơi giá trị đổi sai. Đưa fixture qua chính đường đó.
- Context có giới hạn. Giữ nguồn gốc của điều kiện quan trọng để có thể đọc lại sau bản tóm tắt.

### Common mistakes

- Đọc chữ pass mà bỏ qua package và suite được chạy.
- Thử helper mới trực tiếp trong khi adapter còn gọi helper cũ.
- Gắn skill theo tên chức năng và bỏ qua loại thay đổi cần xử lý.

### Production solutions

- Giao input gây lỗi, output mong đợi, phạm vi file và hành vi phải giữ.
- Thử một ca cần skill và một ca gần giống nằm ngoài phạm vi khi sửa mô tả skill.
- Khi so công cụ, cố định baseline, điều kiện môi trường, fixture và phép chấm.

### Interview keywords

- Agentic loop, tool call, context window, skill trigger, working directory, acceptance criteria, public entry point.

### Câu hỏi đào sâu

- Nếu agent chỉ thấy bản handoff, nguồn nào xác nhận quy tắc giữ số 0 và điều kiện xuất rỗng?
- Bạn sẽ đặt test ở đâu để nó thất bại khi adapter còn trỏ formatter cũ?
