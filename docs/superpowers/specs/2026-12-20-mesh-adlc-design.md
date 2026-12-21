# MESH · ADLC cho các dự án cá nhân · Design

- Ngày: 2026-12-20
- Trạng thái: đã cập nhật sau review P0/P1, chờ duyệt. Các tiêu chí dưới đây là yêu cầu thiết kế, chưa phải kết quả kiểm thử.
- Mockup UI — [Desktop · Overview + Manager](../../../mesh-mockups/desktop-overview-manager.html) · [Mobile · Approvals](../../../mesh-mockups/mobile-approvals.html) · [Mobile · Run trace](../../../mesh-mockups/mobile-run-trace.html) · [Mobile · Manager brief](../../../mesh-mockups/mobile-manager-brief.html). [Bản tham chiếu ban đầu trên Claude](https://claude.ai/artifact/KQcsYemzq6Fumgy7ZVZD6k).
- Repo dự kiến: `/home/yuki/Projects/mesh` (tên tạm). Bản design này nằm tạm trong `Claude-storage` vì repo chưa được tạo; khi tạo repo thì chuyển sang `docs/superpowers/specs/` của repo mới.

## 1. Mục đích và lý do

MESH điều phối các CLI (claude, codex, agy) cho dự án cá nhân từ yêu cầu đến PR đã merge. Luồng thông thường có hai lần bạn duyệt, gồm plan và PR. Khi cần dựng giao diện mới, bạn duyệt thêm design trước khi nối dữ liệu thật. Mục 7.7 quy định cách dùng design đã có và kiểm refactor UI.

MESH kế nhiệm AI Office (`personal-workspace`). Những vấn đề từ AI Office cần giải quyết gồm

- Danh sách stage rải ở 4 nơi (`EXECUTION_STAGES`, `STAGE_STATE/DEFAULT_ROLE`, `REQUIRED_ARTIFACTS`, `KNOWN_STAGE_IDS`), dễ lệch nhau.
- Một job pg-boss chạy cả pipeline; job bị giao trùng phải vá bằng expiry 6 giờ và kiểm `taskRunId`.
- Final review lặp, có task đốt 600–800k token.
- Agent tự nạp khoảng 89 KB hướng dẫn mỗi lượt.
- agy không nghe lệnh "không commit"; không có sandbox của hệ điều hành.
- Claude hết quota 5 giờ thì chỉ báo "exited 1".

Ba điều quan trọng nhất bạn nêu: **input/output của từng stage**, **token và chi phí**, **liên kết các stage để giảm token**.

## 2. Mục tiêu, không làm, coi là thất bại nếu

**Mục tiêu**

1. Chạy một yêu cầu từ đầu đến PR trên repo độc lập có sẵn (gofind, agent-kit…). Bạn duyệt plan và PR, thêm một lần duyệt chung cho cả yêu cầu khi dựng design mới. *(bạn chốt)*
2. Yêu cầu có UI được kiểm trên trình duyệt thật (browser QA) trước khi review. *(bạn chốt)*
3. Mọi stage có hợp đồng input/output rõ, kiểm bằng schema, xem lại được trên UI.
4. Ghi token và chi phí từng lượt, có hạn mức stage, task, toàn yêu cầu và ngày. Công bố rõ phần đo được, phần ước lượng và phần còn thiếu.
5. Cách ly mã dự án và lệnh do agent gọi trong sandbox. Chúng chỉ thấy cây làm việc của mình cùng các đầu vào được cấp, không thấy thông tin đăng nhập, không có quyền push hoặc merge.
6. Có vai trò Manager lo phần ở giữa (retry, chuyển CLI khi hết quota, tách follow-up, báo cáo), không bao giờ duyệt thay bạn.
7. Sau merge, rút bài học từ từng task và số liệu của cả yêu cầu, đề xuất sửa rule, skill, eval để bạn duyệt.
8. UI desktop giống mockup, là trung tâm điều khiển. Màn mobile trong mockup để giai đoạn sau.

**Không làm ở v1**

- Tạo dự án mới từ con số 0 (scaffold repo). Để giai đoạn sau.
- Deploy. v1 kết thúc ở PR đã merge.
- Nhiều người dùng, nhóm, phân quyền nhiều vai. v1 chỉ có bạn, nhưng code phân quyền vẫn theo kiểu mặc định từ chối, gắn theo project, để mở rộng sau.
- Repo không có remote GitHub.
- Dự án là thư mục con trong một repo lớn (ví dụ `personal-workspace` trong life-os, repo có public mirror). v1 chỉ nhận repo độc lập như gofind, agent-kit. *(bạn chốt)*
- Màn mobile và truy cập từ xa. v1 chỉ có desktop, chạy trên localhost. *(bạn chốt)*
- Chuyển dữ liệu từ AI Office. AI Office chạy song song đến khi MESH thay được.
- Gọi API model trực tiếp để làm agent code. Agent code luôn là CLI; API chỉ dùng cho việc nhỏ của Manager nếu cần.

**Coi là thất bại nếu**

- Lệnh của agent đọc được dữ liệu trái phép, secret hoặc phiên của yêu cầu khác, tự push hay merge được.
- Chi phí token mỗi yêu cầu thành công vượt AI Office trên cùng bộ việc tương đương theo mục 17, hoặc giảm token nhờ bỏ kiểm tra bắt buộc.
- Luồng thành công đòi thêm lần duyệt ngoài các cửa đã chốt. Sự cố, từ chối và đổi phạm vi được ghi riêng.
- Giao diện ở route thật sai tiêu chí đã duyệt nhưng browser QA vẫn cho qua.
- Stage nhận nguyên transcript của stage trước thay cho artifact.
- Token đã ghi lệch số CLI báo, tính trùng cache hoặc biến lượt thiếu dữ liệu thành 0.

## 3. Ràng buộc

- Máy: Ubuntu, 56 nhân, 62 GB RAM, ổ trống khoảng 678 GB. Docker 29.10 (rootful, user nằm trong nhóm `docker`), bubblewrap có sẵn. CLI hiện có: Claude Code 2.1.332, codex-cli 0.171.0, agy 1.6.0.
- Quy ước repo (`AGENTS.md` của Claude-storage áp dụng cho cả repo mới): tài liệu tiếng Việt, file rule tiếng Anh, tên file tiếng Anh kebab-case, không commit secret, bài học vào `memory.md`, test tích hợp dùng DB test riêng.
- Tài khoản git: commit bằng `QuyTran-3012` qua config local của repo; remote dùng alias SSH `github-2`.
- Quota: claude có cửa sổ 5 giờ; agy từng hết quota sau khoảng 20 lượt / ngày (HTTP 429); codex plus có cửa sổ 5 giờ. Thiết kế phải chịu được việc một CLI hết quota giữa chừng.

## 4. Các hướng đã cân nhắc

**Backend**

| Hướng | Đánh đổi | Kết quả |
|---|---|---|
| A. Repo mới, TypeScript (Next.js + Prisma + pg-boss), chép phần chạy tốt của AI Office | Nhanh nhất vì chép được code và test; chỉ một ngôn ngữ | Không chọn |
| B. Repo mới chỉ có UI, gọi backend AI Office | Có màn hình nhanh nhất nhưng giữ nguyên lỗi lõi | Loại |
| **C. Backend Python FastAPI + frontend Next.js** | Khớp ai-engineer-roadmap, hợp với eval / pgvector / phân tích chi phí; phải viết lại adapter, worker, test; hai ngôn ngữ | **Bạn chọn** |

**Sandbox**

| Hướng | Đánh đổi | Kết quả |
|---|---|---|
| **Container Docker mỗi lượt chạy** | Cách ly bằng container, proxy và chính sách CLI. Phải kiểm chứng cơ chế đăng nhập riêng | **Bạn chọn** |
| bubblewrap trên máy | Phải vượt cùng bộ kiểm cách ly và đăng nhập như Docker | Chỉ nghiên cứu cho agy ở M0. Chưa đạt thì tắt agy |
| Máy ảo (microVM) | Chắc nhất, quá nặng cho một người dùng | Loại |

**Mức tự động**

| Hướng | Kết quả |
|---|---|
| **Duyệt plan và PR, phần giữa do Manager** | **Bạn chọn** |
| Duyệt mọi stage | Loại: bạn thành người bấm nút |
| Chỉ duyệt PR | Loại: không chặn được plan sai từ đầu |
| Thêm cửa duyệt design khi dựng UI mới | **Bạn chọn**. Duyệt một lần cho cả nhóm UI theo mục 7.7 |

**Prototype UI để duyệt design**

| Hướng | Đánh đổi | Kết quả |
|---|---|---|
| **a. Viết bằng stack của dự án** (component trong repo + dữ liệu mẫu, xem qua route preview chỉ có ở dev) | Component dựng cho prototype là component dùng thật, `implement` chỉ nối dữ liệu; lượt dựng prototype tốn hơn và cần app chạy được trong sandbox | **Bạn chọn** |
| b. HTML tĩnh dùng token | Rẻ, không phụ thuộc stack; là bản bỏ đi, `implement` dựng lại và dễ lệch | Chỉ dùng làm đường lui khi app không chạy được trong sandbox |

Repo chưa có component thì `ui_prototype` tạo component mới; chưa có token thì `ui_design` tạo token mới (mục 7.7).

**Engine và framework agent**: dùng **Procrastinate** (queue chạy trên Postgres, giống pg-boss) cho v1. Temporal / Hatchet có SDK Python nếu sau này cần engine bền hơn; thiết kế stage-là-job (mục 7) giữ đường đổi engine mở. Không dùng Mastra / LangGraph / OpenAI Agents SDK làm lõi vì agent là CLI. harness2 (google-research) không dùng làm nền; chỉ mượn ý tưởng: chia harness thành phần (prompt, guardrail, memory, skill, tool), thư viện bài học theo lĩnh vực, tách chấm điểm khỏi báo cáo.

## 5. Kiến trúc tổng thể

```
 Trình duyệt desktop (localhost)
        │  HTTPS + SSE
 ┌──────▼──────┐      ┌───────────────┐
 │ web         │─────▶│ api (FastAPI) │──┐
 │ Next.js     │ REST │ auth, CRUD,   │  │
 └─────────────┘      │ duyệt, SSE    │  │
                      └──────┬────────┘  │
                             │ enqueue   │
                      ┌──────▼────────┐  │      ┌──────────────┐
                      │ worker        │──┼─────▶│ Postgres 17  │
                      │ Procrastinate │  │      │ + pgvector   │
                      │ engine, git,  │◀─┘      └──────────────┘
                      │ Manager rules │
                      └──────┬────────┘
               điều phối     │      (chỉ worker có Docker socket)
        ┌────────────────────▼─────────────────────────┐
        │ Bộ điều khiển CLI + xác thực → proxy model   │
        │         │ chỉ chuyển yêu cầu tool đã kiểm    │
        ├─────────▼────────────────────────────────────┤
        │ Sandbox riêng từng request                   │
        │ Tool / mã dự án   Verify   Preview   DB test │
        │ Tải dependency qua proxy riêng khi cần       │
        └──────────────────────────────────────────────┘
```

- **web**: Next.js + TypeScript + Tailwind + shadcn + React Flow. Client TypeScript sinh tự động từ OpenAPI của api, không viết tay kiểu dữ liệu.
- **api**: FastAPI + Pydantic v2 + SQLAlchemy 2 + Alembic. Không chạy agent.
- **worker**: process riêng. Chạy stage, gọi Docker, làm mọi thao tác git cần quyền (commit, push, mở PR, merge), áp policy của Manager.
- **runner**: chạy đúng CLI được chọn. Tách nơi xác thực CLI khỏi nơi thực thi tool và mã dự án theo mục 6.2. Chỉ bật tổ hợp CLI và môi trường đã qua kiểm chứng M0.
- **egress-proxy** kiểm soát đích kết nối theo project và vai trò. Worker thiết lập giới hạn mạng bên ngoài tiến trình con. `HTTPS_PROXY` chỉ là cấu hình định tuyến.

## 6. Sandbox

### 6.1 Thư mục

```
~/mesh-sandbox/                       chỉ worker được ghi
  projects/<slug>/repo                bản clone từ remote GitHub, không đụng repo gốc trong ~/Projects
  projects/<slug>/worktrees/<request-key>   một worktree, một branch cho mỗi yêu cầu (xem 7.5)
  artifacts/<request-key>/<stage-run-id>/
  sessions/<request-id>/<stage-run-id>/    dữ liệu phiên đã lọc, do worker quản lý
  cache/<slug>/<request-id>/<attempt-id>/  lớp ghi riêng, xóa sau lượt chạy
```

Repo gốc trong `~/Projects` không bao giờ được gắn vào container. Sau khi PR merge, bạn tự `git pull` ở repo gốc như bình thường.

### 6.2 Container của một lượt chạy

Mã repo, script cài đặt, lệnh do model gọi, output CLI và ứng dụng preview đều thuộc vùng không tin cậy. Worker sở hữu clone, lịch sử Git, cấu hình quyền, bộ kiểm và Docker socket. Worker không chạy lệnh lấy từ repo trên máy chủ.

| Thành phần | Quyền đọc | Quyền ghi |
|---|---|---|
| Bộ xác thực và tiến trình điều khiển CLI | Chỉ thông tin đăng nhập dành cho CLI đã chọn, ngoài môi trường thực thi lệnh | Trạng thái xác thực do dịch vụ quản lý |
| Tool của agent | Snapshot của yêu cầu, input và skill đã khóa, không có metadata Git dùng chung | Output và thư mục tạm riêng. Chỉ `implement` kể cả vòng sửa có bản sao làm việc được ghi |
| `ui_prototype`, `reproduce` | Snapshot chỉ đọc | Patch và manifest trong output, worker kiểm rồi áp |
| Verify, security, preview | Snapshot cần kiểm và cấu hình test tương ứng, không có HOME hay phiên CLI | Thư mục build, cache, DB dùng một lần và kết quả riêng. Không sửa snapshot nguồn |
| Worker | Clone, artifact đã xác thực và trạng thái điều phối | Áp patch, tạo checkpoint, commit, push, mở và merge PR theo policy |

- Tách vùng thực thi tool bằng ranh giới hệ điều hành. Chỉ cho phép giao thức gọi tool với các thao tác đã định nghĩa. Không để shell, hook hay subprocess của repo chạy trong môi trường có thông tin đăng nhập của CLI. Nếu CLI yêu cầu chung quyền đọc credential với lệnh agent và chưa tách được, loại CLI đó khỏi cả danh sách chính và dự phòng. M0 kiểm bằng dữ liệu giả trước khi thử tài khoản thật.
- HOME, vùng ghi và ID phiên riêng từng lượt. Chỉ nhập lại dữ liệu phiên tối thiểu đã lọc từ đúng project, request, task, CLI và nguồn checkpoint khi sửa. Không gắn nguyên HOME cũ. Cache dùng chung nếu có phải bất biến, chỉ đọc và xác minh theo lockfile cùng digest image.
- Container chạy UID không phải root, rootfs `--read-only`, tmpfs riêng, `--cap-drop ALL`, `--security-opt no-new-privileges`, giới hạn CPU, RAM, PID, dung lượng và thời gian. Không gắn Docker socket, thư mục đăng nhập của máy, SSH, Git config, file `.env` thật hay clone gốc. Xóa container và vùng ghi tạm sau khi đối soát kết quả.
- Image nền theo stack (`runner-node22`, `runner-python-uv`, biến thể Playwright) ghim digest. Dockerfile riêng phải được duyệt và build cách ly, không cấp socket, secret hay quyền host cho bước build.

Chính sách CLI bổ sung giới hạn lệnh Git, đọc ngoài phạm vi, nạp hook và tool. M0 kiểm cấu hình hiệu lực của từng phiên bản, kể cả khi resume. Ranh giới hệ điều hành phải giữ được khi CLI bỏ qua chỉ dẫn trong prompt.

### 6.3 Mạng và preview

- Worker tạo mạng internal và sidecar riêng từng request. Giới hạn kết nối nội bộ theo vai trò, chặn đường trực tiếp tới host, API MESH, mạng khác và DB của request khác. Kiểm cả khi bỏ biến proxy. [Docker mô tả internal vẫn cho các container cùng mạng liên lạc](https://docs.docker.com/reference/cli/docker/network/create/#network-internal-mode---internal).
- Chỉ bộ điều khiển CLI được gọi domain model tương ứng. Bước lấy dependency qua proxy chỉ đến registry đã duyệt (mặc định npm, PyPI, files.pythonhosted.org). Test và preview mặc định không ra Internet. Thêm domain là thao tác cấu hình của bạn, ghi audit và áp cho phiên bản cấu hình mới.
- Preview của `design_check`, `gate_design` và `browser_qa` không có CLI. Proxy publish trên loopback, xác thực đường dẫn tới đúng preview có hạn dùng. Dùng hostname riêng cho từng preview và khác host console. [Cookie không cách ly theo cổng](https://www.rfc-editor.org/rfc/rfc6265#section-8.5). Cookie console chỉ dành cho host console. Proxy loại cookie và header xác thực của console, chặn đặt cookie sang miền console. Không cho preview gọi API điều khiển bằng phiên của bạn.
- Đóng preview khi hết hạn, bị hủy hoặc cửa duyệt đóng. Mở lại phải dùng đúng snapshot và dữ liệu thử đã duyệt. Tắt sidecar, xóa mạng và thu hồi quyền sau khi kết thúc yêu cầu.

### 6.4 Kiểm phạm vi và thao tác Git của worker

1. Trước mỗi lần áp thay đổi, ghi lại cây nguồn. Worker tự tính thay đổi từ bản sao hoặc patch, bao gồm file mới, xóa, cả hai đầu đổi tên, mode và symlink. Không tin danh sách do agent báo, commit của agent hay chỉ riêng `git diff` trên file đã track.
2. Kiểm đường dẫn chuẩn hóa, chặn thoát thư mục, metadata Git và file bảo vệ. Đối chiếu từng thay đổi với `allowed_files` của **chính task**. Patch prototype cấp request phải ánh xạ mỗi file với task sở hữu. File tạm preview có danh sách riêng do plan duyệt, không được đè file sản phẩm. Test, lockfile và file sinh tự động cần quy tắc tường minh trong plan. Cấu hình CI, script test và rule cần đường dẫn chính xác.
3. Ngoài phạm vi thì từ chối áp, gửi danh sách về stage tạo patch để sửa một lần. Vẫn sai thì dừng trước push. Muốn mở rộng phải sửa và duyệt lại plan. Nếu có dấu hiệu vượt ranh giới sandbox thì dừng ngay, không cho tự sửa. Task B không được sửa file chỉ cấp cho A dù cả hai cùng request.
4. Sau các task, worker dựng cây sạch từ phần thay đổi đã nhận, bỏ đúng file preview tạm, giữ story đã duyệt. Kiểm lại toàn diff so với `base_sha` và danh sách staging theo hợp phạm vi đã duyệt. Không tự loại thay đổi lạ để tiếp tục. Tạo commit ứng viên local, lấy `head_sha` trước khi kiểm cuối ở mục 8. Không chạy hook của repo trên host.
5. Chỉ worker được push đúng commit ứng viên, tạo PR và merge sau duyệt. Mọi lệnh kiểm repo chạy trong sandbox từ checkout mới. Worker chỉ điều phối và thu kết quả.

### 6.5 Secret và artifact

- Không cấp secret production. Chỉ cấp quyền test ngắn hạn vào đúng dịch vụ cần dùng và đúng DB tạm. Mã hóa cấu hình test lưu trong MESH, thu hồi sau lượt chạy.
- Worker chỉ nhận file thường trong output đã giới hạn kích thước, kiểm schema, nguồn, digest và quét secret trước khi xuất bản. Lọc log, ảnh, diff và nội dung PR theo loại. Chặn artifact nghi có secret, không phát qua SSE, log hoặc đưa lên GitHub. Không gửi toàn bộ artifact cho `open_pr`.

## 7. Workflow và stage registry

### 7.1 Một nơi khai báo stage

Khai báo stage và workflow trong `workflows/*.yaml`, kiểm bằng Pydantic khi khởi động. UI, engine, ngân sách và validator dùng chung registry. Mỗi request ghim phiên bản registry và policy. Ví dụ rút gọn cho feature, các tên trong `inputs` là đường dẫn đã phân giải từ manifest của bước trước.

```yaml
stages:
  implement:
    kind: llm
    scope: task
    role: developer
    cli: { default: codex, fallback: [claude] }
    model_tier: strong
    inputs: [plan.task, context_pack.slice, acceptance]
    optional_inputs: [prototype, repro, repair_report, handoff]
    outputs: [diff, handoff]
    write_mode: isolated_copy
    budget: { max_tokens: 400000, max_minutes: 30 }
    resume_session_on_fix: false  # chỉ bật sau khi M0 chứng minh an toàn và tiết kiệm
workflows:
  feature:
    planning: [context_pack, intake, plan, gate_plan]
    design:
      when: request.needs_design
      stages: [ui_design, ui_prototype, design_check, gate_design]
    per_task: [implement, verify]
    final:
      prepare: clean_candidate
      stages: [verify, browser_qa, security, review, open_pr, gate_pr, learn]
      when: { browser_qa: request.touches_ui }
```

`clean_candidate` là thao tác Git của worker ở mục 6.4. `verify` dùng lại ở hai phạm vi. Khi nạp registry, kiểm đồ thị không có chu trình ngoài vòng sửa khai báo, mọi nhánh có nguồn cấp input, stage ghi được output theo quyền và có ngân sách hữu hạn. Trước dispatch, kiểm lại các điều kiện theo plan thực tế. Thiếu điều kiện thì báo rõ lỗi trước khi gọi CLI.

**Năm workflow v1** *(bạn chốt)*. Bạn chọn loại khi tạo yêu cầu. `intake` hoặc `plan` với small-change có thể đề nghị đổi loại. Bạn quyết định ở cửa plan. Đổi loại phải tạo lại hợp đồng, kiểm các task phụ thuộc và hiển thị plan mới trước khi duyệt.

| Loại | Khác biệt | So với AI Office |
|---|---|---|
| `feature` | Chạy theo ví dụ trên | Gộp frontend, backend và full SDLC đến merge |
| `bugfix` | Sau duyệt plan, chạy `reproduce` cho từng lỗi trên base trước mọi thay đổi sản phẩm, rồi đến nhóm design nếu cần. Giữ test trong PR và chạy lại sau sửa | Bắt buộc có bằng chứng tái hiện |
| `small-change` | `context_pack → plan → gate_plan` rồi dùng các bước chung. Plan nhận yêu cầu gốc và tạo luôn tiêu chí nghiệm thu | Gộp intake vào plan |
| `refactor` | Được tái cấu trúc code nhưng phải giữ hành vi. Với test chỉ được thêm, cấm sửa hoặc xóa test cũ. Có UI thì chụp baseline từ base, bỏ nhóm design và yêu cầu sai lệch ảnh 0% | Giữ nguyên hành vi |
| `ui-feature` | Bắt buộc có task UI và browser QA. Nếu bạn có design, chốt bản lưu tại cửa plan và bỏ nhóm dựng design | Hỗ trợ ảnh, HTML và link đã đóng băng |

`hotfix` để sau vì gắn với deploy.

Có 17 loại stage. Số job thực tế tùy workflow, số task và vòng sửa. Worker tính `request.touches_ui` và `request.touches_backend` bằng phép OR trên các task được giữ lại. `request.needs_design` đúng khi có UI, không phải refactor và chưa có bộ ảnh chuẩn được bạn duyệt kèm plan. Khi thay đổi file thực tế cho thấy phân loại sai, chặn và lập lại plan trước khi bỏ qua kiểm tra bắt buộc.

```
context_pack → (intake) → plan → [gate_plan] → (reproduce)
  → (ui_design → ui_prototype → design_check → [gate_design])
  → (implement → verify theo task) × số task
  → tạo ứng viên sạch → verify toàn yêu cầu → (browser_qa)
  → security → review → open_pr → [gate_pr] → learn
```

### 7.2 Stage và hợp đồng input/output

| Stage | Loại | Input | Output | Ghi chú |
|---|---|---|---|---|
| `context_pack` | deterministic | repo ở base, cấu hình đã ghim | `context_pack.json` | Tạo summary, stack và chỉ mục để cắt slice theo task |
| `intake` | llm rẻ | yêu cầu, summary | `requirements.md`, `acceptance.json` | Bỏ ở small-change |
| `plan` | llm mạnh | yêu cầu, pack, requirements và acceptance nếu đã có, phản hồi khi bị từ chối | `plan.json`, `plan.md`, riêng small-change thêm `requirements.md`, `acceptance.json` | Một lượt cho small-change. Worker kiểm task, skill, phạm vi, lệnh test và phụ thuộc |
| `gate_plan` | gate | plan, acceptance, skill, cấu hình và baseline nếu có | approval theo phiên bản | Bạn duyệt phạm vi thực chạy |
| `reproduce` | llm + worker | lỗi, task, acceptance, slice, base | patch test, `repro.json` | Worker áp riêng test lên base và xác nhận thất bại đúng nguyên nhân |
| `ui_design` | llm | task UI, acceptance, design system | `design-spec.md`, `tokens.json` | Một lần mỗi phiên bản design |
| `ui_prototype` | llm | spec, token, design system, phạm vi từng task, phản hồi | patch, `prototype.json` | Worker kiểm và áp patch, gồm component, theme, route tạm và dữ liệu mẫu |
| `design_check` | deterministic | snapshot prototype, manifest, token | `design_check.json`, ảnh theo trạng thái | Kiểm token, axe, console và đủ ảnh |
| `gate_design` | gate | plan, spec, token, snapshot, ảnh, kết quả và preview | approval theo digest | Bạn duyệt một lần cho cả nhóm UI |
| `implement` | llm | task, slice, acceptance, prototype hoặc repro khi có, chỉ dẫn sửa và handoff khi chạy lại | diff, `handoff.json` | Worker kiểm diff thật, lập checkpoint sau khi nhận |
| `verify` | deterministic | checkpoint task hoặc commit ứng viên, bộ lệnh đã duyệt, test tái hiện, tiêu chí | `verify.json` | Chạy theo task và chạy toàn bộ suite bắt buộc trên ứng viên cuối |
| `browser_qa` | deterministic + llm tùy tiêu chí | ứng viên, route thật, baseline, fixture, acceptance | `browser_qa.json`, ảnh và vùng lệch | Một lần cho mỗi ứng viên có UI |
| `security` | deterministic + llm khi cần | diff ứng viên so với base, policy | `security.json` | Quét gitleaks và semgrep mọi ứng viên. LLM chỉ đọc phần bị gắn cờ khi liên quan backend |
| `review` | llm mạnh | diff, acceptance, bảng bằng chứng theo tiêu chí, các handoff và verify theo task, verify cuối, security, QA nếu có | `review.json` | Tách lỗi chặn và đề xuất độc lập |
| `open_pr` | deterministic | ứng viên, manifest hợp lệ, tóm tắt đã lọc | `pr.json` | Tạo hoặc cập nhật đúng PR của request |
| `gate_pr` | gate | PR, manifest, kết quả kiểm và review còn hiệu lực | approval, biên nhận merge | Bạn duyệt, worker kiểm lại trước merge |
| `learn` | llm rẻ | số liệu và bằng chứng đã lọc theo request | `lessons.json`, đề xuất rule hoặc eval | Chỉ áp dụng sau khi bạn duyệt riêng |

**Quy tắc bàn giao**

- `context_pack.slice` là phần chỉ mục ứng với file được phép và phụ thuộc trực tiếp. `plan.task` là đúng phần tử đang xử lý. Agent có thể đọc thêm snapshot khi cần. Ghi nhận token đọc thêm, không nối transcript giữa các stage.
- Mọi artifact có `id, kind, schema_version, project_id, request_id, scope, task_id, stage_run_id, attempt_id, base_sha, snapshot_id, sha256, created_at`. `task_id` bắt buộc với scope task và để null với scope request. Trước plan vẫn có request và snapshot base. Sau khi tạo ứng viên phải có `head_sha` cho mọi bằng chứng cuối.
- Stage cấp task gồm `implement`, `reproduce` và `verify` theo task. Các stage còn lại và `verify` cuối thuộc request. Với `reproduce`, mỗi lỗi có một task chịu trách nhiệm. Phải chạy lại đúng test khi task hoàn tất và trên ứng viên cuối.
- Worker kiểm schema, digest tự tính, nguồn tạo, quan hệ với request và lần chạy đang có quyền ghi. Thiếu, sai hoặc nhầm phiên bản thì `artifact_invalid`. Kết quả test, diff, hash và số ca phải được worker đối chiếu với đầu ra thực tế.
- Worker tạo bảng `criterion_id → task_keys → artifact_ids → kết quả`. Không lấy bản ghi mới nhất theo tên file. Chỉ dùng artifact đúng task, checkpoint và lần chạy đã được chấp nhận. Bằng chứng cấp task giúp truy vết, quyết định merge dựa trên kết quả cuối của cùng ứng viên.

### 7.3 Schema chính (rút gọn)

```text
acceptance.json  { criteria: [{ id, text, how_to_check: test|manual|metric, required, expected }] }
context_pack.json{ base_sha, summary, tree: [path], symbols: {path: [name]}, commands: {test, lint, typecheck, build, dev},
                   rule_sources: [{ path, sha256 }], size_bytes, config_digest, extractor_version,
                   design_system: { token_sources: [path], tokens: {..}, components: [{ name, path }],
                                    preview_mode: route|storybook|static_html },
                   stack: { lang: [..], framework: [{ name, version }], ui: [..], db: [..], test: [..],
                            signals: [{ source: path, evidence }] } }
plan.json        { version, digest, base_sha, workflow, acceptance_digest, config_digest, baseline_digest?,
                   tasks: [{ key, title, goal, allowed_files: [glob], depends_on: [key],
                             tests: [..], criteria: [id], touches_ui, touches_backend, risk: low|med|high,
                             ui?: { routes: [path], states: [name], new_components: [path], preview_files: [path] },
                             skills: [{ id, stage, reason, source: auto|plan, cli, sha256 }] }],
                   required_suites: [id], missing_skills: [{ stack_item, note }], suggested_type? }
repro.json       { test_id, file, test_sha256, command, exit_code, failure_signature, output_tail, failed_before_fix }
tokens.json      { used: {..}, proposed: [{ name, value, why }], digest }
prototype.json   { mode: route|storybook|static_html, preview_urls: [..], states: [..],
                   components: { reused: [name], created: [{ name, path }] }, preview_only_files: [path],
                   changes: [{ path, task_key }], patch_sha256, snapshot_id }
design_check.json{ hardcoded_values: [{ file, line, value }], axe: [{ rule, impact, target }],
                   console_errors: [..], screenshots: [{ comparison_key, path, sha256 }], passed }
browser_qa.json  { baseline_digest, routes: [{ url, console_errors, request_errors, axe, screenshot }],
                   visual_diff: [{ comparison_key, actual_sha256, expected_sha256, ratio, passed }],
                   criteria: [{ id, result: pass|fail|skip|unverified, note }], passed }
handoff.json     { task_key, changed_files: [..], decisions: [..], open_questions: [..], tests_added: [..] }
verify.json      { scope, snapshot_id, head_sha?, commands: [{ cmd, exit_code, duration_s, output_tail }],
                   suites: [{ id, executed, passed, failed, skipped, test_ids: [..] }], passed }
security.json    { findings: [{ tool, rule, file, line, severity, status }], llm_notes, passed }
review.json      { verdict: approve|changes, must_fix: [{ task_key, file, problem, fix }], follow_up: [{ title, why }] }
evidence.json    { base_sha, head_sha, plan_digest, design_digest?, config_digest, task_checkpoints: [..],
                   criteria: [{ id, task_keys, artifact_ids, result }], verify_id, browser_qa_id?, security_id, review_id, digest }
pr.json          { repo, branch, base_sha, head_sha, evidence_digest, url, number }
lessons.json     { lessons: [{ text, scope: project|global, evidence }], proposals: [{ target, change }] }
```

Builder hoàn thiện các schema bằng Pydantic. Worker tính digest từ nội dung chuẩn hóa, loại chính trường digest đang tính. Bảng tiêu chí được dựng trước review. Sau review worker thêm ID báo cáo rồi khóa `evidence.json`. Mọi trường có dấu hỏi chỉ được vắng theo điều kiện workflow.

### 7.4 Trạng thái task và vòng lặp

Request đi từ `planning` qua `waiting_approval`, `running`, `pr_open` đến `merged`. Task đi từ `planned` qua `queued`, `running` đến `completed` khi checkpoint qua verify. Request và task có thể `paused`, `blocked`, `failed` hoặc `cancelled` trước khi hoàn tất. Stage run có trạng thái `queued, running, waiting_approval, succeeded, failed, skipped, cancelled`. Một lượt thử có ID riêng. Cửa duyệt lưu trạng thái rồi nhả khóa, không giữ tiến trình chờ.

- Mỗi stage là một job Procrastinate. Khóa theo request, kiểm trạng thái và số thế hệ của lượt chạy trong DB. Chỉ lượt còn quyền mới được ghi checkpoint, công bố kết quả hay phát job kế. Chốt kết quả, trạng thái và sự kiện cần phát trong một giao dịch. Giao lại job đã xong thì trả kết quả cũ.
- Khi mất heartbeat, thu hồi quyền lượt cũ, xác nhận container cũ đã dừng, cách ly diff dở và đối soát usage trước khi chuyển CLI hoặc thử lại. Không xác nhận được thì `blocked`. Phục hồi từ checkpoint đã kiểm gần nhất. Không dùng chung vùng ghi của hai lần thử.
- Trước push, mở PR hay merge, lưu ý định với khóa duy nhất theo project, request, loại thao tác, base và head. Nếu mất phản hồi, đối soát branch, PR và trạng thái merge trên GitHub trước khi thử lại. Đã thành công thì lưu biên nhận, sai SHA hoặc chưa xác định được thì dừng. Chỉ cập nhật branch khi head từ xa vẫn đúng phiên bản dự kiến.
- `reproduce` phải chạy đúng test, thất bại đúng assertion ở base và pass sau sửa với cùng nội dung test. Lỗi hạ tầng, lỗi biên dịch hoặc không chạy test không chứng minh đã tái hiện lỗi. Thử viết lại test một lần rồi dừng nếu vẫn không tái hiện được.
- Sửa code sau verify, QA hay review luôn quay về task sở hữu lỗi. Dựng lại từ checkpoint trước task đó, áp phần thay đổi đã nhận của chính task làm điểm xuất phát cho lượt sửa. Giữ patch của các task độc lập để áp lại theo thứ tự sau khi xác minh, dừng nếu xung đột. So cây trước và sau sửa. Không có thay đổi thì dừng ngay. Vô hiệu kết quả của task bị sửa và các task phụ thuộc, kiểm lại theo thứ tự phụ thuộc rồi tạo ứng viên mới. Mọi nhánh sửa cùng đi qua mục 8, giới hạn ở mục 11.
- Chỉ `follow_up` không chặn mới thành việc mới ở `planned`, liên kết về finding gốc và chống tạo trùng. Lỗi `must_fix` chưa giải quyết luôn chặn PR.

### 7.5 Yêu cầu, task, branch và PR *(quyết định của Claude)*

- Một yêu cầu → một plan → nhiều task. Một yêu cầu có **một branch** `mesh/<request-key>`, **một worktree** và **một PR**.
- Task chạy lần lượt theo `depends_on` trong cùng worktree (v1 không chạy song song trong một yêu cầu; các yêu cầu khác nhau thì chạy song song được). Mỗi task có `implement` + `verify` riêng.
- Nhóm dựng UI chạy chung cho yêu cầu khi cần. Kiểm cuối, review và duyệt PR áp cho từng ứng viên. Chỉ một PR cho cả request, cập nhật PR đó khi sửa. Thất bại của `learn` sau merge chỉ được thử lại riêng, không mở lại luồng Git.
- Yêu cầu lớn thì `plan` có thể đề xuất tách thành nhiều yêu cầu (mỗi cái một PR); việc tách cần bạn đồng ý ngay tại cửa duyệt plan.

### 7.6 Chọn skill theo stack *(bạn chốt; chi tiết là quyết định của Claude)*

AI Office gắn skill cố định theo stage, chỉ lọc theo nhãn `ui` / `backend`, và nhét cả SKILL.md vào prompt. MESH chọn theo **stack của repo** và **file của từng task**:

1. **Nhận stack, không dùng LLM.** `context_pack` đọc `package.json` (dependencies + devDependencies), `pyproject.toml` / `requirements*.txt`, lockfile, và file cấu hình (`components.json`, `prisma/schema.prisma`, `tailwind.config.*` / `@theme`, `playwright.config.*`, `vitest.config.*`, `alembic.ini`, `next.config.*`, `Dockerfile`). Kết quả là `context_pack.stack`, mỗi mục có bằng chứng (file nào, dòng nào). Ví dụ gofind: Next + React + TypeScript + zod, test Vitest + Playwright, không có Tailwind, shadcn, Prisma.
2. **Registry skill có điều kiện** (`config/skills.yaml`):

   ```yaml
   - id: vercel-react-best-practices
     stages: [ui_prototype, implement, review]
     when: { deps_any: [react, next], task_files_any: ["**/*.tsx", "**/*.jsx"] }
     source: { kind: workspace-skill, root: personal-workspace, path: .claude/skills/vercel-react-best-practices/SKILL.md, sha256: ... }
   - id: prisma-client-api
     stages: [implement, review]
     when: { deps_any: ["@prisma/client"], task_files_any: ["**/*.ts"] }
     source: { kind: workspace-skill, root: personal-workspace, path: .claude/skills/prisma-client-api/SKILL.md, sha256: ... }
   ```

   Trước khi có plan, chọn skill lập plan theo yêu cầu và stack đã nhận diện. Sau khi có task mới xét `allowed_files` cùng stack cho các stage tiếp theo. Task chỉ sửa `src/lib/planner.ts` không tự nhận skill React. Nguồn skill phải có root xác định. Không tìm thấy bản đã ghim hoặc sai hash thì chặn.
3. Plan có thể đề nghị thêm hoặc bỏ skill kèm lý do. Worker xác minh nguồn, phụ thuộc, quyền và khả năng hỗ trợ của từng CLI chính lẫn dự phòng. Khóa bảng task → stage → skill → lý do → CLI → hash vào digest plan. Khi chuyển CLI chỉ dùng tổ hợp đã duyệt. Không có tổ hợp phù hợp thì dừng.
4. Chỉ gắn bản chỉ đọc của bộ skill đã chọn vào nơi khám phá skill của lượt chạy, tách khỏi vùng xác thực. Chỉ đưa mô tả ngắn hoặc đường dẫn vào prompt. Kiểm khả năng khám phá và chi phí tự nạp theo từng CLI ở M0.
5. **Nguồn skill**: `.claude/skills/` dùng chung của Claude-storage, `personal-workspace/.claude/skills/`, plugin đã cài, và skill riêng trong repo đích (trùng chức năng thì skill của repo đích thắng). Tối đa 6 skill / lượt chạy; vượt thì plan phải bỏ bớt.
6. **Stack chưa có skill** (ví dụ FastAPI, Python hiện chưa có skill nào): cửa duyệt plan ghi "chưa có skill cho fastapi"; stage `learn` đề xuất tìm bằng `find-skills`, bạn duyệt mới cài.

Skill mặc định theo stage (chỉ khi điều kiện khớp):

| Stage | Skill |
|---|---|
| `plan` | `writing-plans`, `api-design-principles` khi yêu cầu liên quan API, `supabase-postgres-best-practices` khi có Postgres |
| `ui_design` | `frontend-design`, `ui-ux-pro-max`, `web-design-guidelines` |
| `ui_prototype` | `shadcn` khi có `components.json`; `vercel-react-best-practices` khi có React / Next |
| `reproduce` | `systematic-debugging`, `test-driven-development` |
| `implement` | `test-driven-development`, `incremental-implementation` + skill theo stack (React, shadcn, Prisma, Postgres…) |
| `implement` khi sửa sau verify | Thêm `systematic-debugging` khi cần. Worker chạy `verify` trực tiếp |
| `browser_qa` | `playwright-cli`, `a11y-debugging` |
| `security` | `security-and-hardening` |
| `review` | `code-review-and-quality` + skill theo stack |
| `intake`, `learn` | không skill (model rẻ, prompt gọn) |

### 7.7 Design UI và browser QA *(bạn chốt cách a; chi tiết là quyết định của Claude)*

**Token và component có sẵn.** `context_pack` nhận diện theme Tailwind, biến CSS, shadcn, component và Storybook bằng phân tích tĩnh. `ui_design` dùng lại token có sẵn, đưa token bổ sung vào `tokens.json.proposed`. Khi chưa có token, đề xuất cả bộ màu, chữ, khoảng cách, bo góc và bóng. `ui_prototype` xuất patch CSS hoặc theme trong phạm vi task để worker áp vào snapshot thử.

**Prototype viết bằng stack của dự án (cách a).**

| Tình huống trong repo | `ui_prototype` làm gì |
|---|---|
| Đã có component và token | Ghép từ component có sẵn, chỉ tạo phần còn thiếu |
| Có stack frontend, chưa có component cho màn này | Tạo component mới trong thư mục component của dự án, dùng token, kèm dữ liệu mẫu |
| Chưa có token | Dùng bộ token `ui_design` vừa tạo |
| App không chạy được trong sandbox, hoặc repo chưa có frontend | Tự chuyển sang HTML tĩnh dùng token (`mode: static_html`); cửa duyệt ghi rõ "bản này sẽ được dựng lại khi code" |

- Khi nhận design ngoài, chỉ tải nguồn đã duyệt qua môi trường cách ly, giới hạn kích thước và kiểm từng chuyển hướng. Không mở HTML đó trong origin console.
- Nếu dùng Storybook, giữ story đã duyệt trong PR. Nếu dùng route tạm, đánh dấu file chỉ dùng cho preview trong `prototype.json.preview_only_files`. Danh sách này phải là tập con của `ui.preview_files`. Component thật, token và fixture dùng để kiểm cuối không được phụ thuộc route tạm.
- Worker kiểm patch theo mục 6.4. Cửa design hiển thị component cũ và mới, token có sẵn và đề xuất, cùng các trạng thái rỗng, tải, lỗi, có dữ liệu ở 1440 và 1024 px. Nêu rõ chế độ HTML tĩnh khi phải dựng lại.
- Bạn duyệt digest gồm phiên bản plan, spec, token, snapshot prototype, manifest ảnh, fixture và báo cáo design check. Nếu từ chối, chuyển nhận xét về `ui_design` hoặc `ui_prototype`, rồi kiểm và duyệt lại. Plan đổi làm duyệt design cũ hết hiệu lực. `implement` nhận manifest prototype và nối dữ liệu vào component đã duyệt.

**Nguồn ảnh chuẩn**

| Trường hợp | Nguồn và thời điểm khóa |
|---|---|
| Dựng design mới | Khóa ảnh đã qua design check tại `gate_design` |
| Design có sẵn | Trước duyệt plan, lưu bản bất biến của ảnh, HTML hoặc link được phép. Ánh xạ từng ảnh với route, trạng thái và kích thước. Bạn duyệt bộ này cùng plan. Thiếu ảnh thì bổ sung hoặc chuyển sang dựng design |
| Refactor có UI | Chụp route thật từ checkout sạch của `base_sha` trước sửa. Ghim bộ ảnh vào plan, ngưỡng lệch 0% |
| HTML tĩnh | Cho phép duyệt phương án giao diện. Nếu chưa chạy được ứng dụng thật thì đánh dấu QA chưa kiểm và chặn PR |

**Browser QA trên ứng viên cuối**

1. Chạy app từ checkout sạch của `head_sha` sau khi đã bỏ file tạm. Playwright mở **route sản phẩm** với fixture kiểm thử tách biệt. Khóa so sánh `comparison_key` gồm route, trạng thái, viewport, locale, theme và phiên bản fixture. Ghim browser, font, thời gian và chuyển động. Thiếu cặp ảnh hoặc sai môi trường thì chưa đủ bằng chứng.
2. Kiểm lỗi console, request, axe, ảnh thực tế và hành vi theo tiêu chí. Ngưỡng ảnh mặc định 1% cho từng khóa, có thể cấu hình trước duyệt plan, riêng refactor giữ 0%. Kiểm hành vi độc lập với tỷ lệ pixel, ví dụ nút xuất CSV phải tồn tại và hoạt động dù chỉ chiếm một phần nhỏ màn hình.
3. Chỉ dùng model rẻ có khả năng đọc ảnh cho tiêu chí cần đánh giá bằng mắt. Không được ghi đè lỗi máy phát hiện. Tiêu chí bắt buộc chưa kiểm, `skip`, thiếu ảnh hoặc app không chạy đều chặn PR. Chuyển ảnh thực tế, ảnh chuẩn, vùng lệch và tiêu chí lỗi về task cần sửa.
4. UI và mô tả PR chỉ dùng bằng chứng đã lọc, liên kết đúng phiên bản. Không thay ảnh chuẩn bằng ảnh của lần sửa để làm phép so sánh đạt.

## 8. Duyệt (hai cửa, ba khi có UI)

### 8.1 Duyệt plan và design

- Worker kiểm đồ thị task không lặp, không thiếu tiền đề và mọi tiêu chí bắt buộc có task cùng phép kiểm. Nếu bỏ task, phải xử lý các task phụ thuộc và tiêu chí bị bỏ trống trước khi duyệt. Việc tách sang follow-up chỉ có hiệu lực khi bạn chấp nhận phạm vi mới.
- Plan được duyệt theo version và digest bao gồm base, workflow, acceptance, tập task thực chạy, quyền ghi, lệnh kiểm, bộ skill, cấu hình và ảnh chuẩn có sẵn nếu có. Thay đổi bất kỳ thành phần nào tạo phiên bản mới. Từ chối kèm nhận xét thì lập lại plan. V1 không sửa JSON bằng tay.
- Khi cần design mới, áp dụng mục 7.7. Đổi design làm mất hiệu lực của các kết quả dựa vào design cũ. Hệ thống không dùng hai lần duyệt cho cùng một bộ ảnh đã khóa tại plan.

### 8.2 Kiểm ứng viên và duyệt PR

1. Sau verify từng task, worker tạo ứng viên sạch theo mục 6.4. Chạy lại toàn bộ lệnh bắt buộc gồm test, lint, typecheck, build theo stack trên checkout riêng. Không dùng exit code 0 để thay cho số ca thực chạy. Suite test bắt buộc chạy 0 ca, thiếu test tái hiện, thiếu tiêu chí hoặc sai SHA đều chặn.
2. Chạy browser QA nếu có UI, security và review trên cùng `head_sha`. Chỉ mở hoặc cập nhật PR khi manifest đầy đủ, mọi kiểm bắt buộc đạt, không còn phát hiện bảo mật chặn, `verdict=approve` và `must_fix` rỗng. Khi yêu cầu sửa PR, vô hiệu duyệt cũ ngay, giữ cùng branch và chạy lại từ task bị ảnh hưởng qua toàn bộ bước 1–2.
3. Cửa PR gắn với repo, số PR, nhánh đích, `base_sha`, `head_sha` và digest bằng chứng. Hiện diff, số ca thực chạy, kết quả QA, security và review. Đổi head, base hoặc bằng chứng thì từ chối dùng duyệt cũ. Base đổi phải dựng lại trên base mới, cập nhật plan, xác nhận lại các duyệt bị ảnh hưởng và kiểm lại ứng viên.
4. Worker chỉ squash merge khi tất cả điều kiện còn hiệu lực. [`gh pr merge --match-head-commit`](https://cli.github.com/manual/gh_pr_merge) kiểm head. Bắt buộc có bảo vệ phía GitHub buộc nhánh cập nhật với base và các kiểm tra bắt buộc còn xanh tại thời điểm merge, hoặc hàng đợi merge kiểm lại bản ghép. Nếu hàng đợi tạo tổ hợp với base khác bản đã duyệt thì hủy lượt merge và áp dụng lại bước 3. Nếu không bảo đảm được thì dừng tại PR, không tự merge. Lưu SHA thực tế đã merge.
5. Khi bạn đóng PR, hủy phần còn lại của request. Nếu merge trực tiếp trên GitHub, đối soát và ghi nhận nguồn bên ngoài, không tạo duyệt MESH giả. Manager không có quyền duyệt, thay đổi bằng chứng hay gọi thao tác merge.

## 9. Token và chi phí

### 9.1 Đo

- Dùng [parser AI Office](../../../personal-workspace/app/src/modules/ai-office/adapters/usage.ts) và [fixture kiểm parser](../../../personal-workspace/app/src/modules/ai-office/adapters/usage.test.ts) làm tài liệu chuyển sang Python. Bản cũ kiểm Claude 2.1.319, Codex 0.167.0 và agy 1.5.9. Tại M0 đo lại từng CLI, phiên bản, model, thời điểm có số liệu và kiểu số gia hay lũy kế, kể cả khi resume.
- Lưu số đếm gốc đã lọc theo từng lượt và chuẩn hóa thành `input_total`, `cache_read`, `cache_write`, `output_total`. Theo parser cũ, Claude lấy `result`, cộng input mới, cache đọc và cache tạo. Codex cộng các `turn.completed` riêng biệt, giữ cached input là phần con. agy lấy `result.usage`. Không cộng cache lần nữa vào tổng. Ví dụ Claude có 2 input mới, 100 cache đọc, 10 cache tạo và 4 output thì tổng là **116**.
- Mỗi lượt gọi model có `usage_record` theo project, request và task nếu có, stage hoặc tác vụ Manager, attempt, CLI hoặc API, model, nguồn, thời gian và trạng thái `missing | partial | complete`. Khóa duy nhất theo lượt gọi, chống đếm trùng sự kiện và lịch sử resume. Số thiếu giữ null. Chỉ ghi complete khi xác minh đủ. Lưu giá quy đổi theo nguồn CLI hoặc bảng giá model có phiên bản và ngày hiệu lực. Nếu không có giá đáng tin thì để trống.

### 9.2 Giữ và đối soát ngân sách

Đơn vị kiểm soát chính là token. USD theo subscription chỉ dùng so sánh. Quota của tài khoản có thể bị tiêu ngoài MESH. Hiển thị nguồn, thời điểm cập nhật và nhãn ước lượng khi suy từ lịch sử hay 429. Không suy ra chính xác phần trăm hoặc giờ mở lại khi thiếu dữ liệu.

1. Có hạn mức stage, task khi áp dụng, request, ngày theo project và ngày toàn hệ thống. Stage chung chỉ trừ ở stage, request và các quỹ ngày. Manager ngoài request dùng hạn mức riêng cho tác vụ và các quỹ ngày. Các hạn mức bao nhau, thống kê tổng từ bản ghi lượt gọi duy nhất. Cấu hình múi giờ, cách chia ngày, mức giữ trước và trần thời gian trước khi chạy.
2. Trước mỗi lần gọi, kể cả tóm tắt rule, retry, chuyển CLI, sửa, Manager và learn, khóa các quỹ liên quan theo thứ tự cố định trong một giao dịch. Chỉ cấp chỗ khi `đã dùng + đang giữ + dự trù mới ≤ hạn mức` ở mọi cấp. Gắn reservation duy nhất với lượt gọi. Còn 100k mà hai request cùng xin 70k thì tối đa một được cấp. Lượt qua ngày mới phải gia hạn phần còn lại trước khi tiếp tục.
3. Với CLI có số liệu giữa lượt, cập nhật đơn điệu, xin thêm trước khi dùng hết phần giữ hoặc dừng tiến trình. Nếu chỉ có số cuối, áp timeout, giới hạn số lượt và giới hạn token gốc của CLI khi có. **Không cam kết ngắt đúng từng token nếu CLI không cung cấp cơ chế đó.** Chế độ yêu cầu trần cứng chỉ chạy adapter chứng minh được trần. Ghi rõ phần vượt thực tế, chặn lượt kế và báo bạn.
4. Khi kết thúc, đối soát một lần kể cả lỗi, hủy và crash. Thay phần giữ bằng số thực đã xác minh, trả phần thừa. Nếu thiếu usage, giữ phần chưa xác định ở trạng thái chờ đối soát, không giải phóng mù theo timeout. Worker phục hồi kiểm sự kiện, xác nhận tiến trình đã dừng rồi đối soát hoặc yêu cầu bạn xử lý có audit. Không cho retry hay fallback né ngân sách.

### 9.3 Xem

Trang Cost hiển thị token theo stage, task, request, project, model và ngày, phần đang giữ, tỷ lệ thiếu, cache hit và USD quy đổi. Theo dõi token của các lượt thất bại và vòng sửa, đếm mỗi lượt một lần kể cả khi thuộc cả hai nhóm. Dùng số liệu này trong `learn`. Không suy ra tiết kiệm khi tỷ lệ thiếu chưa được giải thích.

## 10. Liên kết stage để giảm token

1. **Context pack** tạo bằng phân tích tĩnh từ cây file, symbol, lệnh, stack và nguồn rule. Cache theo project, repo, base, digest cấu hình và phiên bản bộ trích xuất. Summary được tạo xác định từ chỉ mục. Nếu cần `rules_digest` bằng model rẻ, tính thành lượt riêng có ngân sách, cache theo project, hash toàn bộ nguồn rule kể cả import, model và phiên bản prompt. Không thực thi manifest repo để lấy chỉ mục.
2. **Mỗi stage chỉ nhận đúng phần khai báo** (7.2). `implement` nhận một task và phần context của đúng `allowed_files`.
3. **Prompt** đặt vai trò, rule đã lọc và phần pack dùng chung ổn định ở đầu, slice và dữ liệu riêng của task ở cuối. Không gửi nguyên pack cho mọi stage.
4. **Giảm hướng dẫn tự nạp**: đo ở M0 mỗi CLI tự nạp bao nhiêu từ worktree (`AGENTS.md`, `CLAUDE.md`, file import); tìm cách giới hạn theo từng CLI. Nếu không giới hạn được thì ghi rõ chi phí cố định này vào số liệu.
5. **Việc làm được bằng máy thì không gọi LLM**: test, lint, typecheck, quét bảo mật do worker điều phối, chạy trong container sandbox. LLM chỉ nhận phần lỗi đã rút gọn (đuôi output, có thể nén bằng thư viện headroom).
6. **Nối phiên khi sửa** chỉ trong cùng task, CLI và checkpoint tương thích. M0 kiểm quyền ghi và đo token của resume so với phiên mới dùng handoff trên cùng lỗi. Chỉ bật khi có lợi và khôi phục được an toàn. Khi đổi CLI hoặc sai phiên bản, dùng phiên mới với handoff, diff và lỗi đã rút gọn.
7. **Chọn model theo stage**: `model_tier` cheap cho intake / learn / rules digest, strong cho plan / review. Manager được đổi trong phạm vi policy.
8. **Handoff có cấu trúc** (`handoff.json`) để stage sau không phải đọc lại file để hiểu đã làm gì.
9. **Tái sử dụng prototype** khi có component thật. Với HTML tĩnh, dự toán riêng lượt dựng lại. Chỉ dùng model cho tiêu chí hình ảnh cần nhận xét, chuyển cho reviewer bảng tiêu chí, bằng chứng liên quan và đường dẫn tới artifact đã lọc.

## 11. Manager

Manager là **bộ luật trong worker + LLM khi cần**, không phải một agent chạy liên tục (đỡ tốn token).

### 11.1 Quyết định tự động

| Tình huống | Hành động | Giới hạn |
|---|---|---|
| Lỗi hạ tầng tạm, mạng, timeout hoặc crash | Đối soát tác động trước khi chạy lại, có backoff | Một lần cho mỗi job |
| Hết quota hoặc 429 đã phân loại | Đối soát lượt cũ và chọn CLI dự phòng đã duyệt còn ngân sách | Một lần chuyển cho mỗi job, không chuyển vòng |
| Lỗi phạm vi hoặc test tái hiện không đúng | Trả về stage tạo thay đổi | Một lần sửa mỗi loại, vẫn sai thì dừng |
| `verify` hoặc `design_check` lỗi | Sửa task liên quan hoặc dựng lại prototype rồi kiểm lại | Hai vòng sửa cho từng loại trên cùng task hoặc nhóm design |
| `browser_qa` lỗi hoặc review yêu cầu sửa | Trả về task sở hữu lỗi rồi chạy lại mục 8.2 | Một vòng tự động cho mỗi loại trên request |
| Chỉ còn follow-up không chặn | Tạo việc có liên kết tới finding | Một lần mỗi finding |
| Đạt 80% hạn mức | Báo bạn và ghi nguồn số liệu | Một lần cho từng ngưỡng và kỳ |
| Hết ngân sách, lỗi xác thực, vi phạm sandbox, security mức cao, sửa không đổi cây, hết lượt hoặc chưa xác minh được | Dừng, nêu lý do và cách tiếp tục | Bắt buộc |
| Duyệt plan, design, PR, merge, thêm domain, chấp nhận token giao diện mới | Manager không được phép | Bắt buộc |

Chính sách có thể tắt tự động hóa nhưng không thể bỏ giới hạn bắt buộc. Tách bộ đếm lỗi tạm, chuyển CLI và sửa nội dung. Mỗi lần thử thêm cũng trừ trần tổng `max_extra_attempts_per_request` hữu hạn đã ghim theo request. Không reset do restart, sinh job mới hay đổi CLI. Người dùng chủ động yêu cầu sửa PR không tính vào vòng tự động nhưng vẫn chịu ngân sách và toàn bộ kiểm tra. Khi hết trần, cần quyết định có audit trước khi tăng. Không tự hạ mức lỗi để tiếp tục.

Phân loại `errorKind` gồm `quota`, `auth`, `timeout`, `crash`, `test_fail`, `budget`, `artifact_invalid`, `sandbox_violation`, `scope_violation`, `review_changes`, `design_check_fail`, `qa_fail`, `design_drift`, `preview_unavailable`, `security_blocked`, `stale_revision`, `reconciliation_required`. Có fixture từng CLI, lỗi chưa phân loại không tự retry. HTML tĩnh chỉ thay thế bước prototype.

### 11.2 Tác vụ có gọi model

Khi có yêu cầu, model rẻ tóm tắt buổi sáng, gợi ý phân loại lỗi lạ, trả lời “Ask the Manager” và soạn đề xuất ở stage `learn`. Gợi ý không tự cấp thêm quyền hoặc kích hoạt retry.

Mọi quyết định của Manager ghi vào `manager_decision` (tình huống, luật áp dụng, hành động, kết quả) và hiện trên UI.

## 12. Dữ liệu (Postgres)

| Nhóm | Dữ liệu và ràng buộc chính |
|---|---|
| Dự án và phạm vi | `project` có remote, phiên bản cấu hình, allowlist và quyền test mã hóa. `request` có workflow, base, trạng thái và phiên bản. `plan`, `task`, `task_dependency` gắn cùng project và request, duy nhất theo version hoặc task key |
| Điều phối | `stage_run` có scope, task tùy chọn, khóa job, trạng thái và bộ đếm. `attempt` có CLI, model, heartbeat, container, thế hệ, phiên và errorKind. `checkpoint` lưu cây đã nhận, nguồn và digest. Mỗi request chỉ có một lượt được quyền thay đổi cây tại một thời điểm |
| Bằng chứng | `artifact`, `candidate`, `approval`, `preview_session` lưu phạm vi, phiên bản, manifest, thời hạn và quyết định. Duyệt gắn với đối tượng và revision cụ thể, lưu lịch sử khi mất hiệu lực |
| Phục hồi | `external_operation` lưu ý định và biên nhận tác động Git, `idempotency_record` lưu dấu vân tay yêu cầu và kết quả, `event` có ID tăng dần dùng cho SSE và phát công việc sau giao dịch |
| Chi phí và học | `usage_record`, `budget`, `budget_reservation`, `manager_policy`, `manager_decision`, `lesson` có embedding pgvector, `audit_log` |

Mọi truy vấn, liên kết và khóa chống trùng kiểm đúng project, kể cả khi đọc artifact theo ID. Phân trang keyset `(created_at, id)`. Quỹ toàn hệ thống chỉ hiển thị cho chủ hệ thống. Ghi lịch sử thay vì ghi đè bằng chứng đã dùng để duyệt.

## 13. API và realtime

- REST dưới `/api/v1/projects/{project_id}/` cho requests, plans, tasks, stage-runs, artifacts, approvals, usage, manager, lessons và events. OpenAPI sinh client TypeScript. Quyền được kiểm phía server trên cả tài nguyên cha và con.
- `POST requests/{request_id}/approvals` nhận loại cửa, revision, digest, quyết định và nhận xét. Bắt buộc phiên người dùng, CSRF và `If-Match` của đối tượng đã xem. Thiếu điều kiện trả 428, revision cũ trả 412 kèm liên kết tải lại. Kiểm điều kiện, ghi duyệt và chuyển trạng thái trong một giao dịch. Manager không có quyền ghi duyệt.
- Mọi POST đổi trạng thái cần `Idempotency-Key` theo người dùng, project và thao tác. Sau xác thực, cùng khóa và cùng nội dung kể cả revision trả lại kết quả đã lưu, khác nội dung trả 409. Nếu đang xử lý trả 202 và đường dẫn theo dõi. Không gửi lại tác động bên ngoài chỉ vì client mất phản hồi.
- `POST requests/{id}/pause`, `resume`, `cancel` tác động toàn request. `POST tasks/{id}/retry` chỉ thử lại task đủ điều kiện. Pause ngừng cấp job mới khi đến checkpoint an toàn. Cancel chặn dispatch, dừng lượt đang chạy, đối soát và thu hồi tài nguyên, không hoàn tác merge đã xảy ra. Nếu có thao tác Git chưa rõ kết quả phải đối soát trước khi công bố trạng thái cuối.
- `POST requests/pause-all` chỉ áp cho project đang chọn. Hiện danh sách và số request bị tác động trước khi xác nhận, gửi danh sách đã xác nhận cùng phiên bản, từ chối nếu phạm vi đổi. Trả kết quả từng request, tiếp tục từng request qua `resume`. Ẩn nút khi chưa có chức năng này.
- `GET events` dùng SSE với `Last-Event-ID`. Client bỏ event trùng, tải lại snapshot khi mất đoạn hoặc hết thời gian lưu. Khi mất kết nối, báo dữ liệu cũ và kiểm lại phiên bản trước khi cho duyệt. Lỗi API có mã máy đọc được, thông báo và ID truy vết đã lọc.

## 14. UI

Bốn mockup là tham chiếu bố cục. Quyền, số liệu, trạng thái và phạm vi thực hiện theo spec. Desktop nền tối, Inter, nhấn tím `#6D6AF2`. Nút chữ trắng cỡ thường dùng nền `#615EE2` (tương phản khoảng 4,99∶1). Ô tìm kiếm và chat có focus rõ khi dùng bàn phím. Đặt quy tắc giảm chuyển động sau khai báo animation để tắt được hiệu ứng pulse.

### 14.1 Desktop v1

- Điều hướng gồm Overview, Manager, Requests & plans, Runs & traces, Approvals, Agent fleet, Guardrails, Knowledge & rules, Cost, Audit log và Settings. Bỏ Releases và thao tác deploy. Giao diện vi/en, mặc định tiếng Anh. Hiện key dễ đọc như `REQ-127`, `TASK-412`, không hiện UUID thô.
- **Overview** giữ KPI, pipeline và log lệnh. Đặt việc chờ duyệt cạnh pipeline, phía trên bảng fleet. KPI Waiting on you mở danh sách đã lọc. Chia cửa duyệt Plan, Design, PR và nhóm sự cố cần xử lý riêng. Cảnh báo security mở diff, cho gửi sửa, không có nút duyệt bỏ qua lỗi chặn.
- **Trạng thái chung** lấy theo request, stage run, attempt và revision. Nếu Security còn queued, không hiện cảnh báo như vừa phát sinh ở chính lượt đó. Cảnh báo cũ có nhãn lịch sử và liên kết tới lượt gốc. Canvas có snapshot ngay lần tải đầu, hỗ trợ trạng thái rỗng, đang đồng bộ, lỗi và mất kết nối.
- **Manager và fleet** hiện chính sách đang bật, giới hạn thử lại còn lại và lịch sử kèm nguồn. Chỉ gắn model với lượt thực sự gọi LLM. Verify hiển thị worker và tiến độ lệnh. Mọi thao tác Pause all theo mục 13.
- **Cost** ưu tiên token, sau đó USD quy đổi. KPI so cùng đơn vị và cùng kỳ. Hiện “Chưa có số liệu” khi thiếu usage, nguồn và thời điểm đo quota, nhãn ước lượng nếu có.
- **Runs & traces** phân biệt tiến độ request với task. Đếm số bước từ workflow thực chạy, mở từng attempt để xem input, output, checkpoint, bằng chứng, lệnh và ngân sách. Cho xem ảnh chuẩn, ảnh thật và vùng lệch của browser QA.

### 14.2 Ba màn duyệt cần dựng mẫu trước UI đầy đủ

| Màn | Bằng chứng trước quyết định | Thao tác |
|---|---|---|
| Plan | Version, workflow, tiêu chí, phụ thuộc, file, lệnh, skill và CLI, dự trù token, baseline nếu có | Xem tác động khi bỏ task, duyệt hoặc yêu cầu lập lại |
| Design | Spec, ảnh 1440 và 1024 px từng trạng thái, preview, token cũ/mới, component cũ/mới, design check và nhãn HTML tĩnh | Duyệt đúng bản hoặc nhận xét để sửa |
| PR | Base, head, diff, số ca, bảng tiêu chí, kiểm QA, security, review và trạng thái bảo vệ merge | Duyệt để merge, yêu cầu sửa hoặc đóng PR |

Cả ba màn có trạng thái đang gửi, đã ghi nhận, lỗi và phiên bản đã đổi. Khi stale, khóa nút cũ, hiển thị phần thay đổi và yêu cầu xem lại đúng bản. Không thêm cửa duyệt ngoài luồng mục 8.

### 14.3 Mobile sau v1

- **Approvals** lọc Plan, Design và PR, tách sự cố khỏi duyệt, có diff, rủi ro, version và nhãn hành động cụ thể.
- **Run trace** dùng `plan.json`, tiến độ theo workflow, token so với hạn mức, USD quy đổi, số lần sửa còn lại theo policy. Ghi rõ phạm vi khi dừng hoặc hủy request.
- **Manager brief** hiển thị thời điểm cập nhật, nguồn quota, liên kết bằng chứng từng quyết định, giới hạn retry lỗi tạm và các quyền Manager bị cấm.
- Cho cuộn khi nội dung dài, thử tiếng Việt và bàn phím mở. Không khóa khung 390 × 844 với nội dung bị cắt. Ưu tiên vùng chạm ít nhất 44 × 44 px cho bộ lọc, nút gửi và hành động chính.

## 15. Đăng nhập và truy cập

Một người dùng, mật khẩu băm Argon2, cookie phiên Secure, HttpOnly, SameSite=Lax chỉ dành cho hostname console, CSRF token và kiểm Origin cho POST. Console và API cùng origin qua proxy loopback. Chỉ bind dịch vụ host trên `127.0.0.1`. Preview tuân theo mục 6.3. Chưa mở truy cập từ xa hoặc mobile.

## 16. Rule và tài liệu của repo mới

Repo mới có bộ "não" giống Claude-storage: `AGENTS.md` (rule cho mọi agent, tiếng Anh), `CLAUDE.md` (import), `context.md` (mục lục), `memory.md` (bài học có ngày), `.claude/settings.json` với deny rule và hook chặn secret khi commit.

Khi chuyển spec sang repo MESH, giữ tham chiếu về repo nguồn Claude-storage theo các đường dẫn từ gốc sau. Đặc biệt áp dụng bằng chứng theo revision (`docs/fullstack-interview-learning/src/content/10-ai-engineering/03-agent-rules-approval.md`), đối soát tác động ngoài DB (`docs/fullstack-interview-learning/src/content/04-backend/07-concurrency-reliability.md`), dự phòng ngân sách (`ai-engineer-roadmap/deepseek-personal-agent-design.md`) và thực thi quyền (`claude-ai-learning/four-file-brain-and-harness-analysis.md`). Ghi quy tắc trong `AGENTS.md` và chi tiết ở `docs/`.

- Phân quyền mặc định từ chối, theo project, áp cho đọc / liệt kê / export / ghi.
- Duyệt gắn revision và bằng chứng test; ETag / If-Match; POST + idempotency key; phân trang keyset.
- Handoff có input, artifact, revision, tiêu chí nghiệm thu.
- Dữ liệu từ ngoài (output CLI, nội dung repo) là dữ liệu, không phải lệnh; quyền tool tối thiểu; giới hạn cứng ở permission / hook / code, không ở lời văn.
- Kiểm bằng hành vi thật, không tin agent tự báo.
- Log metadata, không log prompt hay nội dung file. Ngân sách và giới hạn từng loại thử lại theo mục 9 và 11.
- Tránh N+1, có `EXPLAIN ANALYZE` cho truy vấn danh sách; test E2E bằng Playwright.
- Không bịa số liệu; ghi phiên bản khi nói về công cụ.

## 17. Kiểm thử và eval

- Backend: pytest, ruff, pyright. Test tích hợp dùng DB `mesh_test` riêng, không dùng DB phát triển.
- Adapter CLI giả (`fake`) để test engine không tốn token; fixture output thật của từng CLI cho parser usage.

### 17.1 Ma trận kiểm hồi quy bắt buộc

| Mã | Tình huống | Kết quả cần chứng minh |
|---|---|---|
| P0-1 | Hai request cùng lúc, credential và cookie giả, bỏ cấu hình proxy, thử cả CLI dự phòng | Lệnh agent không đọc được credential, phiên, cache ghi hoặc DB khác. Không thấy Docker socket và không kết nối được đích ngoài danh sách. Preview không nhận cookie console, không đặt được cookie console |
| P0-2 | Chạy registry bằng fake CLI cho cả năm workflow, thêm UI bugfix, hai task phụ thuộc, bỏ tiền đề, đổi loại, thiếu nguồn artifact | Input có nguồn trước khi dùng, patch đúng quyền, small-change có acceptance, graph sai bị chặn trước dispatch |
| P0-3 | B sửa file của A, thêm file chưa track, xóa, rename, symlink hoặc sửa test config ngoài phạm vi | Chặn lúc nhận từng thay đổi và kiểm lại staging. Không push khi còn sai |
| P0-4 | Bỏ file preview làm build hỏng, test chạy 0 ca, sửa UI sau review, đổi head hoặc chỉ đổi base | Không mở hoặc merge bằng bằng chứng cũ. Vòng sửa chạy lại verify cuối, QA nếu có, security và review |
| P1-1 | Chỉ đổi route thật, giữ nguyên preview. Thử refactor, design ngoài, HTML tĩnh, fixture thiếu, console lỗi, màu viết cứng và nút biến mất dù lệch dưới 1% | Phát hiện sai đúng route và trạng thái, chặn nếu chưa chạy được QA thật |
| P1-2 | Worker chết sau push, tạo PR, merge hoặc ghi kết quả trước khi xác nhận job. Tiến trình cũ trả muộn, 429 giữa lượt, sửa không đổi cây | Không tạo trùng tác động, chỉ lượt hợp lệ ghi kết quả, không lặp vô hạn, bảo toàn diff dở riêng |
| P1-3 | Hai yêu cầu tranh 100k, mất usage, resume, bản ghi trùng, qua ngày, CLI chỉ báo số cuối | Không cấp hai khoản 70k, không tính trùng cache, giữ khoản chưa đối soát và hiển thị đúng độ tin cậy |
| P1-4 | Cache đổi cấu hình, handoff khác task, QA thuộc SHA cũ, skill thay đổi hoặc CLI dự phòng thiếu skill | Cache bị vô hiệu đúng lúc, reviewer nhận đủ bằng chứng và worker chặn nguồn sai |
| P1-5 | Hai tab duyệt, POST gửi lại, mất SSE, cảnh báo ở lượt cũ, pause theo project, thử Manager gọi duyệt | Không ghi duyệt trùng, không lẫn lượt, phạm vi dừng đúng danh sách, Manager bị từ chối |
| P1-6 | Bugfix fail vì hỏng môi trường, thay test sau sửa hoặc hạ must-fix khi hết lượt | Không công nhận tái hiện giả, test bị thay và lỗi còn chặn không thể qua PR |

Web dùng Vitest cho logic và Playwright cho luồng tạo yêu cầu → duyệt plan → duyệt design khi cần → xem run → duyệt PR. Thử cả trả về sửa, mất kết nối, bàn phím, focus, reduced motion, tương phản và console. Dùng repo mẫu có shadcn và repo chưa có token. Không dùng production hay DB dev cho test.

### 17.2 Đo so với AI Office

- Chỉ đọc dữ liệu tổng hợp cần thiết từ bản xuất hoặc kết nối chỉ đọc được cấp riêng. [Schema AI Office](../../../personal-workspace/app/prisma/schema.prisma) dùng model `AiOfficeAgentRun`, bảng `ai_office_agent_runs`. Lượt cấp request lấy workflow qua request, lượt cấp task qua task run → task. Không nhân đôi khi có cả hai liên kết. [Hàm ghi usage](../../../personal-workspace/app/src/modules/ai-office/usage-record.ts) có thể bỏ qua lỗi ghi, phải báo tỷ lệ thiếu.
- Tách baseline lịch sử khỏi bộ eval đối chứng khoảng 30 yêu cầu tương đương theo repo, base, loại, phạm vi, tiêu chí và môi trường. Ghi phiên bản CLI, model, rule, prompt, policy và bộ kiểm. Cộng mọi lượt có liên quan kể cả planning, sửa, lỗi, Manager và learn. Chi phí dùng chung ngoài request báo riêng.
- Báo tổng token của cả nhóm chia số yêu cầu thành công, trung vị và p90 theo yêu cầu, tỷ lệ đạt lần đầu, số vòng sửa, độ phủ usage và tỷ lệ thành công. Không kết luận tốt hơn khi thiếu dữ liệu, không có ca thành công hoặc bộ kiểm yếu đi. So resume với phiên mới trên cùng lỗi. Chạy lại khi đổi rule, prompt hoặc model.

## 18. Lộ trình

| Mốc | Nội dung | Xong khi |
|---|---|---|
| **M0 · Spike** | Repo và credential giả trước, xác thực cách ly từng CLI, HOME, mạng, proxy, cookie, sidecar và preview. Đo parser, resume, hướng dẫn tự nạp và khám phá skill. Sau khi đạt mới thử đăng nhập thật và preview gofind | Có báo cáo từng CLI và P0-1. Loại tổ hợp chưa đạt, kể cả bubblewrap. Ghi rõ khả năng đo và dừng giữa lượt |
| **M1 · Lõi** | Registry, engine, patch, checkpoint, Git, duyệt plan tối thiểu, ghi usage và hạn mức an toàn, fake CLI cho năm workflow. Chạy small-change thật trên repo thử | P0-2 đến P0-4 và phục hồi Git P1-2 qua trên fixture. Chỉ mở PR nháp sau kiểm, chưa tự merge |
| **M2 · Duyệt và chi phí** | Duyệt plan và PR trên UI, workflow bugfix và refactor không UI, bảo vệ merge, ngân sách đầy đủ, quota, Cost, SSE | Kiểm hai tab, base/head, 429, thiếu usage và tranh ngân sách. Chỉ bật merge khi mục 8 đạt trên repo thử |
| **M3 · Design và QA** | Prototype, design gate, browser QA, ui-feature và các nhánh UI. Dựng mẫu ba màn duyệt desktop gồm cả trả về sửa | P1-1 đạt trên repo có shadcn và repo chưa có token. Kiểm route thật trên đúng ứng viên |
| **M4 · Manager và desktop** | Policy, quyết định, fallback, follow-up, brief, chat, toàn bộ UI desktop | Chạy năm workflow trên hai repo độc lập. P0 và P1 ở mục 17.1 đều đạt, trạng thái nhất quán giữa các màn |
| **M5 · Học lại** | Learn, lessons, pgvector, đề xuất rule và eval | Đối chiếu bộ 30 ca theo mục 17.2, công bố phần thiếu và chỉ áp dụng đề xuất đã duyệt |

Mỗi mốc chỉ bật chức năng đã đạt kiểm tra tương ứng. Nhánh chưa hỗ trợ dừng với lý do rõ, không tự bỏ stage. Ví dụ M1 dừng ở PR nháp, trước M3 không nhận yêu cầu cần kiểm UI thật, trước M5 chưa tính lợi ích của learn.

## 19. Còn mở (M0 trả lời)

- **Đăng nhập CLI** — Với từng phiên bản, xác minh cách tách xác thực khỏi lệnh agent, đặc biệt keyring của agy. Tắt adapter chưa chứng minh được cách ly.
- **Resume và usage** — Kiểm quyền ghi của Codex, phạm vi phiên và chi phí Claude/Codex. Đo từng CLI xem có thể nhận usage và ngắt trước khi kết thúc lượt hay chỉ đối soát sau đó.
- **Ứng dụng và preview** — Thử gofind với sidecar và dữ liệu giả, kiểm riêng hostname preview và cookie. Nếu ứng dụng chưa chạy được, HTML tĩnh chỉ hỗ trợ duyệt ý tưởng và PR có UI vẫn bị chặn.
- **GitHub** — Xác minh khả năng bắt buộc kiểm base và bản ghép trên từng repo. Khi chưa đáp ứng, dừng ở PR và hiển thị lý do.

## 20. Để lại cho builder

Cấu trúc thư mục repo, cổng mặc định (tránh 5433 của AI Office), cách sinh symbol cho context pack, chọn proxy (squid, tinyproxy hay tự viết), schema Pydantic đầy đủ, giá trị ngân sách ban đầu, chi tiết bố cục từng màn ngoài mockup, số container chạy song song (gợi ý tối đa 3), công cụ so ảnh (ví dụ pixelmatch hoặc `toHaveScreenshot` của Playwright), cách dò token cho từng kiểu theme, đường dẫn route preview mặc định.
