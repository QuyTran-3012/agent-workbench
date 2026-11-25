# Hướng dẫn quản lý nội dung Engineering Studio

Tài liệu hướng dẫn chi tiết cách chỉnh sửa, thêm bài học, thêm lab, đồng bộ nội dung từ nguồn và cấu hình hiển thị cho module Engineering Studio trong `personal-workspace`.

---

## Cấu trúc thư mục

Toàn bộ dữ liệu nội dung của Engineering Studio nằm tại `personal-workspace/app/content/engineering-studio/`:

```
personal-workspace/app/content/engineering-studio/
├── course.yaml          # Nguồn chuẩn duy nhất (catalog) định nghĩa cấp độ, nhóm, bài học, capstone, tài liệu và luật chia tab
├── lessons/             # Markdown của 63 bài học (01-*.md đến 63-*.md)
├── quizzes/             # Quiz theo ID bài: 01.json, 02.json, ...
├── examples/            # Ví dụ JavaScript chạy được theo ID bài
├── labs/                # Manifest simulation hoặc stepper
├── capstones/           # Markdown các bài tập lớn/dự án tổng hợp (01-*.md đến 12-*.md)
└── resources/           # Tài liệu tham khảo, mẫu tài liệu (debugging-checklist.md, adr-template.md, ...)
```

---

## Nguồn nội dung và phạm vi đồng bộ

Bài 47–63 được chuyển từ menu Roadmap cũ sang Engineering Studio trong T7: bài 47–57 về System Design, bài 58–63 về Design System. Capstone 11–12 và glossary cũng được nhập trong đợt này. Menu Roadmap đã được gộp vào Engineering Studio; các file Markdown đã chuyển là nguồn nội dung để biên tập trực tiếp, không chạy lại bước chuyển đổi để ghi đè bản đã sửa.

Bài 01–46 vẫn được script sync ghi đè từ nguồn ngoài. Khi cần cập nhật nội dung các bài này lâu dài, sửa ở nguồn rồi đồng bộ; không chèn liên kết ngược bằng tay vào bản trong app. Với bài 47–63, sửa Markdown trong app và giới hạn phạm vi sync ở 01–46 để bảo vệ nội dung đã biên tập.

Resource `learning-map` (`resources/learning-map.md`) chứa bảng **bài cũ → bài mới liên quan**, giúp tìm phần mở rộng mà không sửa bài 01–46. Mỗi bài 47–63 có mục `## Liên quan` ở cuối với liên kết đến bài nền tảng. Dùng route `/engineering-studio/lessons/NN` cho liên kết bài học và cập nhật learning-map khi đổi quan hệ giữa các bài. Resource được khai báo trong `resources` của `course.yaml`.

## Sửa một bài

1. Mở trực tiếp file bài học tương ứng trong thư mục `personal-workspace/app/content/engineering-studio/lessons/` (ví dụ `22-event-driven-architecture.md`).
2. Chỉnh sửa nội dung Markdown, code snippet hoặc sơ đồ Mermaid.
3. Lưu file và tải lại (refresh) trình duyệt tại trang bài học. Hệ thống đọc trực tiếp từ file Markdown trên ổ đĩa, không cần bước import hay build lại.

---

## Nhận đợt mới hoặc bản sửa từ nguồn

Khi có đợt bài mới hoặc bản sửa từ thư mục nguồn bên ngoài, sử dụng script CLI `sync-content.ts` thông qua npm script trong `personal-workspace/app`.

### 1. Luôn chạy thử với `--dry-run` trước
Kiểm tra danh sách bài thêm mới, cập nhật, giữ nguyên hoặc bỏ qua trước khi ghi đè vào đĩa. Với nội dung hiện có, luôn giới hạn `--from 1 --to 46` để giữ bản Markdown 47–63 đã biên tập (riêng đợt 1 dùng `--from 1 --to 14`, xem mục 3):

```bash
cd personal-workspace/app
npm run engineering-studio:sync -- --source /path/to/source-folder --from 1 --to 46 --dry-run
```

### 2. Chạy đồng bộ thật
Sau khi kiểm tra kết quả dry run chính xác, bỏ cờ `--dry-run`:

```bash
cd personal-workspace/app
npm run engineering-studio:sync -- --source /path/to/source-folder --from 1 --to 46
```

### 3. Lưu ý với Đợt 1 (Batch 1)
Đợt 1 gồm các bài từ bài 01 đến 14, bắt buộc phải dùng cờ `--from 1 --to 14` để giới hạn phạm vi đồng bộ:

```bash
cd personal-workspace/app
npm run engineering-studio:sync -- --source /path/to/source-folder --from 1 --to 14
```

### 4. Đồng bộ cả Capstone và Resources
Nếu thư mục nguồn chứa cả Capstone (`Capstone-NN-*.md`) và tài liệu tham khảo (trong thư mục `RESOURCES/*.md`), cờ `--include-extras` sẽ nhập cả các nội dung đó. Chỉ dùng khi đã kiểm tra dry-run và bảo đảm không ghi đè capstone 11–12, glossary hoặc learning-map đã biên tập; `--from`/`--to` chỉ giới hạn bài học:

```bash
cd personal-workspace/app
npm run engineering-studio:sync -- --source /path/to/source-folder --from 1 --to 46 --include-extras
```

> **Cơ chế hoạt động của script:**
> - Quét đệ quy thư mục nguồn tìm file theo định dạng `Bai-(\d+)-(.+)\.md`.
> - Chuẩn hóa tên file đích thành `lessons/NN-<tên-kebab-case>.md`.
> - Tự động nhận diện định dạng phân đoạn (`format: numbered` nếu đủ 14 mục đánh số `1.` đến `14.`, ngược lại là `format: named`).
> - Cập nhật mục vào `course.yaml` theo đúng nhóm và cấp độ, đồng thời **giữ nguyên tiêu đề đã sửa bằng tay** và đường dẫn `lab:` nếu đã khai báo trước đó.
> - Tuyệt đối không thay đổi hay xóa file trong thư mục nguồn.

---

## Thêm bài mới

Để thêm một bài mới sau 63 (ví dụ bài 64):

- **Cách 1: Qua script sync**
  1. Đặt file `Bai-64-ten-bai-hoc.md` vào thư mục nguồn.
  2. Đảm bảo nhóm chứa bài 64 đã có sẵn trong `course.yaml` với `range` bao gồm số 64 (ví dụ `range: "64-67"`).
  3. Chạy lệnh `npm run engineering-studio:sync -- --source <thư_mục_nguồn> --from 64 --to 64`.

- **Cách 2: Thêm thủ công**
  1. Tạo file Markdown mới trong `personal-workspace/app/content/engineering-studio/lessons/64-ten-bai-hoc.md`.
  2. Mở `personal-workspace/app/content/engineering-studio/course.yaml`, tìm đến nhóm phù hợp và thêm mục:
     ```yaml
     - id: "64"
       title: Tên Bài Học
       file: lessons/64-ten-bai-hoc.md
       format: numbered # hoặc "named" tùy theo cách tổ chức tiêu đề ##
     ```
  3. Điều chỉnh lại trường `range` của nhóm đó trong `course.yaml` nếu bài mới vượt khoảng hiện tại.

---

## Thêm nhóm hoặc cấp mới

Script sync không bao giờ tự tạo nhóm hay cấp độ mới khi gặp id bài chưa được định nghĩa (sẽ dừng và báo lỗi: `No group found in course.yaml for lesson id "...". Never invent groups.`).

Nếu bài mới thuộc nhóm hoặc cấp độ mới:
1. Mở `personal-workspace/app/content/engineering-studio/course.yaml`.
2. Định nghĩa cấp độ (`levels`) hoặc nhóm (`groups`) mới:
   ```yaml
   levels:
     - id: staff-architect
       title: Staff Architect
       groups:
         - id: custom-domain-systems
           numeral: XIII
           title: "Custom Domain Systems"
           range: "47-50"
           lessons: []
   ```
3. Sau khi khai báo nhóm trong `course.yaml`, tiến hành chạy sync hoặc thêm bài học vào nhóm.

---

## Thêm quiz

Tạo `app/content/engineering-studio/quizzes/NN.json`, với `lessonId` trùng ID hai chữ số của bài. Hợp đồng nằm ở `app/src/modules/engineering-studio/quiz/schema.ts`; không cần thêm trường quiz vào catalog. Người học làm **toàn bộ câu theo thứ tự trong file**, nên sắp từ dễ đến khó và xen kẽ ba loại:

- `single`: câu lý thuyết độc lập, bốn đáp án với một đáp án đúng; `answer` là chỉ số bắt đầu từ **0**.
- `translate`: `promptVi` là nghĩa tiếng Việt, `accepted` chứa thuật ngữ tiếng Anh và các biến thể thực sự được dùng. Bộ chấm chuẩn hóa chữ hoa, khoảng trắng và mạo từ đầu câu; cần khai báo riêng biến thể dấu gạch nối nếu chấp nhận chúng. `hint` là gợi ý tùy chọn.
- `grammar`: các lựa chọn là câu tiếng Anh, chỉ một câu đúng ngữ pháp theo mẫu của bài; `answer` cũng bắt đầu từ 0.

Mỗi `id` phải duy nhất trong quiz. `passScore` nằm trong 0–1 (mặc định 0.8). Mỗi `explanation` dài 1–3 câu: giải thích đáp án đúng và phân biệt với nhầm lẫn dễ mắc; câu ngữ pháp phải gọi tên quy tắc.

Ví dụ tối thiểu minh họa cả ba loại (quiz thực tế cần 20–30 câu, đủ mọi hàng từ vựng; bài 47–63 dùng 2–4 câu ngữ pháp, còn pilot T5 có thể dùng 4–6 câu):

```json
{
  "lessonId": "02",
  "title": "Ôn tập bất đồng bộ",
  "passScore": 0.8,
  "questions": [
    {
      "id": "async-return",
      "kind": "single",
      "prompt": "Hàm async trả về loại giá trị nào khi return 1?",
      "choices": ["Promise fulfilled với giá trị 1", "Số 1 trực tiếp", "Luôn undefined", "Callback"],
      "answer": 0,
      "explanation": "Hàm async luôn trả về Promise, ở đây được fulfilled với giá trị 1. return 1 không làm bên gọi nhận số 1 trực tiếp."
    },
    {
      "id": "event-loop-term",
      "kind": "translate",
      "promptVi": "Vòng lặp sự kiện",
      "accepted": ["event loop", "event-loop"],
      "explanation": "Event loop điều phối việc thực thi công việc theo quy tắc của host. Callback là hàm được gọi lại, không phải tên của cơ chế điều phối."
    },
    {
      "id": "conditional-modal",
      "kind": "grammar",
      "prompt": "Chọn câu đúng theo mẫu If + hiện tại đơn, S + should + động từ nguyên mẫu.",
      "choices": ["If a request fails, we should retry it.", "If a request fail, we should retry it.", "If a request fails, we should retries it."],
      "answer": 0,
      "explanation": "Câu điều kiện với modal dùng hiện tại đơn ở mệnh đề if và should + động từ nguyên mẫu ở mệnh đề chính. Request là số ít nên dùng fails; sau should phải là retry, không phải retries."
    }
  ]
}
```

Pilot bài 22 có 20 thuật ngữ: dùng 20 câu dịch, 6 câu lý thuyết và 4 câu ngữ pháp để giữ tổng 30 câu. Các bài 01–03 có thể dành khoảng 10 câu cho lý thuyết.

## Thêm ví dụ chạy được

Tạo `app/content/engineering-studio/examples/NN.json` theo `app/src/modules/engineering-studio/examples/schema.ts`. Mỗi bài có 2–3 ví dụ độc lập, `id` duy nhất và `language: "javascript"`. `code` dài tối đa 8.000 ký tự; chỉ dùng API có trong sandbox, không truy cập mạng hoặc DOM. Dùng chuỗi hoặc giá trị đơn giản trong console để tránh khác biệt cách in object giữa các môi trường.

`expectedOutput` là mảng **đúng từng dòng** chương trình in, không thêm dấu nhắc console. Chạy từng đoạn bằng Node 22 trước khi lưu và chọn API có thứ tự giống trình duyệt: tránh `process.nextTick`, `setImmediate` và giả định về thời điểm paint. `flow` giải thích các bước theo thứ tự thực thi; `line` tùy chọn đếm từ 1, `output` tùy chọn là dòng in tại bước đó.

```json
{
  "lessonId": "02",
  "examples": [
    {
      "id": "microtask-after-script",
      "title": "Microtask đợi script",
      "description": "Microtask chỉ chạy sau phần đồng bộ hiện tại.",
      "language": "javascript",
      "code": "queueMicrotask(() => console.log(\"sau\"));\nconsole.log(\"trước\");",
      "expectedOutput": ["trước", "sau"],
      "flow": [
        {"line": 1, "note": "Đăng ký callback; chưa in dòng nào."},
        {"line": 2, "output": "trước", "note": "Lệnh đồng bộ chạy trước."},
        {"line": 1, "output": "sau", "note": "Stack trống, microtask được chạy."}
      ]
    }
  ]
}
```

## Các dạng lab

Mỗi lab là `app/content/engineering-studio/labs/NN-english-kebab-case.json`, theo `app/src/modules/engineering-studio/lab/manifest.ts`. `labId` không rỗng, `lessonId` là ID hai chữ số, `title` là tên hiển thị và `assertions` liệt kê tiêu chí kiểm chứng. Gắn lab vào đúng bài trong `course.yaml` bằng một dòng:

```yaml
            lab: labs/02-async-flow.json
```

| Dạng | Khi dùng | Khai báo và dữ liệu mỗi bước |
|---|---|---|
| `simulation` | Luồng qua API, database, queue, worker; thực hành lỗi và retry | `nodes`, `edges`, `allowedActions`, `failurePoints`; bước dùng `nodeId`, `type: "node.status.changed"`, `status`, `log` |
| `stepper` + `state` | Soi stack, queue, bộ nhớ hoặc giá trị biến | Khai báo `panels`; bước dùng `panels` là ảnh chụp trạng thái theo ID panel |
| `stepper` + `sequence` | Theo dõi thông điệp giữa các thành phần | Khai báo `actors`; bước dùng `message: {from, to, label, kind?}` |
| `stepper` + `state-machine` | Vòng đời, trạng thái hợp lệ, chuyển trạng thái theo sự kiện | Khai báo `states`, tùy chọn `initialState`, `transitions`; bước dùng `state`, `event` |
| `stepper` + `timeline` | So sánh thời gian công việc, phần chồng lấp, ngân sách frame | Khai báo `tracks`, tùy chọn `frameBudgetMs`; bước dùng `bars: [{track, start, end, label, tone?}]` |

Mọi `seq` bắt đầu từ 1 và tăng ngặt. Stepper có 1–30 bước với `note` bắt buộc. Các định nghĩa panel, actor, state và track có `id` duy nhất, mọi tham chiếu phải tồn tại. Chỉ khai báo các trường thuộc view đang dùng: ví dụ `state` không khai báo `actors`, `states`, `tracks`, `message` hoặc `bars`.

Panel `stack`, `queue`, `list` nhận mảng chuỗi; `kv` nhận object ánh xạ chuỗi sang chuỗi; `value` nhận một chuỗi. Mỗi bước nên có ảnh chụp đầy đủ các panel để tránh hiểu nhầm việc giữ trạng thái bước trước. Trong pilot event loop, stack ghi từ đáy tới đỉnh, queue ghi theo thứ tự sẽ lấy ra.

Cả hai mode hỗ trợ `code: {language, source, highlight?}`; `highlight` ánh xạ **chuỗi seq** sang danh sách số dòng đếm từ 1 trong source. Đây là mã minh họa cho kịch bản, lab không tự thực thi mã. `console` trong mỗi bước chỉ chứa các dòng **mới** (tối đa 20 dòng, mỗi dòng tối đa 500 ký tự); giao diện tích lũy chúng theo tiến trình, không chép lại toàn bộ lịch sử ở mỗi bước.

Ví dụ simulation tối thiểu; xem `labs/22-event-driven.json` cho luồng đầy đủ có lỗi và retry:

```json
{
  "labId": "queue-demo", "lessonId": "22", "title": "Đưa công việc vào hàng đợi",
  "mode": "simulation",
  "nodes": [{"id": "queue", "type": "queue", "label": "Hàng đợi"}],
  "edges": [], "allowedActions": ["start", "next", "reset"], "failurePoints": [],
  "steps": [{"seq": 1, "nodeId": "queue", "type": "node.status.changed", "status": "completed", "log": "Đã xếp công việc", "console": ["Công việc đang chờ"]}],
  "assertions": ["Công việc đã vào hàng đợi."]
}
```

Ví dụ `state` tối thiểu, kèm `predict` để hỏi dự đoán từ trạng thái hiện tại trước khi sang bước tiếp:

```json
{
  "labId": "queue-state", "lessonId": "02", "title": "Dự đoán microtask",
  "mode": "stepper", "view": "state",
  "panels": [{"id": "micro", "label": "Hàng đợi microtask", "kind": "queue"}],
  "steps": [
    {"seq": 1, "note": "Script đã kết thúc, một microtask đang chờ.", "panels": {"micro": ["in xong"]}, "predict": {"question": "Dòng nào in tiếp?", "choices": ["xong", "bắt đầu"], "answer": 0, "explanation": "Callback microtask sẽ in xong. Bắt đầu đã được in trước đó trong script."}},
    {"seq": 2, "note": "Microtask đã chạy xong.", "panels": {"micro": []}, "console": ["xong"]}
  ],
  "assertions": ["Microtask được lấy khỏi hàng đợi."]
}
```

`predict` dùng được trong cả bốn stepper view: `question`, 2–4 `choices`, `answer` là chỉ số từ 0 và `explanation` giải thích lựa chọn. Đặt câu hỏi ở bước ngay trước kết quả cần đoán, không để console của chính bước đó lộ đáp án.

Các view còn lại, mỗi ví dụ dưới đây là một manifest tối thiểu độc lập:

```json
{
  "labId": "request-sequence", "lessonId": "22", "title": "Yêu cầu tạo việc",
  "mode": "stepper", "view": "sequence",
  "actors": [{"id": "ui", "label": "Giao diện"}, {"id": "api", "label": "Máy chủ"}],
  "steps": [{"seq": 1, "note": "Giao diện gửi yêu cầu.", "message": {"from": "ui", "to": "api", "label": "Tạo công việc", "kind": "request"}}],
  "assertions": ["Máy chủ nhận yêu cầu từ giao diện."]
}
```

```json
{
  "labId": "job-state-machine", "lessonId": "22", "title": "Vòng đời công việc",
  "mode": "stepper", "view": "state-machine",
  "states": [{"id": "queued", "label": "Đang chờ"}, {"id": "running", "label": "Đang chạy", "tone": "ok"}],
  "initialState": "queued",
  "transitions": [{"from": "queued", "to": "running", "event": "Nhận việc"}],
  "steps": [{"seq": 1, "note": "Worker nhận công việc từ hàng đợi.", "event": "Nhận việc", "state": "running"}],
  "assertions": ["Nhận việc chuyển queued sang running."]
}
```

```json
{
  "labId": "render-timeline", "lessonId": "03", "title": "Thời gian dựng khung hình",
  "mode": "stepper", "view": "timeline", "frameBudgetMs": 16.7,
  "tracks": [{"id": "main", "label": "Luồng chính"}],
  "steps": [{"seq": 1, "note": "Đoạn script giả lập chiếm 8 ms.", "bars": [{"track": "main", "start": 0, "end": 8, "label": "Chạy script", "tone": "ok"}]}],
  "assertions": ["Đoạn script nằm trong ngân sách khung hình giả định."]
}
```

Với timeline, dùng cùng một đơn vị thời gian (thường là ms); `end >= start`. `tone` ở state hoặc bar chỉ nhận `ok`, `warn`, `error`. Mô phỏng render bằng log phải nói rõ đây là mô hình, không phải phép đo paint thật.

---

## Đổi cách chia tab (`tabRules`)

Giữ nguyên văn bản các tiêu đề `##` đã có khi biên tập bài: đổi tiêu đề có thể làm mục chuyển sang tab khác. Mục `## Liên quan` không khớp luật hiện tại nên hiển thị ở tab nội dung; tài liệu liên kết ngược nằm trong resource learning-map.

Cấu hình `tabRules` ở cuối file `course.yaml` xác định cách các đề mục cấp 2 (`##`) trong bài học được phân phối vào các tab hiển thị (`Nội dung bài học`, `Code mẫu`, `Bài thực hành`, `Quiz`, `Tài liệu tham khảo`):

- **Định dạng `numbered`** (dành cho bài 15–46 có cấu trúc 14 mục chuẩn cố định):
  Cấu hình mảng số thứ tự mục đưa vào tab tương ứng:
  ```yaml
  tabRules:
    numbered:
      code: [ 4 ]          # Mục 4. ... đưa vào tab Code mẫu
      practice: [ 7 ]      # Mục 7. ... đưa vào tab Bài thực hành
      quiz: [ 10 ]         # Mục 10. ... đưa vào tab Quiz
      references: [ 12 ]   # Mục 12. ... đưa vào tab Tài liệu tham khảo
  ```
  Tất cả các mục còn lại tự động thuộc về tab `Nội dung bài học` (`content`).

- **Định dạng `named`** (dành cho bài 01–14 và 47–63 với tiêu đề chữ tự do):
  Danh sách luật biểu thức chính quy (regex), kiểm tra theo thứ tự từ trên xuống dưới (khớp luật nào đầu tiên sẽ gán vào tab đó, không phân biệt hoa thường):
  ```yaml
  tabRules:
    named:
      - { tab: quiz, pattern: "kiểm tra|quiz" }
      - { tab: code, pattern: "^(\\d+\\.\\s*)?code" }
      - { tab: practice, pattern: "thực hành|debugging lab|deliverables" }
      - { tab: references, pattern: "tài liệu tham khảo|further reading|nguồn" }
  ```

---

## Kiểm tra sau khi sửa

Sau khi sửa file nội dung, thêm bài mới, cập nhật `course.yaml` hoặc thêm lab manifest, chạy suite kiểm thử nội dung từ thư mục `personal-workspace/app`:

```bash
cd personal-workspace/app
npx vitest run src/modules/engineering-studio/content-pilot.test.ts src/modules/engineering-studio/catalog.test.ts
npm run typecheck
```

Gate pilot kiểm tra mọi JSON trong `quizzes/`, `examples/`, `labs/` bằng schema tương ứng, đối chiếu `lessonId` với tên file và kiểm tra các đường dẫn lab trong catalog. Typecheck kiểm tra kiểu của ứng dụng. Gate này không thực thi `code` của ví dụ hoặc lab: phải tự chạy từng đoạn bằng Node 22 và đối chiếu output.

Các kiểm tra catalog/nội dung liên quan gồm:
1. `course.yaml` đúng định dạng catalog schema.
2. Mọi file bài học, capstone và tài liệu được tham chiếu đều có mặt trên ổ đĩa.
3. Số lượng dấu mở/đóng khối mã (code fence ` ``` `) trong mỗi file Markdown là số chẵn.
4. Mọi file lab JSON manifest đều hợp lệ (ID node duy nhất, cạnh kết nối và failure points trỏ tới node hợp lệ, số thứ tự step tăng ngặt từ 1, lessonId khớp với bài học).

---

## Lỗi thường gặp

1. **`No group found in course.yaml for lesson id "...". Never invent groups.`**
  - **Nguyên nhân**: Script sync gặp bài học có ID không nằm trong `range` (ví dụ `range: "01-03"`) của bất kỳ nhóm nào trong `course.yaml`.
  - **Khắc phục**: Mở `course.yaml`, kiểm tra bài đó thuộc nhóm nào và mở rộng `range` của nhóm (ví dụ đổi `"01-03"` thành `"01-04"`), hoặc thêm nhóm mới nếu là cụm bài mới.

2. **Missing file (`ENOENT: no such file or directory`)**
  - **Nguyên nhân**: Trong `course.yaml` có khai báo đường dẫn `file: lessons/...`, `capstones/...`, `resources/...` hoặc `lab: labs/...` nhưng file thực tế chưa được tạo hoặc sai tên/đường dẫn.
  - **Khắc phục**: Kiểm tra lại chính xác tên file trên đĩa và đường dẫn khai báo trong `course.yaml`.

3. **Unclosed code fence (Lỗi test code fences)**
  - **Nguyên nhân**: Test báo lỗi số lượng dòng bắt đầu bằng ` ``` ` là số lẻ, nghĩa là có khối code trong file Markdown mở nhưng quên đóng, hoặc bị gõ thừa/thiếu ký tự backtick.
  - **Khắc phục**: Mở file Markdown bị báo lỗi, tìm kiếm các khối code và đảm bảo mỗi khối ` ``` ` mở đều có ` ``` ` đóng tương ứng.

4. **Manifest validation errors (`Failed to parse lab manifest: ...`)**
  - **Nguyên nhân**: File JSON manifest lab không thỏa mãn schema:
    - `Duplicate node id`: Trùng lặp ID node.
    - `Duplicate edge id`: Trùng lặp ID edge.
    - `Edge source/target references non-existent node`: Cạnh kết nối trỏ tới nodeId không tồn tại trong `nodes`.
    - `Step seq must start from 1`: Bước đầu tiên có `seq` khác 1.
    - `Step seq must be strictly increasing`: Thứ tự `seq` của các bước không tăng dần đều ngặt.
    - `Failure point nodeId references non-existent node`: Điểm sự cố trỏ vào nodeId không tồn tại.
  - **Khắc phục**: Kiểm tra thông báo chi tiết từ Zod error trong test và sửa lại các trường tương ứng trong file JSON.
