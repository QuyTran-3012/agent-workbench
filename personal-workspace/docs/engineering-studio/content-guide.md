# Hướng dẫn quản lý nội dung Engineering Studio

Tài liệu hướng dẫn chi tiết cách chỉnh sửa, thêm bài học, thêm lab, đồng bộ nội dung từ nguồn và cấu hình hiển thị cho module Engineering Studio trong `personal-workspace`.

---

## Cấu trúc thư mục

Toàn bộ dữ liệu nội dung của Engineering Studio nằm tại `personal-workspace/app/content/engineering-studio/`:

```
personal-workspace/app/content/engineering-studio/
├── course.yaml          # Nguồn chuẩn duy nhất (catalog) định nghĩa cấp độ, nhóm, bài học, capstone, tài liệu và luật chia tab
├── lessons/             # Markdown của 46 bài học (01-*.md đến 46-*.md)
├── labs/                # File JSON manifest mô phỏng lab (ví dụ: 22-event-driven.json)
├── capstones/           # Markdown các bài tập lớn/dự án tổng hợp (01-*.md đến 10-*.md)
└── resources/           # Tài liệu tham khảo, mẫu tài liệu (debugging-checklist.md, adr-template.md, ...)
```

---

## Sửa một bài

1. Mở trực tiếp file bài học tương ứng trong thư mục `personal-workspace/app/content/engineering-studio/lessons/` (ví dụ `22-event-driven-architecture.md`).
2. Chỉnh sửa nội dung Markdown, code snippet hoặc sơ đồ Mermaid.
3. Lưu file và tải lại (refresh) trình duyệt tại trang bài học. Hệ thống đọc trực tiếp từ file Markdown trên ổ đĩa, không cần bước import hay build lại.

---

## Nhận đợt mới hoặc bản sửa từ nguồn

Khi có đợt bài mới hoặc bản sửa từ thư mục nguồn bên ngoài, sử dụng script CLI `sync-content.ts` thông qua npm script trong `personal-workspace/app`.

### 1. Luôn chạy thử với `--dry-run` trước
Kiểm tra danh sách bài thêm mới, cập nhật, giữ nguyên hoặc bỏ qua trước khi ghi đè vào đĩa (với đợt 1, thêm `--from 1 --to 14` vào cả lệnh dry-run lẫn lệnh thật, xem mục 3):

```bash
cd personal-workspace/app
npm run engineering-studio:sync -- --source /path/to/source-folder --dry-run
```

### 2. Chạy đồng bộ thật
Sau khi kiểm tra kết quả dry run chính xác, bỏ cờ `--dry-run`:

```bash
cd personal-workspace/app
npm run engineering-studio:sync -- --source /path/to/source-folder
```

### 3. Lưu ý với Đợt 1 (Batch 1)
Đợt 1 gồm các bài từ bài 01 đến 14, bắt buộc phải dùng cờ `--from 1 --to 14` để giới hạn phạm vi đồng bộ:

```bash
cd personal-workspace/app
npm run engineering-studio:sync -- --source /path/to/source-folder --from 1 --to 14
```

### 4. Đồng bộ cả Capstone và Resources
Nếu thư mục nguồn chứa cả Capstone (`Capstone-NN-*.md`) và tài liệu tham khảo (trong thư mục `RESOURCES/*.md`), truyền thêm cờ `--include-extras`:

```bash
cd personal-workspace/app
npm run engineering-studio:sync -- --source /path/to/source-folder --include-extras
```

> **Cơ chế hoạt động của script:**
> - Quét đệ quy thư mục nguồn tìm file theo định dạng `Bai-(\d+)-(.+)\.md`.
> - Chuẩn hóa tên file đích thành `lessons/NN-<tên-kebab-case>.md`.
> - Tự động nhận diện định dạng phân đoạn (`format: numbered` nếu đủ 14 mục đánh số `1.` đến `14.`, ngược lại là `format: named`).
> - Cập nhật mục vào `course.yaml` theo đúng nhóm và cấp độ, đồng thời **giữ nguyên tiêu đề đã sửa bằng tay** và đường dẫn `lab:` nếu đã khai báo trước đó.
> - Tuyệt đối không thay đổi hay xóa file trong thư mục nguồn.

---

## Thêm bài mới

Để thêm một bài mới (ví dụ bài 47):

- **Cách 1: Qua script sync**
  1. Đặt file `Bai-47-ten-bai-hoc.md` vào thư mục nguồn.
  2. Đảm bảo nhóm chứa bài 47 đã có sẵn trong `course.yaml` với `range` bao gồm số 47 (ví dụ `range: "43-47"`).
  3. Chạy lệnh `npm run engineering-studio:sync -- --source <thư_mục_nguồn>`.

- **Cách 2: Thêm thủ công**
  1. Tạo file Markdown mới trong `personal-workspace/app/content/engineering-studio/lessons/47-ten-bai-hoc.md`.
  2. Mở `personal-workspace/app/content/engineering-studio/course.yaml`, tìm đến nhóm phù hợp và thêm mục:
     ```yaml
     - id: "47"
       title: Tên Bài Học
       file: lessons/47-ten-bai-hoc.md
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

## Thêm lab cho một bài

Mỗi lab tương tác là một file JSON manifest nằm trong `personal-workspace/app/content/engineering-studio/labs/`.

### 1. Các trường của Lab Manifest (`manifest.ts`)

- `labId` (`string`, tối thiểu 1 ký tự): Định danh duy nhất của lab (ví dụ: `lesson-22-event-driven`).
- `lessonId` (`string`, đúng định dạng 2 chữ số `/^\d{2}$/`): ID bài học liên kết (ví dụ: `"22"`).
- `title` (`string`, tối thiểu 1 ký tự): Tên hiển thị của lab.
- `mode` (`"simulation"`): Chế độ chạy lab (hiện tại hỗ trợ mô phỏng `"simulation"`).
- `nodes` (`Array<Node>`): Danh sách các node trong graph React Flow. Mỗi node gồm:
  - `id` (`string`, duy nhất trong lab)
  - `type` (`"api"` | `"database"` | `"queue"` | `"worker"` | `"sse"` | `"ui"` | `"decision"`)
  - `label` (`string`)
  - `x`, `y` (`number`, tùy chọn): Tọa độ hiển thị trên canvas
- `edges` (`Array<Edge>`): Danh sách liên kết giữa các node:
  - `id` (`string`, duy nhất trong lab)
  - `source` (`string`): ID của node nguồn (phải tồn tại trong `nodes`)
  - `target` (`string`): ID của node đích (phải tồn tại trong `nodes`)
- `allowedActions` (`string[]`): Các hành động người dùng được phép bấm (`"start"`, `"next"`, `"pause"`, `"resume"`, `"retry"`, `"inject_failure"`, `"reset"`).
- `failurePoints` (`Array<{ nodeId: string, errorCode: string }>`): Điểm mô phỏng sự cố (nodeId phải có trong `nodes`).
- `steps` (`Array<Step>`): Kịch bản các bước chạy mô phỏng:
  - `seq` (`number`, số nguyên dương bắt đầu từ 1 và tăng ngặt `1, 2, 3...`)
  - `nodeId` (`string`, phải tồn tại trong `nodes`)
  - `type` (`"node.status.changed"`)
  - `status` (`string`, ví dụ `"completed"`, `"failed"`)
  - `log` (`string`): Dòng thông điệp log hiển thị
- `assertions` (`string[]`): Tiêu chí nghiệm thu của kịch bản lab.

### 2. Ví dụ tối thiểu (Minimal Example)

Tạo file `personal-workspace/app/content/engineering-studio/labs/02-async-flow.json`:

```json
{
  "labId": "lesson-02-async-flow",
  "lessonId": "02",
  "title": "Async Event Loop Simulation",
  "mode": "simulation",
  "nodes": [
    { "id": "callstack", "type": "api", "label": "Call Stack", "x": 100, "y": 100 },
    { "id": "eventloop", "type": "queue", "label": "Event Loop", "x": 300, "y": 100 }
  ],
  "edges": [
    { "id": "e1", "source": "callstack", "target": "eventloop" }
  ],
  "allowedActions": ["start", "next", "reset"],
  "failurePoints": [],
  "steps": [
    {
      "seq": 1,
      "nodeId": "callstack",
      "type": "node.status.changed",
      "status": "completed",
      "log": "Push async function to call stack"
    },
    {
      "seq": 2,
      "nodeId": "eventloop",
      "type": "node.status.changed",
      "status": "completed",
      "log": "Event loop dequeues callback"
    }
  ],
  "assertions": [
    "run ends completed on success path"
  ]
}
```

### 3. Gắn lab vào bài học trong `course.yaml`

Thêm trường `lab:` chỉ tới file manifest tương đối từ thư mục content:

```yaml
          - id: "02"
            title: Async JavaScript
            file: lessons/02-async-javascript.md
            format: named
            lab: labs/02-async-flow.json
```

---

## Đổi cách chia tab (`tabRules`)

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

- **Định dạng `named`** (dành cho bài 01–14 với tiêu đề chữ tự do):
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
npx vitest run src/modules/engineering-studio/content.test.ts
```

Suite kiểm thử sẽ tự động kiểm tra:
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
