# Chuẩn nội dung bài học

Mỗi bài là một file `src/content/<part.slug>/<lesson.file>.md`, UTF-8 không BOM. Metadata (tên, thời gian, độ khó, priority, skill, prerequisite, simulator) nằm ở `src/curriculum.json`, không lặp lại trong bài. `node src/check.mjs <id>` phải ra 0 lỗi.

## Người đọc và giọng văn

- Engineer 6 năm kinh nghiệm, mạnh Frontend, phỏng vấn Middle Full Stack. Bài khoảng 45 phút: đủ sâu để trả lời follow-up, không giảng lan man.
- Tiếng Việt có dấu, giữ thuật ngữ tiếng Anh. Câu ngắn, nói thẳng cơ chế. Không mở đầu kiểu "Trong thế giới…", không câu chung chung, không khen ngợi.
- Mỗi nhận định kỹ thuật phải đúng với tài liệu chính thức. Phân biệt rõ: đặc tả (ECMAScript, HTML, RFC) / implementation (V8, libuv, React Fiber) / mô hình giảng dạy đơn giản hóa. Khi hành vi phụ thuộc phiên bản, ghi phiên bản.
- Không lặp nội dung của bài khác: nếu bài khác là nơi dạy chính, viết một câu và dẫn "xem bài X.Y".

## Sự thật về CV (bắt buộc)

- Nguồn duy nhất: `src/skills.json` và `planning/CV_SKILL_AUDIT.md`. Không thêm dự án, trách nhiệm, công nghệ, số liệu nào khác.
- Không viết user count, RPS, latency, % cải thiện, database size như kết quả thật của ứng viên. Thiếu dữ kiện thì viết `[điền chi tiết thực tế]`.
- Production case là **case minh họa**. Scenario mở đầu bằng "Case minh họa:" và không nói đó là sự cố thật của dự án. Số trong case chỉ là số giả định của case.
- Mẫu trả lời ngôi thứ nhất chỉ được dùng việc có trong CV; phần còn lại dùng "Nếu gặp…, tôi sẽ…".

## Khung file

````markdown
Đoạn tóm tắt 2-4 câu: bài này trả lời câu hỏi phỏng vấn nào, vì sao quan trọng với hồ sơ này.

## objectives
- 4-6 mục tiêu đo được (giải thích được…, đoán được output…, sửa được…)

## vocabulary
| Technical Term | American IPA | Nghĩa tiếng Việt | Ý nghĩa kỹ thuật |
|---|---|---|---|
| closure | /ˈkloʊʒɚ/ | bao đóng | … |
(8-14 dòng; IPA Mỹ: ɚ, ɝ, oʊ; flap vẫn viết t)

## fundamentals
### WHAT: …
### WHY: …
### HOW: …
### Khi nào dùng, khi nào không
### Hiểu lầm thường gặp

## internals
Cơ chế từng bước, có ít nhất 1 bảng bước. Kết thúc bằng "### Mô hình đơn giản hóa và implementation thực tế".

## workflow
Ít nhất 1 sơ đồ + lời giải thích cách đọc sơ đồ. Nếu bài có simulator (`sims` trong curriculum) thì nêu nên thử gì trong simulator.

## code
### Ví dụ 1: …   (3-5 ví dụ)
Vấn đề → code → output → giải thích từng bước → **Lỗi thường gặp** → **Ứng dụng production**

## comparison
1-3 bảng có ưu, nhược, use case.

## questions
### Q: Câu hỏi?
> type: mechanism | difficulty: middle | priority: P0 | skills: react, javascript | project: -
**Ngắn:** câu nói được ngay trong 20-30 giây.
**Sâu:** giải thích sâu, kèm code/bảng khi cần, và một bẫy follow-up.

## cases
### Case: Tên case
> group: state | tech: react | priority: P0 | project: -
#### Scenario
#### Symptom
#### Root Cause
#### Reproduction
#### Debugging
#### Tools
#### Solution
#### Code Before
#### Code After
#### Trade-off
#### Prevention
#### Interview Answer

## cv-mapping
| Skill | CV Section | Project | Evidence | Evidence Level | Interview Application |
(một dòng cho mỗi skill của bài trong curriculum; Skill = đúng `name`, Evidence Level = đúng `level` trong skills.json; kiến thức ngoài CV ghi "Kiến thức bổ trợ phỏng vấn")

## english
### EN: English question?
**VI:** bản dịch
**Answer:** 2-4 câu tiếng Anh đơn giản (A2-B1), nói được
**Answer VI:** dịch câu trả lời
**Vocabulary:** word /ipa/ nghĩa; word /ipa/ nghĩa
**Grammar:** một điểm ngữ pháp cơ bản lấy từ câu trả lời

## quick-review
### Key concepts
### Mechanisms
### Common mistakes
### Production solutions
### Interview keywords
### Câu hỏi đào sâu
(bảng hoặc bullet, đọc trong 2-3 phút)
````

Chỉ dùng heading `##` cho 12 section trên, đúng thứ tự, không thêm. Số lượng: 8-15 Q&A (mặc định 10-12, đủ 5 type: fundamental, mechanism, practical, production, follow-up), 3-5 case, 5-10 câu English.

- `difficulty`: junior, middle, senior. `priority`: P0, P1, P2.
- `project`: `-`, smart-hub, pim, smart-exchange, dna-explorer, attainia, kardsys. Chỉ gán dự án khi câu hỏi/case thật sự liên quan tới việc trong CV.
- `skills`/`tech`: id trong `src/skills.json`.
- `group` của case: race-condition, memory, state, performance, rendering, data-consistency, database, search, security, auth, reliability, testing, deployment, ai-code, architecture, process.

## Markdown được hỗ trợ

Đoạn văn, `###`/`####`/`#####`, `-` và `1.` (lồng một cấp, thụt 2 hoặc 3 dấu cách), bảng (`|` trong ô viết `\|`), `**đậm**`, `*nghiêng*`, `` `code` ``, link `[text](url)`, `> ` ghi chú, code fence. Không dùng HTML thô, ảnh, footnote.

## Code

- Fence luôn có ngôn ngữ: js, ts, jsx, tsx, vue, sql, json, yaml, bash, html, css, scss, dockerfile, http, text. Pseudocode: ghi ngôn ngữ `pseudo` và nói rõ là pseudocode.
- Code JS/TS thuần có output: dùng fence `js run` hoặc `ts run` rồi **ngay sau** là fence `output`. Checker chạy thật bằng Node 22 (ESM, strict) và so từng dòng. Cần sloppy mode/CommonJS: `js run sloppy`. Cần `global.gc`: `js run gc`. Output phải ổn định: không in thời gian, địa chỉ, số ngẫu nhiên.
- Mỗi bài có ít nhất 1 block `run` khi chủ đề cho phép (cả backend, search, security: mô phỏng bằng JS thuần). Không import package ngoài trong block run; block cần framework thì không gắn `run` và mô tả kết quả mong đợi bằng lời.
- Code ngắn, tự đủ ngữ cảnh, đúng API hiện hành của thư viện.

## Sơ đồ

Ba loại fence, dòng đầu luôn là `title: …`. Nhãn node ngắn (≤ 28 ký tự).

```flow
title: Chuỗi bước tuyến tính (3-10 bước)
Tên bước | mô tả một câu
Tên bước | mô tả một câu
Tên bước | mô tả một câu
```

```seq
title: Trao đổi giữa 2-5 bên
actors: Browser | API | DB
Browser -> API: POST /orders
API -> DB: INSERT
DB --> API: row
note: API trả 201 sau khi commit
API --> Browser: 201 Created
```

```graph
title: Các tầng node có cạnh (mỗi row 1-4 node, 2-6 row)
row: ui[React UI] | admin[Admin]
row: api[NestJS API]
row: db[PostgreSQL]
ui -> api: HTTP
admin -> api
api -> db: SQL
```

`flow` được render thành sơ đồ có nút Next/Prev/Reset để đi từng bước, nên mô tả bước phải đọc độc lập được.
