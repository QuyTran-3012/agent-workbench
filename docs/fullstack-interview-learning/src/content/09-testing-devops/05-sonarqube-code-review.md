Một PR xanh quality gate vẫn có thể làm sai nghiệp vụ. Khi phỏng vấn, hãy giải thích máy kiểm được tín hiệu nào, reviewer cần đọc gì và kết quả nào có quyền chặn merge. CV ghi việc review code và viết agent skills, local rules dựa trên SonarQube và quy tắc JavaScript/TypeScript. Bài này dùng cùng bối cảnh để luyện cách đọc báo cáo và phản hồi một diff cụ thể.

## objectives

- Phân biệt được rule, issue, quality profile và quality gate trong một lượt phân tích.
- Giải thích được cách phân tích tĩnh tìm một mẫu code và chỉ ra lỗi runtime có thể nằm ngoài quy tắc.
- Xác định phạm vi new code của PR và của branch, rồi kiểm cổng đang áp điều kiện nào.
- Lần được từ report upload tới kết quả gate và phân biệt lỗi import coverage với thiếu test.
- Viết được một nhận xét review nêu input tái hiện, tác động và điều kiện để chấp nhận PR.

## vocabulary

| Technical Term | American IPA | Nghĩa tiếng Việt | Ý nghĩa kỹ thuật |
|---|---|---|---|
| static analysis | /ˈstætɪk əˈnæləsɪs/ | phân tích tĩnh | Phân tích mã mà không chạy ứng dụng theo một kịch bản người dùng |
| abstract syntax tree | /ˈæbstrækt ˈsɪnˌtæks tri/ | cây cú pháp trừu tượng | Biểu diễn cấu trúc của biểu thức và câu lệnh |
| data flow | /ˈdeɪtə floʊ/ | luồng dữ liệu | Đường giá trị có thể truyền giữa khai báo, phép gán và thao tác |
| code smell | /koʊd smɛl/ | dấu hiệu khó bảo trì | Tín hiệu cần xem xét về khả năng đọc, sửa hoặc mở rộng code |
| quality profile | /ˈkwɑləti ˈproʊfaɪl/ | bộ rule phân tích | Tập rule hoạt động và tham số theo ngôn ngữ |
| quality gate | /ˈkwɑləti ɡeɪt/ | cổng chất lượng | Tập điều kiện trên các chỉ số sau phân tích |
| new code | /nu koʊd/ | phần code mới hoặc sửa | Phần thay đổi được xác định theo đích PR hoặc định nghĩa trên branch |
| false positive | /fɔls ˈpɑzətɪv/ | cảnh báo sai | Phát hiện mà kiểm chứng cho thấy quy tắc không thực sự bị vi phạm |
| maintainability | /meɪnˌteɪnəˈbɪləti/ | khả năng bảo trì | Mức dễ hiểu, sửa và kiểm lại khi yêu cầu thay đổi |
| duplication | /ˌduplɪˈkeɪʃən/ | sự lặp mã | Tín hiệu các đoạn code giống nhau theo cách đo của analyzer |
| code review | /koʊd rɪˈvju/ | soát xét thay đổi | Đánh giá diff cùng hợp đồng, tác động và bằng chứng kiểm thử |

## fundamentals

### WHAT: Rule tìm tín hiệu, gate đánh giá kết quả

Static analyzer đọc source và có thể dựng AST, thông tin kiểu hoặc đồ thị điều khiển tùy rule. Một rule AST có thể nhận ra hai nhánh điều kiện giống nhau dù cách xuống dòng khác. Rule data flow có thể lần đường một giá trị qua các phép gán. Quality profile quyết định rule nào được áp dụng cho từng ngôn ngữ, còn issue là phát hiện ở vị trí code sau một lượt phân tích. Quality gate lấy các metric theo điều kiện đã cấu hình để cho trạng thái của lần phân tích.

### WHY: Bảo vệ phần đang sửa và giữ nợ cũ quan sát được

Trên repo có nhiều mã cũ, đặt điều kiện trên new code để PR nhỏ có thể đạt nếu phần thêm hoặc sửa tuân thủ chuẩn. Ví dụ, dự án có thể yêu cầu coverage của new code đạt ngưỡng đã thống nhất và đặt giới hạn duplication. Coverage toàn repo vẫn là tín hiệu để ưu tiên vùng cần cải thiện. Trong SonarQube Server, PR analysis áp các điều kiện thuộc new code, với phạm vi dựa vào target branch. Branch analysis có thể dùng định nghĩa reference branch, previous version, số ngày tính lùi từ hiện tại hoặc một analysis cụ thể theo cấu hình và phạm vi được hỗ trợ. [SonarQube Server, Quality gates](https://docs.sonarsource.com/sonarqube-server/quality-standards-administration/managing-quality-gates/introduction-to-quality-gates), [SonarQube Server, New code](https://docs.sonarsource.com/sonarqube-server/user-guide/about-new-code)

### HOW: Phân tích tự động và review theo hợp đồng

Đọc PR từ entry point tới side effect. Ví dụ, một PR đổi fallback cho hạn mức cần kiểm giá trị bị thiếu, giá trị bằng 0 do người dùng chủ động cấu hình, và dữ liệu cũ. Một biểu thức dùng truthiness nhìn gọn và có thể không bị rule nào báo, nhưng vẫn đổi nghĩa của 0. Viết nhận xét dựa trên input cụ thể và giá trị nhận/giá trị mong đợi. Nếu PR chỉ refactor, rà phần nào của behavior phải giữ rồi đọc test regression có đi qua API công khai hay chưa. Cách chọn lớp test xem bài 9.1.

Khi có issue, đọc rule ID, vị trí chính và vị trí liên quan nếu có. Tái hiện bằng input hoặc phân tích đường điều khiển. Ở Standard Experience, code smell là một loại phát hiện về khả năng bảo trì. Ở Multi-Quality Rule mode, xem software quality và severity tương ứng. Hai mode có cách trình bày và phân loại khác nhau. Với vi phạm có thật nhưng hoãn sửa có lý do, dùng trạng thái chấp nhận phù hợp với policy. Dùng false positive khi đã kiểm và có bằng chứng rule không áp dụng vào tình huống thực tế. [SonarQube Server, Instance modes](https://docs.sonarsource.com/sonarqube-server/instance-administration/analysis-functions/instance-mode/instance-mode-overview)

### Khi nào dùng, khi nào không

- Dùng profile và gate để tự động kiểm những điều kiện lặp lại mà team mô tả được. Để review tập trung vào API contract, dữ liệu, lỗi nghiệp vụ và tác động vận hành.
- Dùng test khi câu hỏi phụ thuộc execution, runtime config hoặc kết quả tương tác. Coverage báo vị trí code đã chạy dưới bộ test, còn assertion quyết định lần chạy đó có phát hiện giá trị sai hay không.
- Dùng suppression hoặc disposition có phạm vi hẹp và lý do kiểm lại được. Khi rule gây nhiều cảnh báo sai có cùng nguyên nhân, đánh giá cấu hình chung của profile thay vì sửa code chỉ để đổi điểm.

### Hiểu lầm thường gặp

- Scanner gửi report thành công chưa đủ xác nhận background task xử lý xong và gate pass.
- SonarQube nhận báo cáo coverage JS/TS từ công cụ ngoài theo LCOV. Cần tạo báo cáo trước scan và bảo đảm đường dẫn trùng với source đã index.
- Gate pass chỉ nói điều kiện đang áp đã đạt. Nếu coverage là điều kiện duy nhất, đọc thêm assertion và code thay đổi để đánh giá độ đúng.

## internals

Theo một PR JavaScript từ checkout tới kết quả gate. Với SonarQube Server, phân tích PR và branch riêng phụ thuộc edition. Ví dụ PR giả định Developer Edition trở lên có hỗ trợ phân tích PR. Ví dụ branch chính có thể dùng một project lab riêng.

| Bước | Thành phần thực hiện | Dữ kiện kiểm khi lỗi |
|---|---|---|
| 1. Checkout | Runner lấy source đúng revision, metadata Git và target branch phù hợp cho PR analysis | SHA, target branch, history đủ thấy tổ tiên chung |
| 2. Sinh coverage | Công cụ test ghi LCOV từ source của cùng revision | File report tồn tại, các mục `SF:` khớp đường dẫn source |
| 3. Scan | Analyzer index file trong scope, chạy các rule từ profile và đọc report được cấu hình | Rule ID, scanner context, source scope, warning import |
| 4. Nộp báo cáo | Scanner upload report và có thể ghi metadata `report-task.txt` chứa `ceTaskId` | Log nộp thành công và task ID của lần scan này |
| 5. Xử lý nền | Server xử lý report và tính các metric, sau đó đánh giá gate được gán | Trạng thái task, kết quả gate và điều kiện đang fail |
| 6. Áp kết quả | Runner đợi hoặc nhận trạng thái rồi thực thi chính sách merge/deploy | Job nhận đúng kết quả cho revision, policy thực sự chặn khi fail |

Với PR analysis, checkout mã nguồn PR và fetch target theo tài liệu dành cho scanner. Job test candidate của bài 9.4 có thể kiểm kết quả ghép, còn job Sonar PR cần checkout và SCM metadata đúng theo yêu cầu PR analysis. Đường dẫn source trong LCOV phải ánh xạ được vào file thuộc phạm vi phân tích. Cùng một report đặt dưới `coverage/` mà chứa đường dẫn sang checkout khác vẫn có thể bị báo unresolved. Xem cả nơi lưu report và các dòng `SF:`. [SonarQube Server, Setting up PR analysis](https://docs.sonarsource.com/sonarqube-server/2025.5/analyzing-source-code/pull-request-analysis/setting-up-the-pull-request-analysis), [SonarQube Server, JS/TS coverage](https://docs.sonarsource.com/sonarqube-server/analyzing-source-code/test-coverage/javascript-typescript-test-coverage)

Cổng trên new code vẫn phải đọc theo phép đo và cấu hình đang chạy. Theo tài liệu Server hiện hành, khi bật quality gate fudge factor, điều kiện duplication bị bỏ qua nếu số dòng mới dưới 20, còn điều kiện coverage bị bỏ qua nếu số dòng mới cần coverage dưới 20. Hai mẫu số khác nhau. Nếu PR nhỏ pass dù số đo nhìn thấp, kiểm cài đặt và condition thật trước khi kết luận report bị sai. [SonarQube Server, Quality gate fudge factor](https://docs.sonarsource.com/sonarqube-server/quality-standards-administration/managing-quality-gates/introduction-to-quality-gates#quality-gate-fudge-factor)

### Mô hình đơn giản hóa và implementation thực tế

Mô hình «AST → issue → metric → gate» giúp tách nơi phát hiện và nơi quyết định. Analyzer thật có nhiều loại rule và nguồn dữ liệu. Các rule có thể dùng semantic hoặc data flow vượt quá AST đơn giản. Coverage đi vào từ báo cáo chạy test, đặc biệt khác với phân tích tĩnh. Scanner và server có hai vòng đời khác nhau, nên log upload phải gắn với kết quả của đúng background task khi dùng gate trong CI. [SonarQube Server, Background tasks](https://docs.sonarsource.com/sonarqube-server/2025.1/analyzing-source-code/background-tasks)

## workflow

```flow
title: Từ diff tới quyết định review
Đọc hợp đồng | Liệt kê input, đầu ra và side effect bị thay đổi.
Chạy phân tích | Xác nhận profile, revision và dữ liệu coverage đã nộp.
Đọc gate | Kiểm scope new code và điều kiện đang áp.
Tái hiện issue | Dùng input nhỏ hoặc đọc đường dữ liệu của rule được báo.
Ghi nhận xét | Nêu hậu quả, bằng chứng và điều kiện xác nhận sau sửa.
```

Đọc từ trên xuống khi review một PR có cả issue máy báo và thay đổi nghiệp vụ. Nếu gate đỏ, đi về bước phân tích để phân biệt điều kiện fail thật với import dữ liệu sai. Nếu gate xanh, vẫn đọc code từ entry point tới các side effect. Một nhận xét có thể viết «Với `limit = 0`, hàm trả 25. Quy tắc quy định 0 là tắt tính năng. Thêm test cho cả 0 và trường hợp bỏ trường». Nhận xét đó mô tả điều cần kiểm và để tác giả chọn implementation.

## code

### Ví dụ 1: Mô hình rule cú pháp phát hiện điều kiện bị lặp

Fixture đã giản lược AST thành mảng điều kiện. Giả sử mọi biểu thức đều so sánh strict equality của cùng biến với literal, không có side effect. Tìm nhánh kiểm lại điều kiện của nhánh đứng trước.

```js run
const branches = [
  { field: "mode", operator: "===", literal: "draft", line: 2 },
  { field: "mode", operator: "===", literal: "draft", line: 4 },
  { field: "mode", operator: "===", literal: "live", line: 6 },
];
const firstSeen = new Map();
for (const { field, operator, literal, line } of branches) {
  const key = JSON.stringify([field, operator, literal]);
  if (firstSeen.has(key)) {
    console.log("repeat:", line, "first:", firstSeen.get(key));
  } else {
    firstSeen.set(key, line);
  }
}
```
```output
repeat: 4 first: 2
```

Khóa lấy cấu trúc so sánh thay vì chuỗi đã định dạng. Lượt hai báo dòng 4 vì cùng điều kiện. Rule thật phải suy ra cấu trúc từ source và áp phạm vi, operator và semantic mà nó hỗ trợ. Block minh họa kiểu tín hiệu chứ không mô phỏng một rule ID hay toàn bộ analyzer Sonar.

**Lỗi thường gặp** Chỉ thấy issue duplicate rồi xóa nhánh mà không đọc yêu cầu. Có thể nhánh thứ hai dự định kiểm một mode khác.

**Ứng dụng production** Đọc vị trí đầu tiên và vị trí lặp, rồi so với enum hoặc contract được công bố trước khi sửa.

### Ví dụ 2: Review một hạn mức có giá trị 0

Hợp đồng dùng 0 để tắt gợi ý và dùng 25 khi trường bị thiếu. Hai input có thể đi chung một đường nếu fallback dựa vào truthiness.

```js run
const readLimit = (settings) => settings.limit ?? 25;
for (const settings of [{ limit: 0 }, {}, { limit: 8 }]) {
  const withOr = settings.limit || 25;
  console.log("truthiness:", withOr, "contract:", readLimit(settings));
}
```
```output
truthiness: 25 contract: 0
truthiness: 25 contract: 25
truthiness: 8 contract: 8
```

`||` đi vào fallback với 0, còn `??` giữ 0 và dùng fallback cho `null` hoặc `undefined`. Ví dụ giả định input đã được validate và null nếu có được coi như thiếu. Nếu null là lỗi, kiểm riêng tại ranh giới. Reviewer có thể đề nghị test cho 0 và trường hợp bỏ trường.

**Lỗi thường gặp** Chỉ chọn một số dương trong test refactor. Cả hai toán tử trả giống nhau với input đó.

**Ứng dụng production** Review các giá trị sentinel như 0, chuỗi rỗng, false và missing theo hợp đồng của API hoặc cấu hình.

### Ví dụ 3: Sinh LCOV trước khi scanner đợi gate

Ví dụ dành cho repo Node có lockfile, Jest test và mã chính dưới `src`, test tách dưới `test`. Tạo sẵn project lab `quality-lab` trên SonarQube Server, cài SonarScanner CLI phù hợp, cấp `SONAR_HOST_URL` và `SONAR_TOKEN` qua môi trường chạy. Chạy ở repo gốc bằng Bash.

```bash
set -e
npm ci
npx --no-install jest --runInBand --coverage --coverageReporters=lcov
test -s coverage/lcov.info
sonar-scanner -Dsonar.projectKey=quality-lab \
  -Dsonar.sources=src -Dsonar.tests=test \
  -Dsonar.javascript.lcov.reportPaths=coverage/lcov.info \
  -Dsonar.qualitygate.wait=true
```

Jest ghi report rồi `test -s` xác nhận nó có dữ liệu. Scanner nộp report và đợi kết quả gate cho lần phân tích. Kết quả mong đợi là job thoát 0 nếu test, scan và gate đều đạt. Gate fail làm scanner trả lỗi khi đã bật wait. Timeout chờ gate cũng làm job lỗi và cần đọc log để phân biệt với condition fail. [SonarQube Server 2026.1, Analysis parameters](https://docs.sonarsource.com/sonarqube-server/2026.1/analyzing-source-code/analysis-parameters/parameters-not-settable-in-ui)

**Lỗi thường gặp** Chạy scan ở job khác nhưng quên chuyển `lcov.info`, hoặc đem report của revision cũ sang job mới.

**Ứng dụng production** Cùng revision và workspace path rõ ràng cho source và coverage. Lưu task ID để đối chiếu đúng lần phân tích khi nhiều PR chạy đồng thời.

## comparison

| Kỹ thuật | Ưu điểm | Nhược điểm | Khi dùng |
|---|---|---|---|
| Phân tích tĩnh | Tìm mẫu lặp và vấn đề theo rule trên nhiều file ngay cả khi test chưa đi qua | Chỉ nhìn được theo mô hình và scope analyzer hỗ trợ | Code smell, một số lỗi reliability hoặc security có rule kiểm được |
| Test chạy code | Xác nhận output hoặc side effect cho tình huống đã dựng | Chỉ kiểm input và môi trường có mặt trong test | Logic nghiệp vụ, hợp đồng integration, regression |
| Review của người | Đọc được mục đích thay đổi, tương thích và trade-off | Phụ thuộc context và mức tập trung, khó lặp lại mọi kiểm tra máy làm tốt | API contract, migration, xử lý thất bại và thay đổi kiến trúc |

| Phạm vi gate | Ưu điểm | Nhược điểm | Khi dùng |
|---|---|---|---|
| New code | Chặn chất lượng giảm ngay trong phần mới sửa | Cần baseline đúng, nợ ở vùng cũ vẫn cần theo dõi | PR và repo đang cải thiện dần |
| Overall code | Thấy xu hướng trên toàn phạm vi phân tích | Có thể làm gate của branch fail vì nợ cũ dù thay đổi nhỏ | Branch hoặc dự án có mục tiêu chất lượng trên toàn repo |
| New code làm cổng, overall để theo dõi | Vừa có phản hồi PR vừa thấy khoản nợ dài hạn | Cần quy ước ai xử lý nợ chung và theo dõi riêng | Nhóm cải thiện code đang sử dụng mà vẫn cần phát hành đều |

## questions

### Q: SonarQube là gì?
> type: fundamental | difficulty: junior | priority: P2 | skills: sonarqube | project: -

**Ngắn:** SonarQube phân tích code theo rule và tập hợp kết quả về chất lượng, như issue, duplication và coverage được import. Team có thể dùng quality gate để quyết định bản phân tích đạt hay chưa, rồi đưa trạng thái đó vào luồng review.

**Sâu:** Scanner thu thập và nộp report, server xử lý và tính gate. Một số phép đo đến từ công cụ bên ngoài, ví dụ LCOV cho JS/TS. Bẫy follow-up: cài scanner chưa làm PR tự chặn. Vẫn cần kết nối trạng thái với quy tắc merge hoặc job tiếp theo.

### Q: Static analysis là gì?
> type: fundamental | difficulty: junior | priority: P2 | skills: sonarqube | project: -

**Ngắn:** Static analysis đọc cấu trúc và luồng có thể xảy ra trong mã, không cần chạy app với request thật. Ví dụ, một rule có thể phát hiện nhánh lặp điều kiện. Tôi vẫn dùng test cho output hoặc hành vi ở môi trường thực thi.

**Sâu:** Tùy rule, analyzer có thể dùng AST, thông tin kiểu, luồng điều khiển hoặc luồng dữ liệu. Kết quả phụ thuộc cấu hình và mô hình hỗ trợ. Một lỗi chỉ xảy ra khi bật một cờ runtime là ví dụ cần test hoặc quan sát dù static analysis sạch.

### Q: Code smell là gì?
> type: fundamental | difficulty: junior | priority: P2 | skills: sonarqube, code-review | project: -

**Ngắn:** Code smell là dấu hiệu đoạn mã sẽ khó hiểu hoặc khó sửa, ví dụ nhiều tầng điều kiện lồng nhau. Tôi đọc tác động và hợp đồng thật trước khi refactor để giữ đúng hành vi.

**Sâu:** Trong Standard Experience của SonarQube, code smell là một loại issue về maintainability. MQR trình bày theo software quality. Bẫy follow-up: trùng code không luôn cần abstraction ngay. Hai nhánh giống nhau về cấu trúc có thể thay đổi theo các quy tắc nghiệp vụ riêng.

### Q: Quality gate là gì?
> type: fundamental | difficulty: junior | priority: P2 | skills: sonarqube | project: -

**Ngắn:** Quality gate là tập điều kiện quyết định lần phân tích đạt hay không. Ví dụ, team đặt ngưỡng coverage trên phần code mới. Tôi đọc đúng scope và chỉ số fail trước khi yêu cầu tác giả sửa PR.

**Sâu:** Profile chọn rule theo ngôn ngữ, gate so metric sau analysis. Với PR analysis, chỉ các điều kiện trên new code được áp. Bẫy follow-up: thay profile có thể đổi issue và kết quả gate, dù bản thân ngưỡng gate giữ nguyên.

### Q: Bạn review code theo thứ tự nào?
> type: practical | difficulty: middle | priority: P1 | skills: code-review | project: -

**Ngắn:** Tôi đọc mục đích của PR trước rồi đi qua entry point, dữ liệu đầu vào và side effect. Tôi soi đường lỗi và cách test tái hiện. Với điểm cần sửa, tôi đưa input và tác động cụ thể để tác giả kiểm lại.

**Sâu:** Ưu tiên regression, mất dữ liệu, quyền, hợp đồng API hoặc tương thích. Tách câu hỏi cần làm rõ với vấn đề cần sửa trước merge. Bẫy follow-up: nếu diff quá rộng, yêu cầu giới hạn theo từng thay đổi logic hoặc chỉ rõ cách xác nhận từng phần, vì một lần review tổng thể có thể bỏ qua điểm nối.

### Q: New code trên pull request và trên branch được tính thế nào?
> type: mechanism | difficulty: middle | priority: P2 | skills: sonarqube | project: -

**Ngắn:** Với PR, SonarQube xét phần thay đổi so với target. Với phân tích branch, tôi kiểm definition đang chọn, ví dụ reference branch hoặc previous version. Khi kết quả lạ, tôi so revision, target và lịch sử Git mà job đã checkout.

**Sâu:** Previous version phụ thuộc mốc version của project, còn reference branch là phép so với branch được chỉ định. PR cần target và metadata đủ để xác định phần thay đổi. Bẫy follow-up: tăng project version mỗi lần build có thể đổi mốc baseline nếu dự án dùng previous version.

### Q: Vì sao Jest có coverage nhưng SonarQube không hiển thị?
> type: mechanism | difficulty: middle | priority: P2 | skills: sonarqube | project: -

**Ngắn:** Tôi kiểm Jest đã ghi LCOV, scanner có đọc đúng file và từng đường dẫn trong report có khớp source được scan không. Nếu test và scan ở hai job, tôi so revision và nơi giải nén report ở job scan.

**Sâu:** `sonar.javascript.lcov.reportPaths` dùng cho cả JS và TS. Kiểm scope source và dòng `SF:` trước khi thêm test. Bẫy follow-up: report có line coverage cao vẫn có thể không nhập được nếu các file report chỉ tới mã build hoặc một checkout cũ.

### Q: Scanner thành công nhưng quality gate lại đỏ, vì sao?
> type: production | difficulty: middle | priority: P2 | skills: sonarqube | project: -

**Ngắn:** Có thể scanner mới nộp report thành công. Server còn xử lý nền và tính gate sau đó. Tôi lấy task ID của lần scan, xem trạng thái gate của đúng task rồi cấu hình CI đợi kết quả nếu cần chặn merge.

**Sâu:** Dùng `sonar.qualitygate.wait=true` khi muốn scanner poll và trả lỗi theo gate, hoặc nhận trạng thái qua tích hợp riêng. Phân biệt task xử lý lỗi, timeout chờ và condition fail. Bẫy follow-up: đọc trạng thái mới nhất của project có thể trúng lần phân tích khác đang chạy song song.

### Q: Bạn xử lý cảnh báo false positive thế nào?
> type: follow-up | difficulty: middle | priority: P2 | skills: sonarqube, code-review | project: -

**Ngắn:** Tôi mở rule và lần theo dữ liệu ngay tại vị trí được báo. Nếu có bằng chứng rule không áp dụng, tôi ghi lại lý do và dùng cách đánh dấu của dự án. Nếu rủi ro có thật nhưng hoãn sửa, tôi ghi nhận như một quyết định riêng.

**Sâu:** Bằng chứng có thể là kiểu thực tế được ràng buộc ở upstream, hành vi đã kiểm hoặc analyzer không hiểu được guard. Giữ nguyên phạm vi của lý do đó. Bẫy follow-up: coverage cao và test xanh không tự bác bỏ cảnh báo tĩnh. Cần đối chiếu chính đường dữ liệu mà rule báo.

### Q: PR có gate xanh nhưng bỏ mặc giá trị 0, bạn phản hồi sao?
> type: production | difficulty: middle | priority: P1 | skills: code-review, sonarqube | project: -

**Ngắn:** Tôi viết input tái hiện và kết quả sai: cấu hình 0 đáng lẽ tắt gợi ý, nhưng hàm trả mặc định. Tôi đề nghị giữ đúng hợp đồng và thêm regression test. Gate xanh vẫn chỉ đại diện cho các điều kiện đã cài.

**Sâu:** Kiểm cả giá trị thiếu và giá trị 0. Nếu đây là regression của client hiện tại, nêu caller và tác động để tác giả chọn sửa đúng lớp. Bẫy follow-up: chỉ thay `||` bằng `??` đủ với 0, nhưng contract có thể xử lý riêng `null`, số âm hoặc input sai kiểu.

## cases

### Case: Bước scan upload xong rồi pipeline cho merge quá sớm
> group: process | tech: sonarqube | priority: P2 | project: -

#### Scenario
Case minh họa: Pipeline lab dựa vào exit code scanner để vào bước merge. Project dùng một gate trên new code.

#### Symptom
Job chuyển xanh ngay khi report được nộp. Dashboard sau đó báo gate fail cho đúng lần scan.

#### Root Cause
Scanner chạy với wait tắt và job đọc trạng thái nộp report như kết quả gate.

#### Reproduction
Dùng project lab từ ví dụ 3 và tạo một điều kiện gate chắc chắn fail với thay đổi lab, ví dụ điều kiện trên issue new code với một rule đang bật và issue đã tái hiện. Chạy hai bản trên cùng một commit đã được so với baseline phù hợp. Trước mỗi lượt đối chiếu điều kiện và task ID. Bản trước có thể thoát 0 dù gate cuối đỏ, bản sau thoát khác 0 khi gate fail.

#### Debugging
So thời điểm log upload xong và thời điểm background task hoàn tất. Mở kết quả theo `ceTaskId`.

#### Tools
SonarScanner CLI, scanner metadata và trang Background Tasks.

#### Solution
Cho scanner đợi gate và để exit code truyền đến mức job. Với tích hợp nhận trạng thái riêng, áp chính sách chặn ở nơi đó.

#### Code Before
```bash
sonar-scanner -Dsonar.projectKey=quality-lab \
  -Dsonar.sources=src \
  -Dsonar.javascript.lcov.reportPaths=coverage/lcov.info \
  -Dsonar.qualitygate.wait=false
```

#### Code After
```bash
sonar-scanner -Dsonar.projectKey=quality-lab \
  -Dsonar.sources=src \
  -Dsonar.javascript.lcov.reportPaths=coverage/lcov.info \
  -Dsonar.qualitygate.wait=true
```

#### Trade-off
Chờ trực tiếp dễ nối exit code, nhưng chiếm slot runner trong lúc server xử lý. Tích hợp bất đồng bộ phù hợp nếu đảm bảo ghép đúng task với commit và chặn đúng revision.

#### Prevention
Chạy thử một analysis lab có gate fail để xác nhận merge hoặc deploy không được đi tiếp.

#### Interview Answer
Tôi sẽ phân biệt nộp report và gate đã tính. Tôi gắn kết quả gate với task của đúng commit, rồi kiểm pipeline có chặn được một gate fail thật không.

### Case: LCOV có dữ liệu nhưng trỏ tới thư mục build cũ
> group: testing | tech: sonarqube | priority: P2 | project: -

#### Scenario
Case minh họa: Scanner chỉ index `src`, nhưng report coverage chuyển từ job khác dùng đường dẫn dưới `dist`.

#### Symptom
File LCOV có dòng đã chạy, còn phép đo coverage của `src/label.js` không nhận dữ liệu từ report đó.

#### Root Cause
Field `SF:` chỉ tới `dist/label.js`, nằm ngoài scope phân tích `src`.

#### Reproduction
Trong project lab có file một dòng `src/label.js` chứa `console.log("Saved");`, dùng lần lượt hai nội dung dưới đây cho `coverage/lcov.info`. Scan với `sonar.sources=src` và report path như ví dụ 3. Bản trước không map bản ghi lên file nguồn, bản sau dùng đúng file trong scope. Đây là fixture LCOV để chẩn đoán, phần đếm thực tế cần sinh từ bộ test.

#### Debugging
Mở warning import, đọc mục `SF:` và so với các file được index ở cùng project base directory.

#### Tools
LCOV, scanner log và màn hình source coverage.

#### Solution
Sinh lại report dựa trên source cùng revision, giữ đường dẫn tương thích với checkout của scanner. Fixture chỉ đổi field bị lệch.

#### Code Before
```text
TN:
SF:dist/label.js
DA:1,1
LF:1
LH:1
end_of_record
```

#### Code After
```text
TN:
SF:src/label.js
DA:1,1
LF:1
LH:1
end_of_record
```

#### Trade-off
Sinh report từ source đơn giản hơn chuyển đổi đường dẫn sau build. Nếu test bắt buộc chạy bundle, cấu hình source map phù hợp và kiểm số dòng sau khi remap.

#### Prevention
Lưu report cùng commit ID. So một vài path `SF:` đại diện với source scope khi đổi layout monorepo hoặc tách job.

#### Interview Answer
Tôi sẽ xem scanner có đọc file report rồi mới xem các path bên trong. Khi report ghi dist mà scanner chỉ index src, tôi sửa nguồn xuất coverage để khớp với source được đo.

### Case: Nhánh lưu trữ nằm sau điều kiện đã tiêu thụ cùng trạng thái
> group: state | tech: sonarqube, code-review | priority: P2 | project: -

#### Scenario
Case minh họa: Bảng quản lý có ba nhóm đơn: đang mở, đã lưu trữ và khác. Developer sao chép nhánh đầu để thêm nhóm lưu trữ.

#### Symptom
Đơn có trạng thái `archived` luôn vào nhóm `Other`, còn nhánh `Archive` chưa bao giờ chạy với input chuỗi.

#### Root Cause
Cả hai nhánh kiểm `status === "open"`. Nhánh đầu đã return với mọi string thỏa điều kiện đó.

#### Reproduction
Chạy từng block. So output cho `open`, `archived` và một trạng thái khác. Dòng giữa cho thấy regression.

#### Debugging
Đọc cả hai điều kiện rồi so bảng ánh xạ trạng thái dự kiến. Rule S1862 của SonarJS có thể khoanh điều kiện lặp trong chuỗi `if/else if`, còn giá trị đúng cần lấy từ hợp đồng. [SonarJS, S1862](https://github.com/SonarSource/SonarJS/blob/master/packages/analysis/src/jsts/rules/S1862/rule.ts)

#### Tools
Node, bảng trạng thái và báo cáo rule nếu profile bật rule tương ứng.

#### Solution
Sửa literal của nhánh Archive thành trạng thái trong hợp đồng.

#### Code Before
```js run
function bucket(status) {
  if (status === "open") return "Open";
  else if (status === "open") return "Archive";
  return "Other";
}
for (const status of ["open", "archived", "cancelled"]) {
  console.log(status, bucket(status));
}
```
```output
open Open
archived Other
cancelled Other
```

#### Code After
```js run
function bucket(status) {
  if (status === "open") return "Open";
  else if (status === "archived") return "Archive";
  return "Other";
}
for (const status of ["open", "archived", "cancelled"]) {
  console.log(status, bucket(status));
}
```
```output
open Open
archived Archive
cancelled Other
```

#### Trade-off
Hai nhánh đơn giản dễ kiểm. Khi bảng trạng thái có thêm nhiều hàng, một map có thể dễ đối chiếu hơn nếu fallback và cách xử lý key lạ vẫn rõ.

#### Prevention
Khi thêm enum hoặc mapping, thêm một hàng test cho trạng thái mới và giữ ca trạng thái lạ.

#### Interview Answer
Tôi dùng cảnh báo lặp để tìm hai điều kiện, rồi đối chiếu enum nghiệp vụ. Archive phải nhận archived, nên tôi sửa literal và kiểm lại output từng nhóm.

### Case: Bản xem trước sắp xếp lại danh sách mà caller đang giữ
> group: reliability | tech: code-review | priority: P1 | project: -

#### Scenario
Case minh họa: Bản xem trước in các mục theo tên. Caller vẫn cần giữ thứ tự do người dùng sắp trong editor.

#### Symptom
Preview in đúng thứ tự chữ cái. Sau đó editor cũng đọc được thứ tự đã sắp khi dùng lại mảng ban đầu.

#### Root Cause
`sort()` sắp xếp tại chỗ. Hàm xem trước nhận và sửa cùng mảng mà editor còn dùng.

#### Reproduction
Chạy từng block trên Node 22. So dòng `preview` với dòng `editor`. Cả hai bản cho preview `A,B`, nhưng chỉ bản sau giữ editor ở thứ tự `B,A`.

#### Debugging
Theo reference từ caller vào preview. So snapshot của mảng trước và sau lời gọi. Nếu preview đúng mà caller đổi dữ liệu, ưu tiên kiểm phép ghi tại chỗ.

#### Tools
Node, breakpoint ở caller và một assertion trên mảng gốc sau khi gọi preview.

#### Solution
Dùng `toSorted()` để lấy mảng đã sắp riêng, giữ nguyên bản gốc và comparator.

#### Code Before
```js run
function preview(items) {
  return items.sort().join(",");
}
const editor = ["B", "A"];
console.log("preview:", preview(editor));
console.log("editor:", editor.join(","));
```
```output
preview: A,B
editor: A,B
```

#### Code After
```js run
function preview(items) {
  return items.toSorted().join(",");
}
const editor = ["B", "A"];
console.log("preview:", preview(editor));
console.log("editor:", editor.join(","));
```
```output
preview: A,B
editor: B,A
```

#### Trade-off
`toSorted()` tạo một mảng mới và chỉ sao chép nông. Với mảng object, cần kiểm riêng việc sửa property trên các object vẫn dùng chung. Runtime cũ có thể cần `[...items].sort()`.

#### Prevention
Test cả nội dung preview và thứ tự caller giữ sau lời gọi. Với TypeScript, nhận `readonly` array khi hợp đồng cấm hàm sửa mảng.

#### Interview Answer
Tôi sẽ chỉ ra rằng preview nhìn đúng nhưng editor bị đổi thứ tự. Tôi đề nghị sắp trên mảng mới rồi kiểm cả kết quả preview và dữ liệu editor giữ.

## cv-mapping

| Skill | CV Section | Project | Evidence | Evidence Level | Interview Application |
|---|---|---|---|---|---|
| SonarQube | Technical Skills + Engineering Productivity | Engineering Productivity | Viết agent skills và local rules dựa trên SonarQube và quy tắc phong cách JavaScript/TypeScript. | Có minh chứng dự án | Nêu cách chuyển một rule đã dùng thật thành hướng dẫn có thể kiểm. Cấu hình gate trong bài là kiến thức bổ trợ phỏng vấn. |
| Code Review | Technical Skills + Experience | Smart Hub, Engineering Productivity | Review frontend ở Smart Hub. Review và merge pull request trong công việc chung, review diff khi giao agent viết code. | Có minh chứng dự án | Kể một nhận xét review thực tế và bằng chứng xác nhận bản sửa. Review code sinh bởi agent xem bài 10.4. |

## english

### EN: What does static analysis look at?

**VI:** Static analysis xem xét gì?

**Answer:** It looks at the source code and how parts of the code fit together. It can find patterns such as two branches that use the same condition.

**Answer VI:** Nó xem mã nguồn và cách các phần code nối với nhau. Nó có thể tìm mẫu như hai nhánh dùng cùng điều kiện.

**Vocabulary:** pattern /ˈpætɚn/ mẫu, condition /kənˈdɪʃən/ điều kiện

**Grammar:** `Such as + ví dụ` nêu một trường hợp thuộc nhóm trước đó.

### EN: What is the difference between a quality profile and a quality gate?

**VI:** Quality profile và quality gate khác nhau thế nào?

**Answer:** A profile selects the rules for a language. A gate checks the results against the conditions for the project.

**Answer VI:** Profile chọn các rule cho một ngôn ngữ. Gate so kết quả với điều kiện của dự án.

**Vocabulary:** profile /ˈproʊfaɪl/ bộ cấu hình, against /əˈɡɛnst/ đối chiếu với

**Grammar:** `Check X against Y` nghĩa là đối chiếu X với tiêu chí Y.

### EN: Why set a quality gate on new code?

**VI:** Vì sao đặt quality gate trên new code?

**Answer:** It gives the team a clear check for the code it is changing now. The team can track old issues and plan time to fix them.

**Answer VI:** Việc đó cho team tiêu chí kiểm rõ cho phần code đang sửa. Team có thể theo dõi issue cũ và lên thời gian xử lý.

**Vocabulary:** track /træk/ theo dõi, issue /ˈɪʃu/ vấn đề được báo

**Grammar:** `The code it is changing` dùng hiện tại tiếp diễn để chỉ phần đang được sửa.

### EN: Why can a successful scan still lead to a failed gate?

**VI:** Vì sao scan thành công vẫn có thể cho gate fail?

**Answer:** The scanner can finish after sending the report. The server still needs to process it and check the gate conditions.

**Answer VI:** Scanner có thể hoàn tất sau khi gửi report. Server vẫn cần xử lý report và kiểm các điều kiện gate.

**Vocabulary:** report /rɪˈpɔrt/ báo cáo, process /ˈprɑˌsɛs/ xử lý

**Grammar:** `After + V-ing` chỉ thứ tự thực hiện.

### EN: How do you write a useful code review comment?

**VI:** Bạn viết nhận xét code review có ích thế nào?

**Answer:** I give a small example that shows the problem. I explain the expected result and ask for a test that covers the example.

**Answer VI:** Tôi đưa ví dụ nhỏ cho thấy vấn đề. Tôi giải thích kết quả mong đợi và đề nghị thêm một test bao phủ ví dụ đó.

**Vocabulary:** expected /ɪkˈspɛktɪd/ được mong đợi, cover /ˈkʌvɚ/ bao phủ

**Grammar:** `Ask for + danh từ` dùng khi đề nghị một thứ cụ thể.

### EN: What would you check if coverage was missing from the report?

**VI:** Bạn kiểm gì nếu báo cáo thiếu coverage?

**Answer:** I would check that the test job created the LCOV file. Then I would compare the paths in that file with the source files that the scanner found.

**Answer VI:** Tôi sẽ kiểm job test đã tạo LCOV chưa. Sau đó tôi so đường dẫn trong file với các file nguồn scanner đã tìm được.

**Vocabulary:** missing /ˈmɪsɪŋ/ bị thiếu, compare /kəmˈpɛr/ so sánh

**Grammar:** `Compare X with Y` nêu hai đối tượng đem so.

## quick-review

### Key concepts

- Quality profile chọn rule, issue chỉ vị trí phát hiện, gate so metric với điều kiện đã cấu hình. Static analysis và coverage dùng các nguồn bằng chứng khác nhau.
- PR xét new code theo target. Branch dùng định nghĩa baseline phù hợp. Cổng new code bảo vệ phần đang sửa, còn số overall hỗ trợ quyết định cải thiện dài hạn.

### Mechanisms

- Scanner nộp report. Server xử lý nền, tính gate và trả trạng thái qua tích hợp hoặc cơ chế đợi. Ghép đúng task ID với commit khi kiểm.
- JS/TS coverage đến từ LCOV do công cụ test sinh. Report path và từng source path bên trong phải khớp workspace và scope.

### Common mistakes

- Thấy scanner thành công rồi cho merge. Chỉ mở cổng khi có kết quả gate thuộc chính lần phân tích cần kiểm.
- Đánh dấu false positive chỉ vì lỗi khó sửa. Kiểm bằng chứng của rule, tách trường hợp chấp nhận vi phạm đã biết theo chính sách.
- Thấy gate xanh và bỏ qua giá trị biên của hợp đồng, như missing, false, chuỗi rỗng hoặc 0 có nghĩa riêng.

### Production solutions

- Review issue bằng rule ID, vị trí liên quan và input nhỏ. Xác nhận bản sửa bằng regression test hoặc phân tích lại cùng scope.
- Với PR nhỏ có coverage thấp nhưng gate xanh, kiểm condition, baseline và fudge factor trước khi thay profile.
- Viết review comment có tác động, input tái hiện và kết quả mong đợi. Ghi rõ điều gì cần xác nhận trước merge.

### Interview keywords

- AST, data flow, code smell, quality profile, quality gate, new code, LCOV, background task, false positive.

### Câu hỏi đào sâu

- Nếu PR đổi target sang release branch, bằng chứng nào cho thấy new code và gate đang dùng target mới?
- Nếu thêm test làm coverage tăng mà vẫn bỏ lọt lỗi của giá trị biên, bạn sửa input hay assertion nào để test đỏ trước bản sửa?
