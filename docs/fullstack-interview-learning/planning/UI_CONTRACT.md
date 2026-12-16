# Hợp đồng UI và build

`node src/build.mjs` đọc `src/` và sinh toàn bộ HTML + `assets/data/*.js`. Node 22, chỉ built-in, không package. File sinh ra không sửa tay. Trang phải chạy bằng `file://`: không fetch, không ES module trong trang (script thường, `defer`), không CDN, không font ngoài, đường dẫn tương đối.

## Nguồn

- `src/lib/parse.mjs` (đã có, không sửa): `curriculum`, `skills`, `parseLesson(lesson)`, `splitHeadings`, `codeBlocks`, `lessonHref(lesson)`, `SECTIONS`, `CASE_FIELDS`. `parseLesson` trả `null` khi bài chưa viết: build bỏ qua bài đó, in cảnh báo, không sinh link chết (bài chưa có hiển thị mờ, không phải link).
- `planning/CONTENT_STANDARD.md`: cú pháp Markdown, 3 loại sơ đồ.
- `src/pages/*.md`: nội dung riêng của trang tổng hợp (`quick-review.md`, `project-interview.md`). Chưa có file thì build vẫn chạy.

## File

| File | Việc |
|---|---|
| `src/build.mjs` | điều phối, ghi file |
| `src/lib/markdown.mjs` | Markdown → HTML, escape mọi text, heading có id không trùng, bảng bọc `.table-wrap`, code `.code` có nhãn ngôn ngữ + nút copy |
| `src/lib/highlight.mjs` | tô màu cú pháp lúc build (span class `tk-*`), không chạy ở client |
| `src/lib/diagrams.mjs` | `flow`, `seq`, `graph` → SVG/HTML |
| `src/lib/templates.mjs` | khung trang, trang bài, 6 trang tổng hợp |
| `assets/css/{tokens,layout,components,syntax,responsive}.css` | style |
| `assets/js/{theme,progress,navigation,search,app}.js` | hành vi trang |
| `assets/js/simulators.js` | core simulator; `assets/js/simulators/<id>.js` mỗi simulator một file |
| `assets/data/{curriculum,skill-mapping,search-index,interview-questions,production-cases}.js` | `window.FIL_DATA = window.FIL_DATA \|\| {}; window.FIL_DATA.<tên camelCase> = …;` |

## Trang

`<html lang="vi" data-root="../../">` (`""` ở trang gốc), `<body data-page="lesson|home|…" data-lesson="1.1">`.

Trang bài, 13 section theo thứ tự, mỗi section `<section id="…">`:
`overview` (mã, tên, phần, thời gian, độ khó, priority, objectives, skill CV, prerequisite, tóm tắt) → `vocabulary` → `fundamentals` → `internals` → `workflow` (sơ đồ rồi simulator) → `code` → `comparison` → `questions` → `cases` → `cv-mapping` → `english` → `quick-review` → `progress` (bài trước/sau, trang chủ, đánh dấu hoàn thành, tiến độ phần và toàn bộ).
Câu hỏi `<details id="q1" class="qa">`, case `<article id="case1" class="case">` có 12 trường, Code Before/After cạnh nhau trên desktop. English `<details id="en1">`.
Simulator: `<div class="sim" data-sim="<id>"></div>`; trang chỉ nạp `simulators.js` và file của các sim trong bài.

Trang tổng hợp: `index`, `cv-skill-mapping`, `quick-review`, `interview-questions`, `production-cases`, `project-interview` đúng mục 7 của `planning/SPEC.md`. Bộ lọc viết state vào query string (`?skill=react&priority=P0`) khi trình duyệt cho phép. Không được treo trang với 700 câu hỏi.

## Hành vi

- Progress: một key LocalStorage `fil.v1` = `{done:{"1.1":"ISO"}, last:"1.2", theme:"light|dark|auto"}`. Mọi truy cập qua `window.FILProgress` (`get, set, toggleDone, isDone, partStats, totals, exportJson, importJson, reset`). Storage bị chặn: giữ trong bộ nhớ và hiện thông báo nhỏ. Import kiểm tra cấu trúc, chỉ nhận id bài có thật, lỗi thì báo và không đổi dữ liệu. Reset hỏi lại.
- Theme: áp dụng trước khi vẽ (script inline trong `<head>`), mặc định theo hệ thống.
- Search: `Ctrl+K` hoặc `/`; tìm không dấu (`dong bo` khớp `đồng bộ`); nhóm Bài, Câu hỏi, Case, Skill, Dự án, Thuật ngữ; phím lên/xuống/Enter/Esc; link tới đúng anchor; mở `<details>` đích khi vào trang bằng hash.
- Chữ động luôn đưa vào DOM bằng `textContent`, không nối chuỗi vào `innerHTML`.
- In: ẩn sidebar, mở hết `<details>`.

## Simulator API

```js
Sim.register("call-stack", {
  title: "Call Stack",
  hint: "Một câu hướng dẫn thử gì",
  mount(root, ui) { /* dựng DOM trong root, trả về hàm reset() */ }
});
```

`ui` do core cung cấp:

- `ui.el(tag, attrs, ...children)`: tạo element; `attrs` nhận `class`, `text`, `onclick`, `aria-*`, `data-*`; children là Node hoặc string (thành text node).
- `ui.controls([{label, onClick, kind}])`: trả element thanh nút; `kind`: `primary`, `ghost`. Core tự thêm nút Reset ở khung ngoài.
- `ui.select(label, options, onChange)` (options: `[{value, label}]`), `ui.range(label, {min,max,step,value}, onChange)`, `ui.checkbox(label, checked, onChange)`: control có label, trả element bọc, có thuộc tính `.input` là control gốc; `onChange` nhận giá trị đã đổi kiểu.
- `ui.panel(title)`: trả `{el, body}` khung có tiêu đề.
- `ui.code(lines)`: trả `{el, highlight(index)}` hiển thị code và tô dòng đang chạy.
- `ui.log()`: trả `{el, add(text, kind), clear()}`, `aria-live="polite"`; `kind`: `info`, `ok`, `warn`, `error`.
- `ui.chip(text, kind)`: nhãn nhỏ trạng thái.

Core lo: khung `.sim`, tiêu đề, hint, nút Reset gọi `reset()`, bắt lỗi của từng simulator và hiện thông báo. Simulator phải **tính thật** từ trạng thái và input của người dùng, không phát lại kịch bản viết sẵn khi có thể tính được; nếu là mô hình đơn giản hóa thì nói rõ trong hint. Chỉ dùng class có trong `components.css`: `.sim-grid` (lưới 2-3 cột tự xuống dòng), `.sim-panel`, `.sim-item`, `.sim-item.is-active`, `.is-ok`, `.is-bad`, `.is-muted`, `.sim-log`, `.sim-controls`, `.sim-code`, `.chip`. Dùng được bằng bàn phím, không chỉ dựa vào màu.

## Thiết kế

Tài liệu kỹ thuật để đọc lâu: nền trung tính, một màu nhấn, màu ngữ nghĩa chỉ cho trạng thái (P0/P1/P2, đúng/sai/cảnh báo). Cột đọc tối đa khoảng 76ch, chữ 16-17px, line-height 1.65, mono cho code. Không gradient, không animation trang trí, tôn trọng `prefers-reduced-motion`. Chữ đạt WCAG AA ở cả hai theme, kể cả syntax highlight. Dấu tiếng Việt và IPA phải hiển thị đúng (stack font hệ thống: "Segoe UI", system-ui, "Noto Sans", sans-serif).
Desktop ≥ 1200px: sidebar curriculum trái (mở sẵn phần hiện tại), nội dung, TOC phải sticky có đánh dấu mục đang đọc. 768-1199px: ẩn TOC phải, có TOC gập đầu bài. < 768px: sidebar là drawer (focus trap, Esc, nền mờ). Bảng và code cuộn ngang trong khung riêng, trang không cuộn ngang. Vùng bấm ≥ 40px.
