# Plan: menu Engineering Studio (học 46 bài + lab tương tác)

Trạng thái: đã duyệt 2026-11-22, đang triển khai. Người dùng chốt: không gắn nhãn draft/review, dựng UI theo nội dung tài liệu như đang có; tổ chức data để dễ cập nhật và bổ sung; giao Antigravity (Gemini 3.8 Flash Medium) làm. Bộ giao việc: `../../../.delegate/tasks/2026-11-22-engineering-studio/plan.md`.

Nguồn: `/home/yuki/Projects/NewMenu/prompt.md`, bộ AI Build Kit (`PRD.md`, `SCREENS.md`, `SYSTEM-DESIGN.md`, `LAB-SPEC.md`, `API.md`, `ACCEPTANCE-TESTS.md`, `10-EXAMPLES/`) và mock `ASSETS/learning-studio-dark-mockup.png`. Nội dung bài lấy từ 4 đợt `Engineering_Master_Course_Dot_1..4`.

## Mục tiêu

Thêm menu **Engineering Studio** (`/engineering-studio`) vào personal-workspace: đọc 46 bài, theo dõi tiến độ, chạy lab mô phỏng có sơ đồ React Flow và log realtime, đúng bố cục và luồng của mock. Một sản phẩm, dùng chung auth, DB, sidebar, theme, SSE và pg-boss đang có.

## Hiện trạng đã kiểm (không phải đề xuất)

| Thứ | Có sẵn trong app |
|---|---|
| Framework | Next.js 16 + React 19 + Tailwind v4 + shadcn (không phải Vite như prompt gợi ý) |
| Auth, quyền module | Better Auth; menu ở `src/lib/nav.ts`, bật theo user qua `TOGGLEABLE` |
| DB | PostgreSQL 17 + Prisma 7.10.1, migration qua `npm run db:migrate` |
| React Flow | `@xyflow/react` 12.12.1, đã có `components/ai-office/flow-canvas.tsx` (node custom, trạng thái, chọn node) |
| Realtime | `modules/realtime/` (SSE + LISTEN/NOTIFY, snapshot `init`, heartbeat, dọn khi ngắt) |
| Queue | `pg-boss` 12.38.2 |
| Chưa có | react-markdown, highlight, mermaid, Monaco, xterm, TanStack Query, virtual list |

## Kiểm kê nội dung

- Nguồn bài (người dùng chốt 2026-11-22): **Đợt 1 chỉ lấy bài 01–14**; bài 15–26 lấy từ Đợt 2, 27–38 từ Đợt 3, 39–46 từ Đợt 4. Đợt 1 có sẵn đề cương bài 15–46 (~6 KB, "ĐỀ CƯƠNG CHI TIẾT"), nhưng các đợt sau thay chúng nên importer bỏ qua. Thiếu số bài nào hoặc một số có 2 file → importer dừng, không nhập dở. `COURSE-CONTENT/` trong Build Kit không dùng làm nguồn bài.
- Bài 15–46 có 14 mục đánh số cố định (`## 1.` … `## 14.`). Bài 01–14 có 7–11 mục đặt tên ("Lý thuyết trọng tâm", "Production cases", "Từ vựng…", "Bài thực hành tổng hợp", "Kiểm tra tự đánh giá"…), đã kiểm 2026-11-22.
- Cấp/nhóm lấy từ thư mục: Level 1 Senior Frontend (01–14, nhóm 01–04), Level 2 Advanced Engineering (15–34, nhóm 05–09), Level 3 Staff Architect (35–46, nhóm 10–12). **Mock chia 6 nhóm với khoảng số chồng nhau (III 27–34 trùng II 15–34)**: đề xuất sidebar dùng 3 cấp × 12 nhóm theo thư mục thật, giữ kiểu hiển thị của mock.
- Không gắn nhãn draft/review (người dùng chốt 2026-11-22): hiển thị nội dung như tài liệu đang có.

## Quyết định kiến trúc (ADR viết vào `docs/engineering-studio/adr.md`)

1. **Next.js thay Vite**: theo repo hiện có (prompt cho phép khi repo đã có framework phù hợp). API là route handler trong `src/app/api/engineering-studio/**`, logic trong `src/modules/engineering-studio/`.
2. **Slug `engineering-studio`**, icon `GraduationCap`, đặt sau `roadmap`, thuộc `TOGGLEABLE` (admin bật cho user). Trang quản trị nội dung (P5) chỉ admin.
3. **Nội dung là file trong repo, DB chỉ giữ dữ liệu người học**: bài, capstone, tài liệu và manifest lab nằm ở `personal-workspace/app/content/engineering-studio/` (khoảng 1,5 MB markdown, đã ở trong mount của container `web` và trong build context). Git là lịch sử phiên bản. DB chỉ có tiến độ và bookmark, khóa theo `lessonId` ổn định ("01".."46"). Không có bảng bài học, không cần import vào DB. Xem "Tổ chức dữ liệu nội dung" bên dưới.
4. **Tách tab bài bằng luật trong `course.yaml`, không cần AI**: bài `format: numbered` (15–46) map theo số mục: Nội dung bài học = 1–3, 5, 6, 8, 9, 11, 13, 14; Code mẫu = 4; Bài thực hành = 7 (+ lab nếu có); Quiz = 10; Tài liệu tham khảo = 12. Bài `format: named` (01–14) map theo từ khóa tên mục, khớp luật đầu tiên: Quiz `kiểm tra|quiz`; Code mẫu `^code`; Bài thực hành `thực hành|debugging lab|deliverables`; Tài liệu `tài liệu tham khảo|further reading|nguồn`; còn lại vào Nội dung. Tab rỗng thì ẩn. Quiz P1 hiện nguyên văn (có đáp án nếu bài có), chưa chấm.
5. **Lab engine chung, chạy bằng manifest**: reducer thuần TypeScript (`lab-engine.ts`) nhận manifest + action → state + events. Giai đoạn 1 chạy reducer **ngay trên client** (deterministic, server chỉ cấp manifest, không lưu run); giai đoạn 2 chuyển cùng reducer sang worker pg-boss + bảng `run_events` + SSE. Cùng một reducer nên UI không phải viết lại.
6. **Dependency mới (ghim phiên bản)**: `react-markdown`, `remark-gfm`, `rehype-highlight` (hoặc `shiki`, chọn khi làm), `mermaid` (nạp lười, chỉ client), `@tanstack/react-virtual` cho log. Không thêm TanStack Query/Zustand: repo chưa dùng, state UI để trong component + URL (`?tab=`, `?lesson=`). Monaco, xterm chỉ thêm ở P4.
7. **Không chạy code người dùng** trước P4; nút "Chạy thử" trên khối code ở P1 chuyển sang tab Bài thực hành (nếu có lab) hoặc ẩn.

## Luồng UI theo mock

```
/engineering-studio                       → chuyển tới bài đang học dở (hoặc bài 01)
/engineering-studio/lessons/[id]?tab=...  → màn chính (mock)
/engineering-studio/capstones             → danh sách 10 capstone (đọc)
/engineering-studio/quiz                  → (P3) tổng hợp quiz
/engineering-studio/resources             → tài liệu chung (Debugging checklist, ADR template…)
```

**Thanh trên** (trong vùng nội dung, dưới header chung của app): tên khóa + mô tả lộ trình; 5 tab `Học tập | Thực hành (Lab) | Dự án (Capstone) | Kiểm tra (Quiz) | Tài liệu`; thanh "Tiến độ khóa học 22/46 (47%)". Nút theme và avatar dùng của app, không vẽ lại.

**Cột trái 280px** (sidebar riêng của menu, không thay sidebar app):
- Ô tìm bài (`Ctrl+K` mở command palette tìm theo số/tên).
- Cây đã chốt 2026-11-22: 3 tiêu đề cấp (không bấm được) → 12 nhóm số La Mã theo thư mục thật → bài. Kiểu hiển thị giữ như mock (số La Mã + tên + khoảng bài, một cấp đóng/mở).
  ```
  SENIOR FRONTEND (01–14)       I JavaScript & Browser 01–03 · II Frontend Core 04–07 · III Frontend Engineering 08–11 · IV Production System Design 12–14
  ADVANCED ENGINEERING (15–34)  V Advanced Frontend 15–18 · VI Backend & Distributed Systems 19–22 · VII Security & Reliability 23–26 · VIII Architecture at Scale 27–30 · IX AI Engineering 31–34
  STAFF ARCHITECT (35–46)       X Computer Science & Systems 35–38 · XI Advanced Software Engineering 39–42 · XII Security, AI & Leadership 43–46
  ```
  Tên nhóm sinh từ tên thư mục (`06-Backend-Distributed-Systems` → "Backend & Distributed Systems").
- Nhóm đang chứa bài hiện tại mở sẵn; icon trạng thái: xong (xanh), đang học (cyan), chưa bắt đầu (vòng rỗng); bài đang mở được tô nền.
- Thẻ "Tổng tiến độ": %, số đã hoàn thành / đang học / chưa bắt đầu.

**Cột giữa (~45%)**: breadcrumb `Trang chủ › Cấp › Bài N`; icon bookmark + tiêu đề `Bài 22 · Event-Driven Architecture`; mô tả một dòng; badge cấp, thời lượng (ước từ số từ, ghi "~"), "Lab có sẵn" khi có manifest, số production cases. Hàng tab con: Nội dung bài học | Code mẫu | Bài thực hành | Quiz | Tài liệu tham khảo. Khối code có tên ngôn ngữ, nút Sao chép, (Chạy thử theo quyết định 7). Cuối bài: nút "Đánh dấu hoàn thành". Mở bài lần đầu đặt trạng thái `learning`.

**Cột phải (~55%)**, chỉ hiện khi bài có lab (bài không có lab: cột giữa rộng toàn phần):
1. Hàng nút: `Start` (xanh), `Pause`/`Resume` (một nút đổi nhãn), `Retry` (chỉ bật khi failed), `Inject Failure` (đỏ, bật trước khi tới node lỗi), `Reset`. Thêm công tắc nhỏ "Từng bước" để hiện nút `Next step` (spec yêu cầu, mock không vẽ).
2. Khung **Execution Flow (React Flow)**: tiêu đề + mô tả lab, badge trạng thái run (Running/Paused/Failed/Completed), "Bước x / n", nút phóng to. Node đánh số 1..6, icon theo loại (api, database, queue, worker, sse, ui), dòng phụ trạng thái ("Đang xử lý… (12s)"), chấm trạng thái dưới node: idle xám, queued vàng, running cyan + viền phát sáng, completed xanh, failed đỏ, retrying tím. Edge đang hoạt động chạy animation; `prefers-reduced-motion` tắt animation. Zoom/pan/fit view; click node mở panel chi tiết (payload, trạng thái, thời gian) và lọc log theo node.
3. Hai thẻ dưới: **Trạng thái xử lý** (checklist từng bước của manifest, tick + giờ khi xong, dòng đang chạy tô sáng) và **Chỉ số thực thi** (thời gian xử lý, số job trong hàng đợi, số lần retry, tỷ lệ thành công).

**Dock dưới** (toàn chiều ngang cột giữa + phải, thu gọn/kéo cao được): tab `Logs (Realtime) | Events | Metrics | Job Details | Database`; lọc mức log, công tắc tự động cuộn, nút tải log (.ndjson), nút xóa log hiển thị (không xóa audit). Dòng log: giờ ms, mức màu (INFO/WARN/ERROR/DEBUG), node, message (render dạng text, không HTML). Click log → highlight node tương ứng. Danh sách ảo hóa khi dài.

**Mobile**: sidebar thành drawer; màn bài và lab thành tab xếp chồng; graph một màn riêng, log là drawer dưới.

**Màu**: dùng token theme của app, thêm biến cho trạng thái node theo `SCREENS.md` (#2DD4BF cyan, #22C55E, #F59E0B, #EF4444, tím cho retrying), kiểm tương phản cả light và dark.

## Tổ chức dữ liệu nội dung

```
personal-workspace/app/content/engineering-studio/
├─ course.yaml          catalog duy nhất: cấp → nhóm → bài, capstone, tài liệu, luật tách tab
├─ lessons/             01-javascript-deep-fundamentals.md … 46-staff-engineer-leadership-architecture-governance.md
├─ labs/                22-event-driven.json (manifest lab, mỗi lab một file)
├─ capstones/           01-javascript-runtime-explorer.md … 10-secure-ai-engineering-platform.md
└─ resources/           debugging-checklist.md, adr-template.md, architecture-templates.md, interview-questions.md
```

`course.yaml` (rút gọn):

```yaml
version: 1
title: Engineering Master Course
levels:
  - id: senior-frontend
    title: Senior Frontend
    groups:
      - id: javascript-browser
        numeral: I
        title: JavaScript & Browser
        lessons:
          - id: "01"
            title: JavaScript Deep Fundamentals
            file: lessons/01-javascript-deep-fundamentals.md
            format: named          # named | numbered
          # - id: "22" … lab: labs/22-event-driven.json
capstones:
  - { id: "01", title: JavaScript Runtime Explorer, file: capstones/01-javascript-runtime-explorer.md }
resources:
  - { id: debugging-checklist, title: Debugging Checklist, file: resources/debugging-checklist.md }
tabRules: { … }             # luật ở quyết định 4, sửa được không cần code
```

Cách cập nhật sau này (ghi vào `docs/engineering-studio/content-guide.md`):
- **Sửa một bài**: sửa file trong `lessons/`, tải lại trang. Không có bước import.
- **Nhận đợt mới hoặc bản sửa từ nguồn**: `npm run engineering-studio:sync -- --source <thư mục đợt> [--from 15 --to 26] [--dry-run]`. Script chép `Bai-NN-*.md` sang `lessons/NN-<tên>.md`, thêm hoặc cập nhật mục trong `course.yaml` (giữ nguyên tiêu đề đã sửa tay và comment), tự nhận `format`, in danh sách thêm/đổi/giữ nguyên. Không sửa thư mục nguồn.
- **Thêm bài mới (47, 48…)**: thả file vào đợt nguồn rồi sync, hoặc thêm file + một mục trong `course.yaml`. Nhóm hay cấp mới thì thêm trong `course.yaml` (sync báo lỗi khi gặp nhóm chưa khai báo, không tự đặt tên).
- **Thêm lab cho bài khác**: thêm `labs/<id>.json` theo schema rồi ghi `lab:` vào mục bài.
- **An toàn khi sửa**: `content.test.ts` (chạy trong `npm test`) kiểm `course.yaml` đúng schema, id bài duy nhất, file tồn tại, code fence đóng đủ, manifest lab hợp lệ (id node duy nhất, edge và failure point trỏ node có thật). Lỗi hiện ngay khi chạy test.

## Dữ liệu người học (Prisma, migration mới)

| Bảng | Cột chính |
|---|---|
| `learn_progress` | `user_id`, `lesson_id`, `status` (not_started/learning/completed), `updated_at`; unique (user, lesson) |
| `learn_bookmarks` | `user_id`, `lesson_id`, `created_at`; unique (user, lesson) |
| P2 `learn_lab_runs` | `id`, `lab_id`, `user_id`, `status`, `version`, `attempt`, `created_at` |
| P2 `learn_run_events` | `run_id`, `seq`, `type`, `node_id`, `payload`, `created_at`; unique (run_id, seq) |
| P3 `learn_quiz_attempts` | `user_id`, `lesson_id`, `answers`, `score`, `created_at` |

Mọi API kiểm phiên + quyền module `engineering-studio`; run chỉ chủ run đọc/sửa.

## Giai đoạn và task

### P1: Menu, nội dung, reader, lab mô phỏng bài 22 (vòng này)

Bảng task chi tiết, file được sửa và thứ tự ở bộ giao việc `.delegate/tasks/2026-11-22-engineering-studio/plan.md`. Tóm tắt: catalog + tách mục (T1), script sync + kiểm nội dung (T2), lab engine (T3), tiến độ/bookmark (T4), menu + sidebar (T5), reader (T6), lab UI (T7a, T7b), Capstone/Tài liệu + Ctrl+K (T8), tài liệu (T9), rồi orchestrator kiểm cuối.

**Nghiệm thu P1**: 46 bài điều hướng được theo cây 3 cấp × 12 nhóm; bài 22 có code, mermaid, bảng; Start → node chạy lần lượt api→ui, edge sáng đúng đoạn; Inject Failure → worker failed + log ERROR; Retry chạy lại từ worker; Reset về ban đầu; click node lọc log; tiến độ và bookmark lưu theo user; sửa một file trong `lessons/` thấy ngay khi tải lại; desktop + mobile, light + dark.

### P2: Backend realtime cho lab
Run lưu DB, worker pg-boss chạy reducer, ghi `learn_run_events` trong transaction, SSE qua `modules/realtime` với `id: runId:seq`, client bỏ event trùng, phát hiện thiếu seq → gọi snapshot, reconnect không lùi trạng thái; `POST /runs/:id/actions` có `expectedVersion` (409 khi sai); tab Events/Job Details/Database đọc từ run thật. Test tích hợp authz + trùng/lệch thứ tự event.

### P3: Quiz, tiến độ, từ vựng
Tách mục 10 thành câu hỏi + đáp án (đáp án không gửi xuống client trước khi chấm), chấm ở server (≥8/10, kỹ thuật ≥4/5), lưu lần làm; luyện 20 từ vựng mục 8; trang thống kê tiến độ; ghi chú bài.

### P4: Code playground (chỉ sau review bảo mật riêng)
Monaco + runner cô lập ngoài process API (container không mạng, không secret, giới hạn CPU/RAM/pids/thời gian, non-root). Cần threat model và quyết định của người dùng trước khi làm, theo rule "AI-generated / untrusted code chạy cách ly".

### P5: Quản trị nội dung bằng AI
Admin yêu cầu AI viết lại một bài → ghi ra file mới trong `lessons/` trên nhánh riêng, người dùng xem diff rồi tự commit. Không tự viết lại 46 bài.

### Thêm lab cho bài khác
Theo thứ tự trong `COURSE-INTEGRATION.md` (01–02, 07/16, 15, 18, 20, 21, 24, 25, 31–32), mỗi lab là một manifest, không viết code riêng.

## Rủi ro và điểm cần chốt

1. **Phạm vi**: prompt yêu cầu cả M1–M10; plan chỉ cam kết P1 vòng này, các phần còn lại mỗi phần một plan/duyệt riêng. Đặc biệt P4 (chạy code) cần quyết định riêng.
2. **Nhóm trong sidebar**: đã chốt 2026-11-22, 3 cấp + 12 nhóm theo thư mục thật, kiểu hiển thị như mock.
3. **Nút Next step**: đã chốt 2026-11-22, dùng công tắc "Từng bước".
4. **Nhãn nội dung**: đã chốt 2026-11-22, không gắn nhãn; hiển thị nội dung như tài liệu đang có (bài 15–38 có nhiều văn mẫu lặp, đã biết).
5. **Xung đột với job menu Vận hành** (đã duyệt, chưa chạy): cùng sửa `nav.ts`, `i18n.ts`, `modules/access/**`. T5 trở đi chỉ chạy sau khi job đó xong.
6. Dev server giữ menu cũ → hydration mismatch: `docker compose restart web` sau khi thêm menu.
7. `docs/ai-office/runbook.md` và `app/package.json` đang có thay đổi chưa commit của người dùng: orchestrator chỉ chép phần thêm của task vào `package.json` ở main, không ghi đè.
