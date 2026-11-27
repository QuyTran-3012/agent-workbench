# Đề xuất đưa Nhà Thầu Miền Tây vào AI Office

Bộ nguồn có **10 plan, 31 task**, trong đó P08 (3 task) hoãn D-02; đợt active còn 9 plan/28 task tính cả P01. Chia theo nhóm màn hình và luồng nghiệp vụ. Mỗi plan ghép phần giao diện với API hoặc dữ liệu mà màn hình cần, nhưng tách task frontend và backend khi có thể bàn giao bằng contract rõ ràng. Các mã `Pxx` và tên task trong bảng dùng để rà đề xuất. AI Office sẽ gán key `TASK-n` khi tạo bản ghi.

Dùng Business Flow làm baseline nghiệp vụ. Dùng Architecture, System Design, UI/UX và Design System hiện có làm đầu vào triển khai sau khi duyệt. Chỉ bổ sung contract và tiêu chí kiểm chứng cần cho từng task. `demo/` dùng để xem hành vi và màn hình minh họa. Sản phẩm dự kiến nằm tại `app/` của Mekong và dùng dữ liệu, auth, storage riêng.

## 1. Project Settings và nguồn tài liệu

| Trường | Giá trị dự kiến |
|---|---|
| Project Key | `mekong-contractors` |
| Project Name | Nhà Thầu Miền Tây |
| Thư mục dự án cần trỏ tới | `/home/yuki/Projects/Claude-storage/mekong-contractors` |
| Default Branch | `main`, sau khi baseline đã duyệt có trên ref mà worker đọc |
| Protected Branches | `main` |
| Concurrency Limit | `1` lúc chạy thử |
| Deploy Config | Đã đặt (kiểm DB 2026-11-27): `integrationBranch` = `mekong-contractors`; `deploy` = `docker-compose.app.yml`, project `mekong-contractors-app`, `appDir` `app`, cổng `3200` |
| Vị trí | AI Office → Settings → Projects → New Project |

**Điều kiện trước khi cho worker chạy.** `git rev-parse --show-toplevel` tại Mekong trả về `/home/yuki/Projects/Claude-storage`. Mekong đang là thư mục con trong Git repo chung. Project Settings nhận đường dẫn tuyệt đối. Worker mở worktree từ **gốc Git** rồi lấy phần thư mục con bằng `git rev-parse --show-prefix` (`resolveProjectDir`), nên chỉ cần đặt `Repo Root` là `/home/yuki/Projects/Claude-storage/mekong-contractors`; không cần cột `projectSubdir` (đã kiểm code 2026-11-27, chưa kiểm giá trị đang lưu trong DB của project Mekong). `verificationScripts.appDir` và `browserQa.appDir` là đường dẫn tương đối trong worktree, nên brief và runner dùng `app/` hoặc `mekong-contractors/app/` theo `Repo Root` đã đặt, kể cả khi chuẩn bị dependencies. Task được cắt từ nhánh tích hợp `mekong-contractors` (`deployConfig.integrationBranch`), không phải từ `main`; nhánh task vẫn là `ai-office/TASK-n` và repo chung đã có `TASK-101` đến `TASK-104`, nên kiểm trùng key trước khi Start. Một lựa chọn vận hành khác là checkout Mekong dưới dạng Git repo riêng rồi đặt `Repo Root` theo checkout đó. [Project Settings](../personal-workspace/app/src/components/ai-office/project-settings-form.tsx) · [Git worktree](../personal-workspace/app/src/modules/ai-office/worktrees.ts) · [Chuẩn bị worktree](../personal-workspace/app/src/modules/ai-office/worktree-setup.ts)

| Nguồn gắn vào request/brief | Dùng cho |
|---|---|
| [Business Flow](docs/business-flow.md) và [Access and Content](docs/access-and-content.md) | BF/FR, ranh giới quyền, điều kiện nghiệm thu và D-01–D-03 |
| [Software Architecture](docs/software-architecture.md) và [System Design](docs/system-design.md) | Module, ownership, ERD, API, phiên bản dữ liệu, media và worker |
| [UI/UX](docs/ui-ux.md), [wireframes](docs/diagrams/ui-wireframes.png) và [phối cảnh G00](docs/diagrams/brand-homepage-concept.png) | Route, mã màn hình, trạng thái desktop/mobile, phong cách trang chủ |
| [Design System](docs/design-system.md) và [bảng minh họa](docs/diagrams/design-system-board.png) | Tokens, component, theme, trạng thái và tiêu chí accessibility |
| [Chỉ mục hồ sơ](docs/README.md) và [checklist Mekong](project-plan.md) | Trạng thái duyệt, truy vết tài liệu, các điểm còn mở |
| [Demo](demo/README.md) | Tham khảo cách trình diễn. Đăng nhập và dữ liệu của demo là mô phỏng bằng localStorage |

Khi nhập, lưu bộ tham chiếu dạng **repo + commit SHA + đường dẫn tương đối + mục/mã màn hình** trong request hoặc manifest của plan, rồi dẫn lại trong từng brief. Worktree planning đọc bản đã commit ở default branch. Ngày 2026-11-27 nhánh tích hợp `mekong-contractors` đã được đồng bộ với `main` (cùng commit `e9fe510`), nên có đủ Design System v0.5, wireframe mới và hai ảnh trang chủ. Mỗi lần `main` có thêm tài liệu thiết kế, merge `main` vào nhánh này và kiểm bằng `git ls-tree refs/heads/mekong-contractors` trước khi Import hoặc Start task UI. [Trạng thái hồ sơ](docs/README.md) · [Planning checkout](../personal-workspace/app/src/modules/ai-office/planning.ts)

### Graphify riêng cho Mekong

Từ P01, Mekong đã có `app/` (nền từ TASK-101 đến TASK-104), wrapper `tools/graphify.sh` và `graphify-out/graph.json` (git-ignore). AI Office tự làm mới graph này trước planning và mỗi lượt chạy task. Graphify của Personal Workspace vẫn dùng để tra mã AI Office. Các mục dưới đây là yêu cầu gốc của P01-E, giữ để đối chiếu.

- Dùng wrapper riêng `mekong-contractors/tools/graphify.sh` trên Linux, môi trường Python ghim phiên bản và danh sách loại trừ cho `demo/`, skill, tài liệu archive, dependencies, artifacts và secrets. Phạm vi đầu là code ứng dụng Mekong, gồm route, module, schema, worker và test khi có. Lưu `graph.json` và `GRAPH_REPORT.md` dưới `mekong-contractors/graphify-out/` và ghi commit nguồn trong report.
- AI Office hiện chỉ phát hiện graph khi có cả `graphify-out/graph.json` và wrapper dưới đường dẫn mà nó dùng để tra cứu. Nếu hỗ trợ repo chung, truyền thư mục Mekong đã resolve cho Graphify. Kiểm bằng một lệnh `query` về module/route thật và so commit report với nhánh nền để xác nhận worker đọc graph đúng project.
- Worker có thể cập nhật graph **đã tồn tại** trước planning khi commit thay đổi. Nếu chưa phát hiện graph, planning tiếp tục với tài liệu và source. P01-E chịu trách nhiệm cho lần dựng đầu và bàn giao cách cập nhật; agent task tra graph ở các stage được hỗ trợ. [Tích hợp Graphify](../personal-workspace/app/src/modules/ai-office/graphify.ts) · [Planning](../personal-workspace/app/src/modules/ai-office/planning.ts)

## 2. Workflow theo task và cách dùng lại thiết kế

| Phạm vi task | Workflow / cờ task | Cách chạy |
|---|---|---|
| Bảng dữ liệu, API, policy, worker mới | `backend-feature` / `requiresUi=false` | Triển khai → kiểm chứng → security → Git → final review |
| Màn hình hoặc component mới theo hồ sơ đã duyệt | `frontend-implementation` / `requiresUi=true`, **đã thêm ngày 2026-11-27** ([workflow](../personal-workspace/ai-office/config/workflows/frontend-implementation.yaml)) | Duyệt plan → Triển khai → Verification (lỗi thì quay lại triển khai, tối đa 3 lần) → Security khi `touches_backend` → Browser QA khi `requires_ui` và `browser_qa_requested` → Git → Final review. Không có stage `ui-design`/`design-validation`; nguồn thiết kế đã duyệt nằm trong brief |
| Thay đổi lớn qua nhiều module, DB/API và UI | `full-sdlc` khi đúng phạm vi | Có security review. Khi cần thiết kế mới, bật thiết kế và duyệt riêng. Tách FE/BE cho các lát trong bảng để giữ mỗi task vừa một lượt agent |
| Thay đổi nhỏ trên một phần đã tồn tại | `small-change` | Dùng khi đúng tính chất thay đổi |

**AI Office tự chọn đến đâu?** Agent ở stage `planning` nhận danh sách workflow đã nạp và điền `workflow`, `requiresUi`, `workflowReason` cho từng item trong `tasks.json`. Backend kiểm ID. Workflow trống hoặc sai sẽ rơi về workflow của request nếu dùng được, sau đó đến `full-sdlc`; khi không nạp được danh sách, pipeline tin lựa chọn ở request. Cờ UI ưu tiên giá trị của task, đến request rồi mặc định `false`. Người duyệt có thể sửa workflow lúc task còn `WAITING_APPROVAL`. Kiểm tra workflow cuối cùng trước Approve, nhất là các cảnh báo `plan.workflow_fallback`. [Phân loại và fallback](../personal-workspace/app/src/modules/ai-office/planning.ts) · [Sửa workflow task](../personal-workspace/app/src/app/api/ai-office/tasks/%5Bid%5D/route.ts)

**Vì sao cần workflow UI riêng?** `frontend-feature` hiện có hai stage `ui-design` và `design-validation` chạy vô điều kiện khi xét gate Start. Tắt cờ UI ở request hoặc task vẫn để workflow này đòi artifact và design approval có digest hợp lệ. Workflow UI đề xuất bỏ hai stage đó sau khi hồ sơ nguồn được duyệt và gắn vào brief. Kiểm chứng UI vẫn là một phần của task. [Workflow frontend hiện hành](../personal-workspace/ai-office/config/workflows/frontend-feature.yaml) · [Gate Start](../personal-workspace/app/src/modules/ai-office/service.ts)

| Phương án nhập | Các bước thực tế |
|---|---|
| **Khuyến nghị để dùng đúng 10 plan và bỏ các lượt thiết kế đã có** | Dùng script `npm run ai-office:import-plan` (trong `personal-workspace/app`, xem `--help`). Mỗi plan là một thư mục có `requirements.md`, `acceptance.md`, `architecture.md`, `plan.md`, `tasks.json` (thêm `ux-spec.md`, `design-spec.md`, `tokens.json`, `component-spec.md`, `design-validation.md` có dòng `Verdict: PASSED` nếu request cần UI). Script chạy thử mặc định, `--apply` mới ghi: tạo request `PLANNED`, plan v1 với digest, artifact riêng ở `plans/<requestId>/PLAN-001`, task `WAITING_APPROVAL` với workflow, dependency và brief; stage lập plan nào đủ file thì đánh Completed, thiếu thì để chờ. Trùng key task hoặc trùng tiêu đề request thì dừng, không ghi gì. |
| **Dùng Generate Plan hiện tại** | Tắt **Requires UI design** ở request và chỉ dẫn pipeline trích BF/FR, tiêu chí nghiệm thu và đường dẫn từ tài liệu nguồn. Ba lượt `requirements → architecture → planning` vẫn chạy. Cách này tránh sinh bộ UX/token mới ở request, nhưng task UI vẫn cần workflow phù hợp hoặc bộ design artifact được đăng ký và duyệt theo gate của `frontend-feature`. |

**Trạng thái 2026-11-27.** Đã có đường nhập (`ai-office:import-plan`, code ở `plan-import.ts`, có test tích hợp). P01 đã được bổ sung stage bằng `--backfill-stages`. Chưa có thư mục plan nào cho P02 trở đi. Ảnh không gắn vào stage được vì `stageContext.documents` chỉ nhận tên file `.md` hoặc `.json` đã nhập cùng plan; `design-spec.md` ghi đường dẫn ảnh để agent tự mở.

API Plans và Tasks hiện công khai thao tác đọc danh sách. Generate Plan là đường hiện có để sinh plan/tasks qua worker. Dán Markdown hoặc dẫn link trong request chỉ cung cấp context cho agent. [Plans API](../personal-workspace/app/src/app/api/ai-office/plans/route.ts) · [Tasks API](../personal-workspace/app/src/app/api/ai-office/tasks/route.ts) · [Runbook](../personal-workspace/docs/ai-office/runbook.md)

### Browser QA và công cụ đã có

| Thành phần | Hiện trạng | Cách dùng cho Mekong |
|---|---|---|
| Stage `browser-qa` trong AI Office | Runner, ô **Browser QA** và profile seed `browser-qa-engineer` đã có. Profile seed dùng `agy`, `gemini-3.8-flash-high`, skill `playwright-cli` và `a11y-debugging`. Các workflow hiện có như `frontend-feature` và `full-sdlc` đã khai báo stage sau Verification khi cả hai cờ đúng | Dùng cùng stage trong `frontend-implementation`. Giữ `requiresUi=true` ở task FE và bật Browser QA từ Plans khi task ở `WAITING_APPROVAL`, trước khi duyệt. Kiểm profile thực tế của project/worker vì cấu hình DB có thể khác seed |
| Playwright CLI | Skill và registry đã có. Lượt rà này `command -v playwright-cli` không trả về executable trong shell hiện tại. Chưa xác nhận CLI chạy được trong môi trường worker | P01-D xác nhận PATH và lệnh help từ môi trường worker. Thiết lập browser, runner `@playwright/test`, fixtures và một smoke spec trên app Mekong. CLI dùng để đi thử UI, test runner dùng để chạy lại spec và chạy CI |
| Chrome DevTools | Có skill `chrome-devtools-cli` ở Personal Workspace. `chrome-devtools` và `chrome-devtools-mcp` trả phiên bản `1.13.0` trên shell hiện tại. Browser QA seed gắn skill `a11y-debugging` | Xác nhận DevTools kết nối browser test do worker mở. Dùng để xem console, network, accessibility và layout khi cần. Báo cáo ghi rõ tool và check thực sự chạy |
| Đường dẫn và bằng chứng | Rule Browser QA mặc định trỏ vào `personal-workspace/app/` và thư mục spec của app đó. Runner có thể ghi nhận `browser_qa.skipped` rồi đi tiếp nếu môi trường không chạy được hoặc thiếu login test | Trước khi chạy Mekong, cấu hình working directory và đường dẫn spec theo project. Dùng URL local của worktree hoặc staging test đã cấu hình, fixtures riêng. Lưu `browser-report.json` và `browser-qa.md` cùng đường dẫn ảnh/trace khi cần. Chỉ nghiệm thu UI sau một lượt chạy thật có kết quả pass. Lượt này chưa chạy Browser QA trên app Mekong |

P01-D bàn giao lệnh smoke và E2E cho từng task FE dùng lại. Browser QA diễn ra trên worktree task **trước Git** để đưa spec đã kiểm vào cùng thay đổi. Khi report test fail, pipeline quay lại Implementation trong giới hạn sửa của task. P10-B chạy lại các kịch bản liên vai trò trên bản tích hợp của đợt release. [Workflow frontend](../personal-workspace/ai-office/config/workflows/frontend-feature.yaml) · [Profile seed](../personal-workspace/ai-office/config/agents/profiles.yaml) · [Rule Browser QA](../personal-workspace/ai-office/config/rules/browser-qa.md) · [Pipeline và kết quả QA](../personal-workspace/app/src/modules/ai-office/pipeline.ts) · [UI bật Browser QA](../personal-workspace/app/src/components/ai-office/plan-viewer.tsx)

## 3. Bảng plan và task

Mỗi plan dùng chung luồng **Import/Generate → duyệt version/digest → chạy task theo phụ thuộc**. Workflow thực thi được gán trên từng task. Hai chuỗi dưới đây áp dụng cho mọi dòng trong bảng:

- **BE / `backend-feature`** — Approval → Implementation → Verification → Security → Git → Final review. Các task thuần backend/infra giữ `requiresUi=false`; Browser QA theo stage được bỏ qua. P01-D và P10-B chạy Playwright trong Verification để kiểm hạ tầng test và luồng tích hợp.
- **FE + Browser QA / `frontend-implementation`** — Approval → Implementation → Verification → Browser QA → Git → Final review. Workflow đề xuất dùng snapshot thiết kế hiện có. Mỗi task FE có kịch bản Browser QA riêng ở cột cuối. Các điều kiện về policy hoặc thiết kế là cổng trước khi đưa phần liên quan vào triển khai. Khi ghi brief thật, mỗi task có link nguồn, mục tiêu một lần chạy, danh sách file được sửa, lệnh kiểm chứng cụ thể và tiêu chí đạt. Từ P02 trở đi, brief của mỗi task FE ghi **nguồn hình** theo bảng "Nguồn hình cho task UI" bên dưới: ảnh nào, panel hay vùng nào của ảnh, và mục ui-ux.md tương ứng. Implementation mở ảnh đó trước khi dựng màn. Browser QA chụp màn hình desktop (khoảng 1440px) và mobile (khoảng 390px), đặt cạnh ảnh nguồn rồi liệt kê từng chỗ lệch trong report: bố cục, thứ tự khối, màu, kiểu chữ, nhãn và trạng thái. Đây là so bằng mắt, không so từng pixel, vì logo và ảnh trong bản vẽ là ảnh tạm. Lệch mà report không giải thích thì Browser QA không đạt.

| Plan | Màn hình / phạm vi | Đầu vào và điểm chờ | Workflow trong plan |
|---|---|---|---|
| P01 · Nền tảng ứng dụng | Khung responsive, DB dev/test, component dùng chung và môi trường QA | Duyệt Architecture, TECH-01 và DS-01 tương ứng; từ tài liệu Architecture/System Design/Design System | `A (BE) → B (BE) → D (BE) → C (FE + Browser QA)`. `E (BE)` chạy khi A/B đã merge |
| P02 · Tài khoản, nhà thầu và Admin | C01, C05, T01, A01, A05 · BF-01, FR-001/002/014/018/020 | P01 theo từng task; ma trận quyền | `A (BE) → B (BE) → D (FE + Browser QA)`. `C (FE + Browser QA)` mở sau A và nền UI |
| P03 · Trang chủ và danh mục công khai | G00–G03 · BF-03, FR-005/006/017 | Assets/copy G00, contract public read, hồ sơ P02 và phần bài công khai P04 | `B (BE) → C (FE + Browser QA)`. `A (FE + Browser QA)` đi riêng khi nền UI và G00 đã duyệt |
| P04 · Bài công trình nhà thầu | T02–T03 · BF-02/FR-002–004; trạng thái D-03 và URL share | P02 và media P05; D-01/D-03/MEDIA-01 đã chốt | `A (BE) → B (BE) → C (FE + Browser QA)`; B chờ P05-A |
| P05 · Media, bình luận và hậu kiểm | G03/A02 · BF-04/07, FR-007–009/012/015/016 | Storage local, browser media và report→hide theo MEDIA-01/D-01 đã chốt | `A (BE) → B (BE) → C (FE + Browser QA)`; schema B sau P04-B, C sau P03-C |
| P06 · Yêu thích | Nút ở G02 và C02 · BF-09, FR-018/020–022 | Customer auth P02 và profile public P03 | `A (BE) → B (FE + Browser QA)` |
| P07 · Xác thực email một khách mỗi bài | T04/C03/C04, nhãn G03/T02 · BF-08, FR-018–020/023 | Email verified match, token14ngày, unique postId, P02/P04; chỉ thủ tục tranh chấp Admin còn mở | `A (BE) → B và C (FE + Browser QA)`; C sau P05-C cùng G03 |
| P08 · Nhu cầu và báo giá nội bộ — Hoãn | A03/T05, BF-05/FR-010/013 ngoài đợt | Hoãn D-02 2026-11-27, không import plan này | Giữ ba key lịch sử, không Start |
| P09 · Trạng thái bài và chia sẻ công khai | G00/G02 thẻ bài; G04 vùng trên URL G03 · D-03 | Dữ liệu P04/P07, không Project/timeline/schema mới; G04 chờ UI-01 duyệt | `A (BE) → B và C (FE + Browser QA)`; C sau P07-C cùng G03 |
| P10 · Sẵn sàng phát hành trên VPS | BE/ops: Compose, ship image, backup/restore, staging load và E2E | TECH-01 đã chốt; các lát active đã merge, không P08/quote/Project | `A (BE) → B (BE E2E) → reviewer quyết định release` |

| Task | Workflow thực thi | Chờ | Kết quả cần nghiệm thu | Browser QA / E2E |
|---|---|---|---|---|
| P01-A · Khởi tạo app và cổng kiểm | BE | Duyệt nền tảng | Tạo web/API skeleton tại `app/` Mekong, lockfile, lint/typecheck/test/build. Build sạch trên worktree | — |
| P01-B · Persistence và môi trường dev/test | BE | P01-A, TECH-01 | DB riêng, Prisma generate, migration nền và integration harness. Chạy được từ checkout mới với DB test riêng | — |
| P01-C · Tokens, layout và component chung | FE + Browser QA | P01-D, DS-01 | Áp tokens, typography, layout, focus, form/feedback, trạng thái loading/empty/error. Kiểm desktop/mobile theo Design System | Smoke layout desktop/mobile, bàn phím và focus form. |
| P01-D · Bộ kiểm browser và fixtures | BE | P01-A/B | Thiết lập Playwright CLI, runner E2E và fixtures theo role, xác nhận worker chạy đúng thư mục app. Smoke chạy lặp lại được và bàn giao lệnh cho các task UI | Verification chạy smoke trên app thật, kiểm mở browser và nạp fixtures. |
| P01-E · Dựng Graphify cho app Mekong | BE | P01-A/B đã merge | Wrapper, cấu hình phạm vi và graph riêng cho Mekong. Kiểm query module/route thật, commit nguồn và khả năng AI Office phát hiện graph | — |
| P02-A · Auth và kiểm quyền server | BE | P01-B | Customer sign-up/login/reset, role/ownership guards và kiểm trạng thái contractor trên quyền quản lý. Kiểm truy cập sai role và thu hồi quyền | — |
| P02-B · Duyệt nhà thầu, hồ sơ và audit API | BE | P02-A | Admin duyệt/từ chối/đình chỉ có audit, contractor tự sửa hồ sơ hợp lệ. Kiểm trạng thái chờ duyệt, khóa và khác owner | — |
| P02-C · Màn tài khoản khách | FE + Browser QA | P01-C, P02-A | C01/C05 có lỗi form, reset, session và quay về hành động verify/favorite đúng đích sau đăng nhập | Sign-up/login/reset với fixtures, kiểm quay về URL hợp lệ và lỗi form. |
| P02-D · Màn nhà thầu và Admin access | FE + Browser QA | P01-C, P02-B | T01/A01/A05 dùng dữ liệu thật, có trạng thái quyết định và lý do. Admin/contractor nhìn thấy đúng thao tác | Admin duyệt/khóa, contractor thấy quyền tương ứng, role khác bị chặn. |
| P03-A · Trang chủ thương hiệu | FE + Browser QA | P01-C, duyệt G00 | G00 có CTA, hero responsive, metadata và liên kết public. Chỉ hiển thị liên hệ chính thức khi đã cấu hình | G00 desktop/mobile, menu, CTA/liên hệ và metadata. So ảnh chụp desktop với `brand-homepage-concept.png`, mobile với phần mobile của `brand-homepage.png`, ghi từng chỗ lệch. |
| P03-B · Public read API và projection | BE | P02-B cho profile, P04-B cho bài | Filter theo địa bàn/dịch vụ, phân trang và DTO bài đã xuất bản. Kiểm bài ẩn/nháp và trường riêng tư | — |
| P03-C · Danh sách, profile và trang bài | FE + Browser QA | P01-C, P03-B | G01/G02/G03 xem được khi chưa login, trạng thái rỗng/lỗi, gallery và phone/Zalo. P05, P06, P07 gắn bổ sung vào phần giao diện do chúng sở hữu | Guest lọc danh sách, mở profile/bài, kiểm empty state và gallery. Header, nav và kiểu chữ khớp G00; G03 so với panel Public của wireframe. |
| P04-A · CRUD bài và revision | BE | P02-B | Title/detail, revision/expectedVersion, approved/active/owner; field trạng thái D-03, chỉ hai giá trị contractor; sửa verified hạ Đã xong chưa xác thực và giữ khách cũ. | Nháp → preview → gửi hiện ngay; quota10/2, lỗi giữ draft, hai status control, copy URL không token; sửa bài verified gỡ nhãn ngay. |
| P04-B · Gắn media và trạng thái xuất bản | BE | P04-A, P05-A | Gắn media đúng revision, quota10/2 đồng thời; submit hợp lệ hiện ngay, Admin hide không bị owner vượt; canonical URL bài để share và ISR invalidation. | Nháp → preview → gửi hiện ngay; quota10/2, lỗi giữ draft, hai status control, copy URL không token; sửa bài verified gỡ nhãn ngay. |
| P04-C · Màn danh sách và editor | FE + Browser QA | P01-C, P04-B | T02/T03 draft/preview/gửi, browser media xử lý MEDIA-01, hai lựa chọn trạng thái contractor, verified read-only, copy URL bài; lỗi giữ draft. | Nháp → preview → gửi hiện ngay; quota10/2, lỗi giữ draft, hai status control, copy URL không token; sửa bài verified gỡ nhãn ngay. |
| P05-A · Storage, upload stream và vòng đời media | BE | P01-B; schema tuần tự sau P04-A | Browser resize1920px webp/jpg~80% bỏ EXIF/GPS và poster; upload stream kiểm loại thật vào storage put/get /data/media. H.264mp4≤30s/25MB, quota500MB/contractor/10GB tổng, warning80%/block100%,30file/giờ/account; worker concurrency1 giữ deleted30ngày/dọn incomplete24h, không transcode/ffmpeg/sharp server/MinIO. | Guest gửi comment5/1 hiện ngay, vượt6ảnh/2video bị chặn; report → Admin ẩn, không pre-approval; draft giữ khi upload lỗi. |
| P05-B · Guest comment, report và hậu kiểm API | BE | P04-A, P05-A; schema tuần tự sau P04-B | Guest comment5/1 hiện ngay, media tách gallery; report bài/comment → Admin hide có lý do/audit, không premoderation; scope/slot/replay/private read kiểm trên server. | Guest gửi comment5/1 hiện ngay, vượt6ảnh/2video bị chặn; report → Admin ẩn, không pre-approval; draft giữ khi upload lỗi. |
| P05-C · Bình luận công khai và Admin xử lý báo cáo | FE + Browser QA | P03-C, P05-B | G03 guest form5/1/browser processing/lỗi giữ draft và bình luận hiện ngay; report → A02 Admin ẩn bài/comment, không queue duyệt trước. | Guest gửi comment5/1 hiện ngay, vượt6ảnh/2video bị chặn; report → Admin ẩn, không pre-approval; draft giữ khi upload lỗi. |
| P06-A · Favorites API | BE | P02-A, P03-B | List/PUT/DELETE riêng từng customer; unique theo cặp, idempotent và đúng quyền sau thay đổi visibility | — |
| P06-B · Nút lưu và danh sách yêu thích | FE + Browser QA | P02-C, P03-C, P06-A | G02/C02 lưu/bỏ/xem lại, yêu cầu login đúng lúc, kiểm contractor không còn khả dụng | Guest → login đúng đích → lưu/xem/bỏ; đổi customer để kiểm cách ly. |
| P07-A · Xác thực email một khách mỗi bài | BE | P02-A, P04-A; schema tuần tự sau P06-A nếu sửa schema, nếu không sau P05-B | Một verifier/email mỗi bài đã xong; email verified match, token một lần14ngày/resend void, đổi email trước lần xác thực đầu hoặc sau decline/withdraw; unique postId trong transaction. Decline/withdraw cho thay email trên cùng record; edit sau verified vẫn reverify cùng khách; public username; provider email/Mailpit. Hai concurrent accepts chỉ một thắng, sai email/expired/void token bị từ chối. Sau decline/withdraw, mời B thay invitedEmail/verifier, token mới/void token cũ, invited/Đã xong chưa xác thực; A không còn quyền thao tác, một record/postId và VerificationEvent giữ cả hai. | — |
| P07-B · Màn mời email và phản hồi xác thực | FE + Browser QA | P02-C, P04-C, P07-A | T04 mời một email/resend cho bài đã xong; C03/C04 email-match/verified, accept/decline/withdraw, link14ngày, edit rồi cùng khách reverify; không auto accept sau login. Sau decline/withdraw, mời B thay invitedEmail/verifier, token mới/void token cũ, invited/Đã xong chưa xác thực; A không còn quyền thao tác, một record/postId và VerificationEvent giữ cả hai. | Nhà thầu mời một email cho bài đã xong; Mailpit nhận link; customer email verified đúng người accept/decline/withdraw, token14ngày/resend/hết hạn; edit rồi cùng khách reverify. Cả decline và withdraw → contractor mời B → A/token cũ bị từ chối → B accept; một record/postId, event/audit giữ cả hai. |
| P07-C · Nhãn xác thực và username công khai | FE + Browser QA | P03-C, P04-C, P07-A, P05-C (cùng file G03) | G03/T02 cùng revision chỉ hiện username và nhãn verified hiện hành; edit/withdraw gỡ nhãn, tách Admin account approval/publication/xác thực. | So revision/username G03/T02 trước/sau accept, decline/withdraw/edit; không email/token hoặc badge toàn contractor. |
| P08-A · Nhu cầu, mời thầu và báo giá API | BE | Hoãn D-02; không Start trong đợt này | Hoãn D-02 (2026-11-27); không import/Start hoặc sửa schema trong đợt này. | — |
| P08-B · Màn Admin nhu cầu/báo giá | FE + Browser QA | Hoãn D-02; không Start trong đợt này | Hoãn D-02; A03 ngoài phạm vi đợt này, thiết kế tương lai chờ UI-01 duyệt. | — |
| P08-C · Màn cơ hội/báo giá nhà thầu | FE + Browser QA | Hoãn D-02; không Start trong đợt này | Hoãn D-02; T05 quote/opportunity không triển khai trong đợt này. | — |
| P09-A · Public DTO trạng thái bài và URL chia sẻ | BE | P03-B, P04-B, P07-A | Public DTO đọc trạng thái/revision/username/share URL từ P04/P07, invalidation ISR; không model/schema/Project/timeline/completion mới. | Guest thấy status đúng trên thẻ bài G00/G02 sau đổi status/accept/withdraw/edit; không filter hoặc timeline ngoài scope. |
| P09-B · Trạng thái trên thẻ bài công khai | FE + Browser QA | P03-A, P03-C, P09-A | Thẻ bài G00/G02 hiện trạng thái D-03, không status filter/timeline vì nguồn không yêu cầu; public theme G00. | Guest thấy status đúng trên thẻ bài G00/G02 sau đổi status/accept/withdraw/edit; không filter hoặc timeline ngoài scope. |
| P09-C · G04 trạng thái và chia sẻ trên trang bài | FE + Browser QA | P03-C, P07-C, P09-A | G04 định nghĩa lại là vùng trạng thái/share trên cùng URL G03, guest read-only, copy URL không token/email; UI-01 duyệt bố cục mới, hidden/unavailable an toàn. | Guest mở cùng URL bài/share read-only, copy URL đúng và không token; hidden/unavailable an toàn; so theo chữ vì G04 cần UI-01. |
| P10-A · VPS, image, backup và kiểm tải staging | BE | P01-D và các lát active trong đợt release (không P08) | Compose VPS web/PG/worker/Caddy có RAM limits; build image dev/ship docker save qua ssh docker load, không next build VPS. Backup pg_dump giữ7/rsync media và restore thật, swap/log/disk alert80%, rate-limit/429/ISR, drift fail, autocannon staging dev~50users; BE/ops không FE. | Verification chạy Playwright liên vai trò trên bản tích hợp active, lưu HTML/JSON report; không quote/Project. |
| P10-B · Luồng tích hợp giữa các vai trò | BE | P10-A và các lát active trong đợt release (không P08) | E2E liên vai trò active: auth/email/token/reverify, guest comment hiện ngay/report-hide, media/quota/favorite và status/share public; lưu report, không quote/Project đợt hoãn. | Verification chạy Playwright liên vai trò trên bản tích hợp active, lưu HTML/JSON report; không quote/Project. |

Schema chain active: `P02-A (nếu delta) → P02-B → P04-A → P05-A → P04-B → P05-B → P06-A (nếu delta) → P07-A`. Task schema trước phải COMPLETED và merge vào `mekong-contractors` trước Start task sau; không song song schema.prisma. Cột Chờ gồm prerequisite nghiệp vụ và ghi chú tuần tự schema; dependency JSON chỉ cùng plan. P08 hoãn; P09 không schema, P10 chỉ status/drift. Mỗi task đổi schema sở hữu schema.prisma + prisma/migrations/, chỉ một migration mới qua `--name pNN_x`, không sửa/đổi tên/xóa migration cũ hoặc migration_lock.toml.

### Nguồn hình cho task UI

Ảnh nằm trong `mekong-contractors/docs/diagrams/`: `brand-homepage-concept.png` (phối cảnh G00 đã chọn), `brand-homepage.png` (bản phác desktop/mobile trước đó), `ui-wireframes.png` (4 panel: Public, Nhà thầu, Customer, Admin) và `design-system-board.png` (bảng màu, nhãn, trạng thái, component). Văn bản ở `docs/ui-ux.md` §3 (danh sách màn) và §10 (wireframe chữ), quy tắc theme ở `docs/design-system.md`.

**Quy tắc theme.** Wireframe dùng nút teal ở mọi panel, kể cả panel Public; điều này lệch với phong cách G00. Trang công khai (G00–G04) lấy màu, kiểu chữ, header và nav theo G00 (xanh rừng, CTA hổ phách, nền sáng, tiêu đề Georgia), chỉ lấy bố cục và thành phần từ wireframe. Khu quản lý (customer, nhà thầu, Admin) dùng bảng màu teal/neutral của Design System.

| Task | Màn | Nguồn hình | Browser QA so với |
|---|---|---|---|
| P02-C | C01, C05 | `ui-wireframes-customer-contractor.png` | ui-ux.md §3 và form/feedback của Design System; theme quản lý |
| P02-D | T01, A01, A05 | A01: panel Admin của wireframe (Quyền nhà thầu, thông báo chờ duyệt, "Xem và duyệt hồ sơ"); T01: `ui-wireframes-customer-contractor.png`; A05: `ui-wireframes-admin.png` | Panel Admin; nhãn "Admin duyệt nhà thầu" trên design-system-board |
| P03-A | G00 | `brand-homepage-concept.png` (desktop), `brand-homepage.png` (mobile) | Hero, nav, CTA, thứ tự khối, màu và kiểu chữ |
| P03-C | G01, G02, G03 | G00 cho header/nav/theme; G03: panel Public của wireframe (gallery 10 ảnh/2 video, nút yêu thích, vùng bình luận); G01, G02: `ui-wireframes-public.png` | Header/nav như G00, bố cục G03 như panel Public, nút theo màu G00 |
| P04-C | T02, T03 | T03: panel Nhà thầu của wireframe (Title, Detail, bộ đếm Ảnh 0/10 Video 0/2, Lưu nháp / Xem lại và gửi bài / Đề nghị khách xác thực) và quota trên board; T02: `ui-wireframes-customer-contractor.png` | Thứ tự trường, bộ đếm, ba nút và trạng thái lỗi upload |
| P05-C | G03 (bình luận), A02 | Form bình luận trong panel Public (Ảnh 0/5, Video 0/1) và component GuestCommentForm trên board; A02: `ui-wireframes-admin.png` | Bộ đếm 5/1, trạng thái chặn file, theme G00 cho form public |
| P06-B | Nút ở G02, C02 | C02: panel Customer (danh sách yêu thích, Bỏ yêu thích); trạng thái Lưu / Đã lưu / Cần đăng nhập để lưu trên board | Ba trạng thái nút; nút ở G02 theo màu G00 |
| P07-B | T04, C03, C04 | C04: panel Customer (revision, Xác nhận / Không xác nhận) và VerificationResponsePanel trên board; T04, C03: `ui-wireframes-customer-contractor.png` | Panel xác thực, revision và lịch sử |
| P07-C | Trạng thái G03, T02 | Ba nhãn tách nghĩa trên board: Admin duyệt nhà thầu / Xuất bản nội dung / Khách xác nhận công trình | Nhãn đúng chữ, màu và vị trí, không gộp nhau |
| P08-B | A03 (hoãn D-02) | Không dựng màn trong đợt này; panel Admin cũ chỉ chữ | Bản thiết kế tương lai chờ UI-01 duyệt |
| P08-C | T05 (hoãn D-02) | Không triển khai trong đợt này | Không Browser QA active |
| P09-B | Status trên thẻ bài G00/G02 | brand-homepage-concept.png và mobile brand-homepage.png; ui-wireframes-public.png khung G02, board status | Theme G00, ba nhãn theo D-03; không lấy timeline/Project cũ |
| P09-C | G04 vùng status/share trên URL G03 | ui-wireframes.png panel Public chỉ bố cục G03; G00 làm theme. Chưa có hình G04 mới | UI/UX §3/§9; UI-01 duyệt G04, screenshot ~1440/~390 và báo giới hạn so hình |

Hình mới (2026-11-27, chưa duyệt): `ui-wireframes-public.png` (G01, G02, theme G00), `ui-wireframes-customer-contractor.png` (C01, C03, C05, T01, T02, T04, T05, T06) và `ui-wireframes-admin.png` (A02, A04, A05); `design-system-board.png` đã vẽ lại theo Design System v0.5. Chỉ còn G04 và A03 không có hình đầy đủ. Các hình có khung D-01–D-03 là placeholder, không phải quyết định.

Màn không có hình vẫn bám ui-ux.md và Design System, nhưng Browser QA chỉ kiểm được theo chữ, nên người duyệt cần xem ảnh chụp trong report trước khi Approve task kế tiếp. Quyết định UI-01 bên dưới chọn có vẽ thêm wireframe hay không.

**Điểm duyệt còn mở.** Ngày 2026-11-27 đã chốt D-01 (một người xác thực mỗi bài, cùng các chi tiết email, hạn link, xác thực lại, từ chối/rút lại, moderation), D-03, TECH-01 và MEDIA-01; D-02 hoãn nên P08 và A03 ra khỏi phạm vi đợt này. Thư mục plan P05, P07, P08, P09, P10 đang được sửa theo các quyết định này. Còn mở: quy trình Admin xử lý tranh chấp xác thực, DS-01 (tokens và mức kiểm render), UI-01 (người dùng chưa duyệt wireframe mới; G04 định nghĩa lại theo D-03). Trần số lượng **10/2 và 5/1** đã có trong baseline. [Quyết định](docs/README.md) · [Business Flow](docs/business-flow.md)

## 4. Luồng từ đề xuất đến chạy task

~~~mermaid
flowchart TD
    A["Duyệt hồ sơ và chốt snapshot tài liệu"] --> B["Settings Projects và worktree đúng phạm vi Mekong"]
    B --> C["Import một request cho từng plan hoặc Generate Plan"]
    C --> D["Soát task, workflow, phạm vi file và dependency"]
    D --> E["Duyệt task theo version và digest của plan"]
    E --> F["Start khi dependency đã COMPLETED và code có trên nhánh nền"]
    F --> G["Implementation → Verification → Security/Browser QA theo workflow → Git → Final review"]
    G --> H["Review và merge kết quả để mở task phụ thuộc"]
    H --> I["Duyệt release và deploy riêng khi đến đợt phát hành"]
~~~

1. **Nhập từ nền tảng trước.** P01 rồi P02. P01 dựng app và môi trường test trước, P01-D mở Browser QA cho các task FE, P01-E dựng graph sau khi code nền đã merge. Khi có tokens và khung công khai, P03-A có thể đi riêng. Chuỗi bài công trình là `P04-A + P05-A → P04-B → P03-B/C → P05-C`. Sau auth và public profile có thể triển khai P06. P07 dùng revision P04. P08 hoãn D-02, không import; P09 đọc trạng thái/share từ P04/P07, không Project/timeline. P10 theo tập tính năng đủ điều kiện phát hành.
2. **Kiểm dependency theo task.** Một plan có 1–50 item; chọn key `TASK-n` theo thứ tự topo trong `tasks.json`. Tách file của từng task và xếp phụ thuộc cho file sửa chung, gồm schema Prisma, package manifest, layout và phần G03. Dependency trong JSON chỉ tra được giữa các task của plan đó. Với nhiều plan, đường nhập cần tạo dependency giữa task ID trong cùng project qua service, hoặc giữ task chờ cho đến khi prerequisite đã hoàn tất và có trên nhánh nền. Kiểm brief/report theo key thực tế nếu AI Office đổi key do trùng. [Schema](../personal-workspace/app/src/modules/ai-office/validation.ts) · [Dependency service](../personal-workspace/app/src/modules/ai-office/service.ts) · [Brief](../personal-workspace/app/src/modules/ai-office/plan-docs.ts)
3. **Giữ artifact riêng theo request và version.** Plan mới do AI Office sinh lưu vào `plans/<requestId>/PLAN-001`. Worker lấy thư mục từ `artifactDir` của plan đã duyệt, nên bản import hiện có cũng có thể trỏ vào thư mục riêng. Khi import P02 trở đi, ghi `artifactDir` riêng và lưu SHA-256 của `tasks.json` cùng các tài liệu để worker kiểm tra trước khi dùng. [Tạo plan](../personal-workspace/app/src/modules/ai-office/planning.ts) · [Đọc cấu hình từng task](../personal-workspace/app/src/modules/ai-office/task-execution.ts)
4. **Duyệt và Start.** Sau khi sinh/import, task ở `WAITING_APPROVAL`. Người duyệt kiểm version/digest, workflow, mã BF/FR, nguồn thiết kế, phạm vi file, lệnh kiểm và chọn task để Approve. Start kiểm approval, dependency `COMPLETED`, giới hạn chạy đồng thời và design approval nếu workflow có stage thiết kế. Đường nhánh mới của task lấy từ default branch, nên kiểm prerequisite đã được merge vào nhánh nền trước Start. `COMPLETED` và việc code đã có trên nhánh nền là hai điều kiện cần kiểm riêng. [Approval/Start](../personal-workspace/app/src/modules/ai-office/service.ts) · [Worktree](../personal-workspace/app/src/modules/ai-office/worktrees.ts) · [Task pipeline](../personal-workspace/app/src/modules/ai-office/pipeline.ts)
5. **Kiểm chứng và bàn giao.** Đưa việc test, security review, commit và final review vào workflow có stage tương ứng. Mỗi task ghi lệnh cụ thể từ app, chẳng hạn `npm run typecheck` và lệnh test theo file/kịch bản sau khi P01 khóa tên scripts. Các task DB dùng DB test riêng, thực hiện dump và ghi đường dẫn theo rule AI Office trước thao tác DB, giữ credential ở môi trường đã cấp. Ghi báo cáo test và commit SHA trước khi mở việc phụ thuộc. [Rule global](../personal-workspace/ai-office/config/rules/global.md) · [Workflow backend](../personal-workspace/ai-office/config/workflows/backend-feature.yaml)
6. **Chạy thử trước khi nhập cả bộ.** Sau các thay đổi AI Office và duyệt nguồn, thử một task backend và một task UI. Kiểm cả hai vào đúng checkout, UI mở được bằng hồ sơ đã gắn, workflow không fallback, task FE thật sự chạy Browser QA và có report pass, plan thứ hai giữ được artifact riêng, và task phụ thuộc nhận được code sau merge. Sau đó nhập các plan đủ điều kiện theo bảng.

### Cấu hình cho từng stage

Trong `tasks.json`, `stageContext` chọn tài liệu và skill riêng cho từng stage. Dùng `documents` để ghi tên artifact đã đăng ký của plan và `skills` để ghi ID trong registry. Mảng `skills: []` dùng cho stage chỉ cần brief hoặc báo cáo. Với plan cũ thiếu trường này, stage dùng skill theo profile và Implementation đọc bộ tài liệu mặc định.

- `allowedFiles` ghi đường dẫn chính xác hoặc thư mục kết thúc bằng `/`. Git kiểm phạm vi trước khi stage file cho task dùng cấu hình stage mới.
- `verificationScripts` ghi `appDir` và các npm script cần kiểm. Với lệnh kiểm khác, ghi lệnh trong `verification`. Verification vẫn chạy qua CLI được gán.
- Task FE ghi `design-spec.md` vào `documents` của Implementation và Browser QA. `documents` hiện chỉ nhận tên file `.md` hoặc `.json` ([schema](../personal-workspace/app/src/modules/ai-office/validation.ts)), nên ảnh không gắn trực tiếp được: `design-spec.md` của plan ghi đường dẫn ảnh và panel cần mở theo bảng "Nguồn hình cho task UI", agent tự mở ảnh trong worktree. Nếu muốn gắn ảnh thẳng vào stage, cần sửa schema và cách nạp tài liệu của AI Office trước khi nhập P02.
- `browserQa` ghi `appDir` và các route cần kiểm trên môi trường test. Final Review nhận các báo cáo Verification, Security và Browser QA đã vượt kiểm tra handoff, kể cả từ lần chạy trước nếu retry đúng stage.

### Ví dụ đường đi của P06 · Yêu thích

Request dẫn BF-09, FR-018/020–022, UI/UX G02/C02 và API favorites trong System Design. Planner sinh hai task. `P06-A` dùng `backend-feature` với API riêng theo customer và kiểm unique/idempotent. `P06-B` dùng workflow UI triển khai từ thiết kế có sẵn, sau khi API và UI profile/auth đã có trên nhánh nền. Người duyệt xác nhận bản plan, Start backend, kiểm kết quả và merge. Sau đó Start UI và chạy Browser QA cho kịch bản **khách chưa login → login về đúng profile → lưu → xem danh sách → bỏ lưu**, kèm kiểm danh sách thuộc đúng customer. [BF-09](docs/business-flow.md) · [UI/UX](docs/ui-ux.md) · [System Design](docs/system-design.md)

## 5. Kết quả nhập thử P01 ngày 2026-11-23

Project `mekong-contractors` và P01 v1 đã có trong [AI Office → Work → Plans](http://localhost:3010/ai-office/work). Plan ID `22e803ff-e9ea-42bf-bdac-2a294d0de724`. Trạng thái kiểm DB ngày 2026-11-27: `TASK-101` đến `TASK-104` đã `COMPLETED`, `TASK-105` và ba task thử `TASK-1`–`TASK-3` đã `CANCELLED`. Plan và Design Approval đã có bản ghi. Các plan P02–P10 vẫn là đề xuất.

P01 có 12 artifact văn bản/JSON và snapshot 10 bản vẽ trong thư mục `diagrams/` của plan. `design-spec.md` liệt kê đường dẫn bản vẽ. `design-source-manifest.json` ghi nguồn và SHA-256. Snapshot lấy từ bản làm việc hiện tại của Mekong, gồm nội dung thiết kế đang chỉnh local. Plan và Design Approval đã được duyệt trên web.

Lượt nhập thử dùng workflow có sẵn `frontend-feature` cho `TASK-104` (P01-C), kèm cổng Design Approval và cờ Browser QA. Bốn task còn lại dùng `backend-feature`. Việc nhập qua DB giữ nguyên nội dung nguồn và bỏ lượt Generate Plan. P01 nhập tay qua DB nên thiếu sự kiện `plan.stages_resolved` và các lượt chạy stage lập plan; script `ai-office:import-plan --backfill-stages` bổ sung các sự kiện này để Overview hiện đủ stage.
