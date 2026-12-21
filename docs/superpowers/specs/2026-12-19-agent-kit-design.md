# Thiết kế agent-kit

Ngày 2026-12-19. Đã chỉnh sau review, thêm bản công khai và giao diện web, chờ duyệt triển khai.

## 1. Mục đích

Tách bộ skill, rule, hook, memory, MCP và công cụ dùng chung của life-os sang repo GitHub công khai `agent-kit`. Cài CLI một lần trên mỗi máy. Từ đó, dùng `agent-kit init` cho project mới và `agent-kit restore` sau khi clone project đã có kit. Claude Code, Codex và Antigravity dùng chung bộ skill của project, có hướng dẫn riêng khi khả năng của từng agent khác nhau.

Có hai nhóm người dùng:

- **Người dùng kit** clone repo công khai về máy, chỉ thao tác trên project của mình qua CLI, bốn skill core hoặc giao diện web cục bộ (mục 19). Họ không commit vào kit.
- **Chủ kit** (người dùng của life-os) thêm, đồng bộ và phát hành nội dung kit bằng các skill bảo trì chỉ có trong repo kit (mục 7.6).

## 2. Phạm vi và điều kiện thành công

- **Project mang theo yêu cầu và nội dung.** Commit bản chuẩn của skill dạng file do kit phân phối, rule, hook, cấu hình công khai, license, router và lock. Skill có sẵn ở global không thay thế bản cần đi theo project. Ngoại lệ do công cụ khác quản lý như Spec Kit được ghi rõ trong lock.
- **Máy cung cấp môi trường chạy.** Plugin, skill global, công cụ, đăng nhập, phê duyệt hook và liên kết thư mục được kiểm tra lại sau clone. Không tự đăng nhập, tự cấp quyền tin cậy hoặc cài cả core ở mức user.
- **Khôi phục và nâng cấp là hai thao tác riêng.** `restore` dùng đúng bản trong lock. `update` cho xem trước thay đổi của bản phát hành đích. Khi thiếu công cụ cần phê duyệt, báo rõ phần còn thiếu theo agent.
- **Giữ nguyên công việc của người dùng.** Không ghi đè sửa tay, nhận quyền sở hữu file có sẵn, vô hiệu hóa hook cũ hoặc gỡ công cụ dùng chung khi bỏ một pack. Không thay đổi gì khi chạy lại với cùng đầu vào và trạng thái.
- **Bảo mật.** Kit và file commit cùng project không chứa credential, đường dẫn riêng của máy hay dữ liệu cá nhân lấy từ project. Chỉ lưu tên biến môi trường cần thiết. Giữ nguyên thông báo bản quyền bắt buộc. Vì repo kit công khai, mọi nội dung trong kit phải phân phối lại được theo license và không chứa dữ liệu riêng của chủ kit.
- **Ranh giới.** Quá trình chuyển dữ liệu chỉ đọc life-os, không thay đổi mirror `agent-workbench`. Skill tích hợp sẵn của nền tảng chỉ được tham chiếu theo khả năng phát hiện. Không đóng gói lại hoặc giả định số lượng cố định.

Coi là lỗi nếu hai máy có cùng lock nhưng nhận hai bộ file khác nhau, nếu router khẳng định một agent dùng được mục chưa kiểm chứng, hoặc nếu kit tạo hai bản cùng tên trong cùng phạm vi tìm kiếm mà không xử lý xung đột.

## 3. Ràng buộc

- Repo công khai `QuyTran-3012/agent-kit`. Người dùng kit chỉ cần Git và HTTPS, không cần `gh` hay đăng nhập GitHub để cài, khôi phục hoặc cập nhật. Chỉ chủ kit có quyền ghi.
- Chỉ đưa vào kit nội dung có license cho phép phân phối lại (mục 5.1). CI của kit chạy gitleaks và một bước quét dữ liệu riêng theo mẫu chung: email ngoài địa chỉ noreply, đường dẫn tuyệt đối của thư mục nhà hoặc ổ đĩa Windows, tên host SSH riêng. Danh sách tên riêng cụ thể (project, tài khoản) không được commit vì chính nó là dữ liệu riêng. Chủ kit giữ danh sách đó ở `~/.agent-kit-state/private-terms.txt`, và các skill bảo trì quét theo nó trước khi xin commit.
- Ubuntu và Windows (Git Bash, PowerShell), Node.js từ 22. Test CLI bằng `node:test`. CI chạy trên cả hai hệ điều hành.
- Tên file và thư mục tiếng Anh kebab-case, trừ tên quy ước của nền tảng. Tài liệu tiếng Việt, rule và `SKILL.md` tiếng Anh.
- Nguồn ngoài phải xác định được repo, đường dẫn, bản cố định và quyền phân phối trước khi phát hành. Mang theo các file license và notice cần thiết đến project đích.
- Chỉ commit khi người dùng yêu cầu. Hỏi riêng trước khi push, kể cả push tag.

## 4. Quyết định kiến trúc

| Phương án | Lợi ích | Giới hạn |
|---|---|---|
| **Chép bản chuẩn vào project và ghi lock** | Clone mang theo nội dung, review được diff, cho phép tùy chỉnh | Cập nhật riêng từng project |
| Liên kết về kit trên máy | Dùng chung một bộ file | Máy mới thiếu đích liên kết, sửa kit ảnh hưởng mọi project |
| Cài toàn bộ global | Ít file trong project | Không cô lập theo pack và project |

Chọn phương án đầu. Commit một cây bản chuẩn tại `.claude/skills/`. `.agents/skills` là cách Codex và Antigravity truy cập cây đó tại máy hiện tại. Kit tạo liên kết nội bộ hoặc bản sao cục bộ khi cần. Không commit liên kết mới, không yêu cầu bật Developer Mode. Xử lý cây đã có theo mục 16.

## 5. Cấu trúc repo và dữ liệu

```text
agent-kit/
├── README.md
├── LICENSE                    License cho phần chủ kit tự viết (đề xuất MIT, chủ kit chốt trước khi công khai)
├── AGENTS.md
├── CLAUDE.md
├── memory.md
├── .claude/skills/             Skill bảo trì của chủ kit: agent-kit-new, agent-kit-sync, agent-kit-promote
├── VERSION
├── CHANGELOG.md
├── install.sh
├── install.ps1
├── catalog.json
├── packs.json
├── skills/<name>/             Bản chuẩn do kit phân phối
├── docs/skills/<name>.md
├── licenses/<source>/
├── rules/
│   ├── base.md
│   ├── claude.md
│   └── templates/
├── hooks/
│   ├── scan-staged.sh
│   ├── block-secrets-on-commit.sh
│   ├── test-block-secrets-on-commit.sh
│   ├── git-pre-commit
│   └── permissions.json
├── mcp/servers.json
├── tools/
│   ├── tools.json
│   └── scripts/
├── memory/template.md
├── bin/
│   ├── agent-kit
│   └── agent-kit.cmd
├── cli/
│   ├── agent-kit.mjs
│   ├── lib/                   Logic trả JSON, dùng chung cho CLI, skill và UI
│   └── test/
├── ui/                        Giao diện web cục bộ (mục 19)
│   ├── server.mjs
│   ├── public/
│   └── vendor/                Preact và htm chép sẵn, không cần npm install
└── .github/workflows/ci.yml   Test hai hệ điều hành, validate, gitleaks, quét dữ liệu riêng
```

Skill trong `skills/` là bản phân phối cho project. Skill trong `.claude/skills/` của repo kit chỉ dùng khi chủ kit mở chính repo kit, không có trong catalog và không bao giờ được cài vào project.

### 5.1. Catalog và pack

`catalog.json` định nghĩa từng mục đúng một lần. ID có dạng `kind:name`. `packs.json` là nơi duy nhất khai báo quan hệ pack với ID. Rule, hook và mẫu memory là thành phần bắt buộc của core, không phải mục cài lẻ. Ví dụ rút gọn cho một mục trong catalog dùng dữ liệu giả để minh họa cấu trúc.

```json
{
  "schemaVersion": 1,
  "items": [
    {
      "id": "skill:example",
      "kind": "skill",
      "name": "example",
      "when": "Đọc bảng dữ liệu trong project",
      "agents": ["claude", "codex", "antigravity"],
      "manager": "kit",
      "source": { "type": "local", "modified": false, "note": "" },
      "status": "active",
      "requires": ["cli:node"],
      "optional": [],
      "provides": [],
      "notices": []
    }
  ]
}
```

| `kind` | Cách quản lý |
|---|---|
| `skill` | Kit chép file hoặc ủy quyền cho công cụ ghi ở `manager`, ví dụ `specify` |
| `remote-skill` | Kit chỉ lưu repo, path và commit. Khi `add`, máy người dùng tải đúng commit từ nguồn gốc vào project và ghi hash vào lock |
| `plugin` | Cài theo từng agent, khai báo `install` theo agent và `provides` theo bản plugin |
| `global-skill` | Chỉ cài ở phạm vi user khi được chọn và phê duyệt |
| `platform` | Chỉ tham chiếu khi nền tảng cung cấp |
| `cli` | Cách kiểm tra và cài nằm trong `tools/tools.json`, tham chiếu bằng ID |
| `mcp` | Cấu hình theo agent nằm trong `mcp/servers.json`, tham chiếu bằng ID |

- `source.type` nhận `local`, `upstream` hoặc `unknown`. Nguồn ngoài ghi `repo`, `path`, `commit` và `version` nếu có. Plugin ghi cả nguồn marketplace và phiên bản có thể xác minh. Ghi `modified: true` cùng `note` cho mọi bản đã chỉnh.
- **License quyết định `kind`.** Nguồn có license cho phép phân phối lại (MIT, Apache-2.0, BSD, CC-BY và tương tự) được chép vào `skills/` kèm file license và notice. Nguồn không có license hoặc license chưa rõ dùng `remote-skill`: kit không chứa nội dung, chỉ chỉ đường đến nguồn gốc. Nếu nguồn đó mất, `add` báo không tải được và giữ nguyên project. Bản đã nằm trong project vẫn dùng được vì project commit nó. Router và `list` ghi rõ license của từng mục để chủ project tự quyết khi chính project của họ công khai. Plugin luôn cài từ marketplace gốc, không chép.
- `active` được phân phối. `pending` chờ kiểm chứng nguồn, license hoặc tương thích, không vào pack phát hành. `archived` giữ nguyên bản đã xác minh, cảnh báo khi dùng lại, chỉ thêm mới khi chọn rõ. `local` và `unknown` không được tự suy đoán nguồn để sync.
- `requires` là phụ thuộc bắt buộc, `optional` là lựa chọn thêm. Khi từ chối cài phụ thuộc bắt buộc, báo mục chưa sẵn sàng. Không tự bật MCP hoặc cài CLI thay người dùng.
- `validate` kiểm ID duy nhất, tên trong frontmatter, tham chiếu, chu trình phụ thuộc, pack, manager, phiên bản, agent, file license, docs, đường dẫn và xung đột `provides`. Chỉ kiểm thư mục chứa bản chép đối với skill do kit quản lý. Không nhận tên ngắn mơ hồ như `vercel`, liệt kê `plugin:vercel`, `cli:vercel` và `mcp:vercel` để chọn.

### 5.2. Phiên bản dữ liệu

Các file dữ liệu do kit định nghĩa có `schemaVersion` riêng, độc lập với SemVer của kit. Khi gặp schema mới hơn khả năng đọc, dừng trước khi ghi. Di chuyển schema cũ qua bước có preview, kiểm tra và khôi phục được. Giữ lại trường ngoài phạm vi quản lý trong cấu hình của agent.

## 6. Project sau khi init

```text
my-app/
├── AGENTS.md
├── CLAUDE.md
├── memory.md
├── .gitignore
├── .agent-kit/
│   ├── ROUTER.md
│   ├── lock.json
│   ├── licenses/
│   └── local.json             Chỉ ở máy hiện tại
├── .claude/
│   ├── skills/
│   ├── hooks/
│   └── settings.json
├── .agents/
│   ├── skills/                Liên kết hoặc bản sao cục bộ do kit tạo
│   └── mcp_config.json        Khi chọn MCP cho Antigravity
├── .codex/config.toml         Khi chọn MCP cho Codex
├── .mcp.json                  Khi chọn MCP cho Claude
├── .githooks/pre-commit       Khi có thể dùng an toàn
└── tools/                     Script theo pack
```

| File | Nội dung | Git |
|---|---|---|
| `lock.json` | Phiên bản kit, tag, SHA, pack, ID chọn lẻ, phụ thuộc đã giải quyết, nguồn, manager, quyền sở hữu, hash và bản đã áp dụng của từng mục | Commit |
| `ROUTER.md` | Yêu cầu → skill, agent hỗ trợ, ưu tiên, cách gọi và điều kiện sử dụng | Commit |
| `local.json` | Trạng thái phát hiện từng agent, phiên bản thực cài, liên kết, hook và các bước còn thiếu | Bỏ qua |
| `~/.agent-kit-state/global-lock.json` | Mục global do kit cài trên máy, phạm vi và phiên bản thực tế | Ngoài project |

Router và lock không chứa kết quả dò global, thời điểm chạy, đường dẫn tuyệt đối hoặc secret. Cùng đầu vào phải sinh cùng nội dung, sắp xếp ổn định. Kit chỉ thêm vào `.gitignore` các đường dẫn như `.agent-kit/local.json`, dữ liệu phục hồi tạm và đường dẫn liên kết/bản sao mới do kit tạo. Không bỏ qua cả `.agents/` hoặc che file người dùng đã có. Kiểm tra file cục bộ chưa bị Git theo dõi trước khi ghi.

Mỗi mục lưu mọi lý do hiện diện (chọn lẻ, pack, phụ thuộc). Phân biệt `kit`, `user` và `external` cho từng tài nguyên. File có sẵn tương thích được dùng lại với chủ sở hữu cũ. File dự án dùng lại phải đi theo Git hoặc có bước khôi phục rõ ràng. Chỉ xóa khi không còn lý do giữ, kit sở hữu và nội dung còn khớp bản kit đã ghi.

## 7. Lệnh và quy trình

### 7.1. Cài lên máy

Cài từ tag phát hành được chọn, qua HTTPS công khai, chỉ cần Git và Node.js từ 22. README cung cấp lệnh cho từng bản. Ví dụ cho bản đầu tiên, dạng một dòng trên Bash:

```bash
curl -fsSL https://raw.githubusercontent.com/QuyTran-3012/agent-kit/v0.1.0/install.sh | bash -s -- --version v0.1.0
```

Dạng clone rồi chạy, cho người muốn đọc installer trước:

```bash
git clone --branch v0.1.0 https://github.com/QuyTran-3012/agent-kit.git "$HOME/.agent-kit" && bash "$HOME/.agent-kit/install.sh"
```

Lệnh tương ứng cho PowerShell:

```powershell
git clone --branch v0.1.0 https://github.com/QuyTran-3012/agent-kit.git "$HOME/.agent-kit"
if ($LASTEXITCODE -eq 0) { & "$HOME/.agent-kit/install.ps1" }
```

Installer dạng một dòng tự clone đúng tag vào `~/.agent-kit` rồi chạy tiếp như dạng clone. Installer kiểm tra yêu cầu, đối chiếu `VERSION` với tag, tạo shim trong thư mục bin của người dùng và hướng dẫn thêm PATH nếu thiếu. Windows dùng `install.ps1` và shim `agent-kit.cmd`. Chạy lại installer tại bản đã tải phải an toàn. Nếu thư mục đích đã tồn tại, kiểm tra đúng repo trước khi dùng lại. Không tự pull, reset hay chuyển nhánh cây đang sửa.

`agent-kit self-update [--version <tag>]` nâng chính bản kit trên máy: `git fetch --tags` qua HTTPS, chọn tag ổn định mới nhất hoặc tag chỉ định, rồi checkout tag đó. Nếu `~/.agent-kit` có thay đổi cục bộ hoặc không ở trạng thái checkout tag, dừng và in lệnh để người dùng tự xử lý. Không tự stash, reset hay clean. `self-update` không đụng project nào. Project chỉ đổi khi chạy `update` trong project đó.

`AGENT_KIT_HOME` chỉ định bản clone kit, mặc định `~/.agent-kit`. Có thể trỏ đến clone phát triển để bảo trì. CLI đọc nội dung phát hành theo SHA từ Git vào vùng tạm riêng, không lấy file đang sửa dở để phân phối. Đặt trạng thái global trong `~/.agent-kit-state/` ngoài bản clone để tránh đưa dữ liệu máy vào Git. Trước khi áp bản mới, kiểm phiên bản CLI tối thiểu của bản phát hành. Nếu CLI chưa hỗ trợ, dừng và in lệnh `agent-kit self-update --version <tag>` để nâng CLI trước khi cập nhật project.

### 7.2. Tạo project và khôi phục sau clone

```bash
agent-kit init --packs core,frontend --dry-run
agent-kit init --packs core,frontend
agent-kit restore --dry-run
agent-kit restore
agent-kit doctor --json
```

- `init` lấy thư mục hiện tại làm gốc project. Khi thiếu `--packs` thì hỏi chọn, core luôn có. `init --from <file>` nhận cấu hình do `export` tạo, kiểm schema và phiên bản trước khi dùng. Khi cần chỉ định bản khởi tạo, dùng `init --version <tag>` trên project chưa có lock. Nếu đã có lock thì dùng bản đã khóa, không tự bỏ pack hoặc nâng phiên bản. Dùng `add/remove` để đổi lựa chọn sau init. Không tự khởi tạo Git hay cấu hình repo cha.
- `restore` đọc lock và kiểm file đã clone trước. Dựng lại liên kết hoặc bản sao, kiểm CLI, plugin, MCP, hook và router theo từng agent. Không tự thay bản hoặc xóa sửa tay. File được Git theo dõi nhưng đang thiếu có thể là thay đổi chủ ý, chỉ đề xuất khôi phục từ đúng bản và yêu cầu chọn rõ bằng `--repair <id>`. Không khôi phục file của người dùng từ kit.
- Nếu thiếu bản đã khóa trên máy, lấy đúng SHA khi có quyền và kết nối. Khi offline, vẫn kiểm các file có sẵn và phục hồi phần cục bộ làm được. Báo rõ phần bị chặn, không chuyển sang bản mới nhất.
- `restore` chạy trực tiếp bằng CLI ngay cả khi agent chưa tìm thấy skill. Chỉ cài công cụ ngoài qua `doctor --install <id…>` sau phê duyệt. Thiếu đăng nhập, quyền tin cậy hoặc phê duyệt thì hướng dẫn người dùng và kiểm lại sau đó.

### 7.3. Bốn skill quản lý project trong core

Skill gọi CLI để lấy dữ liệu, trình bày kế hoạch, xin quyết định và chạy đúng thao tác đã duyệt. Không tự ghi file quản lý để bỏ qua CLI. Bảng dùng cú pháp Claude. Codex gọi bằng `$tên-skill`, Antigravity dùng cách gọi đã kiểm tra trên phiên bản hỗ trợ. Cả bốn chỉ đọc kit và ghi vào project, không bao giờ ghi vào `~/.agent-kit`.

| Skill | Lệnh | Hành vi |
|---|---|---|
| `/agent-kit-add [pack hoặc ID]` | `list`, `add` | Đề xuất mục có thể thêm cho project, nêu phụ thuộc và xung đột |
| `/agent-kit-remove [pack hoặc ID]` | `list`, `remove` | Cho xem file sẽ xóa, giữ lại và lý do |
| `/agent-kit-update` | `self-update`, `check`, `diff`, `update` | So bản kit trên máy với tag mới nhất, đề xuất `self-update`, rồi hiện thay đổi và xung đột của project trước khi xin duyệt. Chỉ so phiên bản kit, không kiểm nguồn gốc của từng skill |
| `/agent-kit-doctor` | `doctor`, `restore` | Chẩn đoán theo agent, đề xuất khôi phục hoặc cài riêng phần thiếu |

Khi gọi add không có đối số, đọc `list --json`, nhóm theo pack và loại, đánh số và ghi khi nào dùng. Gợi ý pack dựa trên dấu hiệu như `package.json`, `prisma/` hoặc `remotion/`. Cho phép chọn cả pack lẫn mục lẻ. Bỏ qua bước chọn nếu đã nêu đích. Giải thích các phụ thuộc bắt buộc và tùy chọn, cho xem `--dry-run` rồi mới thực hiện. Tách mục chỉ có trên máy khỏi mục đã có trong project. Báo kết quả từng agent sau khi chạy.

### 7.4. Giao diện CLI

Mọi lệnh hỗ trợ `--json`. Lệnh thay đổi file hoặc cài đặt có `--dry-run`. Ngoài lựa chọn ban đầu của `init`, CLI không tự hỏi. Nếu cần quyết định, trả trạng thái và lựa chọn để skill hoặc người dùng cung cấp ở lần gọi kế tiếp. Không có `--force` ghi đè file riêng. Khi có pack và ID trùng tên ngắn, dùng `pack:<tên>` hoặc ID đủ loại.

| Lệnh sau `agent-kit` | Hành vi |
|---|---|
| `list` | Pack, ID, nguồn, lý do cài, trạng thái theo agent, mục sửa tay và xung đột |
| `add <pack hoặc ID…>` | Giải quyết phụ thuộc, thêm lựa chọn, cập nhật router và lock |
| `remove <pack hoặc ID…>` | Bỏ lý do được chỉ định, giữ tài nguyên còn dùng, không gỡ core hoặc công cụ toàn máy |
| `self-update [--version <tag>]` | Nâng bản kit trên máy theo mục 7.1. Dừng khi `~/.agent-kit` có thay đổi cục bộ |
| `check` | So project với bản kit cục bộ và tag phát hành mới nhất nếu truy cập được. Báo mục biến mất, sai hash, lỗi liên kết, thiếu plugin, trùng tên. Không kiểm nguồn gốc của từng skill (việc của chủ kit, mục 7.6) |
| `diff [--version <tag>]` | So lock và file thực tế với bản đích. Hiện thêm, sửa, xóa, giữ, xung đột và SHA đích |
| `update [--version <tag>]` | Áp bản phát hành ổn định mới hơn hoặc tag chỉ định. Tính lại pack và mục lẻ. Không tự thay thế ID đổi tên nếu chưa có ánh xạ xác minh |
| `doctor [--install <ID…>]` | Kiểm phiên bản, phạm vi, hook, MCP, công cụ và các bước thủ công. Chỉ cài đúng mục đã chọn |
| `router` | Sinh lại router từ yêu cầu đã khóa, bảo vệ sửa tay như mọi file khác |
| `export` | Xuất JSON ra stdout gồm phiên bản, pack, ID lẻ và lựa chọn tùy chọn. Không mang theo thông tin máy, secret hay quyền sở hữu file |
| `validate` | Kiểm schema, nguồn, catalog, pack, file và license. Trong project kiểm lock và tính nhất quán của router |
| `ui [--port <n>] [--root <thư mục…>]` | Mở giao diện web cục bộ theo mục 19 |

Kết quả JSON có phiên bản schema, trạng thái tổng, kết quả từng mục và agent, thay đổi dự kiến/thực tế, cảnh báo và việc còn thiếu. Mã thoát 0 khi đạt mục tiêu của lệnh, 1 khi lỗi thực thi, 2 khi thiếu điều kiện hoặc tham số và 3 khi xung đột. Với `list` và `diff`, việc tìm thấy khác biệt vẫn là kết quả hợp lệ. Không đưa giá trị cấu hình nhạy cảm vào diff, log hoặc JSON.

### 7.5. Quy tắc áp dụng thay đổi

1. **Chọn đầu vào.** Đọc lock, kiểm schema, xác định gốc project và các đường dẫn hợp lệ. Chặn đường dẫn tuyệt đối, `..`, liên kết hoặc junction dẫn ra ngoài đích được phép, kể cả trong lock và nguồn nhập. Không chạy script nhận từ project chỉ để dò trạng thái.
2. **Chốt phiên bản.** `diff` và `update` mặc định chọn tag SemVer ổn định, bỏ qua prerelease. Đối chiếu tag, SHA và `VERSION`. Nếu không có bản mới thì giữ nguyên. Hạ phiên bản chỉ khi chọn rõ và schema tương thích. Thay đổi ở repo nguồn của một skill chưa phải bản phát hành kit.
3. **Lập kế hoạch.** So ba phía gồm bản kit áp thành công lần cuối, nội dung hiện tại và bản đích. Theo dõi riêng file, khối rule, khóa, từng phần tử mảng, hook và server MCP. Dùng đường dẫn tương đối và hash ổn định, chuẩn hóa LF với file text do kit quy định, giữ nguyên byte của file nhị phân. Không xóa đệ quy thư mục chứa file ngoài lock.
4. **Duyệt đúng diff.** Preview trả `planId` tính từ SHA, lựa chọn, phiên bản lock và trạng thái các đích liên quan. Skill truyền `--plan <planId>` khi áp dụng. Kiểm lại ngay trước khi ghi và dừng nếu kết quả khác. CLI gọi trực tiếp cũng kiểm lại kế hoạch trước khi ghi. `check`, `diff` và `--dry-run` không sửa project, kho kit, Git config, cache lâu dài hay môi trường máy. Nếu phải tải để so sánh thì chỉ dùng vùng tạm đã dọn sau khi chạy.
5. **Giữ sửa tay.** Nếu bản hiện tại khác bản đã áp và chưa khớp đích, giữ nguyên, ghi nhận xung đột và giữ hash cơ sở cũ. Không tự nhận file người dùng làm file kit. Với skill gồm nhiều file phụ thuộc nhau, giữ nguyên cả mục nếu không thể áp an toàn. Ghi rõ bản đích và bản thực tế từng mục khi chỉ cập nhật được một phần. Khi gỡ, giữ file đã chỉnh và báo file còn lại. `restore` dùng bản thực tế ghi riêng cho từng mục. Nếu cần chỉnh lại mục đã bỏ qua, `update` tính lại cả mục đó khi chạy lại cùng tag.
6. **Ghi và kiểm chứng.** Khóa ghi theo project, lưu bản trước của các phần sẽ đổi trong vùng riêng ngoài Git, ghi qua file tạm, kiểm tra kết quả rồi ghi lock sau cùng. Khi lỗi, khôi phục những gì lần chạy này vừa đổi. Nếu bị ngắt, lần ghi kế tiếp phải phát hiện giao dịch dở, phục hồi an toàn trước khi tiếp tục. Không đè thay đổi xuất hiện sau sự cố. Dọn bản tạm khi hoàn tất.
7. **Tách tác động ngoài project.** Cài phần mềm, plugin, thao tác Git local và phê duyệt của agent có kết quả riêng. Khi thất bại, báo bước đã làm và cách chạy lại. Không tự gỡ phần mềm hoặc sửa quyền của máy để rollback.

### 7.6. Bảo trì kit (chỉ chủ kit)

Chỉ chủ kit làm phần này, trong một bản clone phát triển có quyền ghi (SSH hoặc HTTPS đã đăng nhập), mở bằng agent tại gốc repo kit. Bản clone này tách khỏi `~/.agent-kit`, ví dụ `~/Projects/agent-kit`, để `self-update` của bản cài vẫn chạy được trên cây sạch. Ba skill bảo trì nằm ở `.claude/skills/` của repo kit, không có trong catalog, không cài vào project và không có trên giao diện web. Người dùng kit vẫn chạy được lệnh `kit-*` trên bản clone của họ nhưng không push được, nên không ảnh hưởng repo công khai.

| Skill | Lệnh | Hành vi |
|---|---|---|
| `/agent-kit-new <link, từ khóa hoặc đường dẫn>` | `kit-add` | Nhận link GitHub, từ khóa tìm trên skills.sh bằng `find-skills`, hoặc đường dẫn tới skill trong một project trên máy (thay cho `/agent-kit-publish` cũ). Tạo mới bằng `superpowers:writing-skills` khi chưa có nguồn. Chọn `skill` hay `remote-skill` theo license |
| `/agent-kit-sync [ID…]` | `kit-check`, `kit-sync` | Kiểm và cập nhật nguồn gốc của các mục trong kit |
| `/agent-kit-promote <đường dẫn project>` | `kit-promote` | Đọc `memory.md` của project đó, cho chọn bài học, làm sạch rồi ghi vào `memory/template.md` hoặc `memory.md` của kit |

| Lệnh | Hành vi |
|---|---|
| `agent-kit kit-add <path hoặc link> --pack <p> --when "<mô tả>"` | Kiểm nguồn, tên, license, agent, file đi kèm và dữ liệu riêng. Tạo skill hoặc remote-skill, catalog, liên kết pack, docs và license |
| `agent-kit kit-check` | So bản đã khóa với nguồn theo đúng đường dẫn hoặc phiên bản, phân biệt thay đổi liên quan với commit khác trong repo |
| `agent-kit kit-sync <ID…>` | Cập nhật mục đã duyệt. Với bản chỉnh riêng, xuất diff để hợp nhất có kiểm tra. Với remote-skill chỉ đổi commit ghim |
| `agent-kit kit-promote --from <project> --list` hoặc `kit-promote --from <project> <số…>` | Lọc bài học đã chọn trước khi ghi vào kit. Chỉ đọc project nguồn, không sửa nó |
| `agent-kit kit-release <minor hoặc patch>` | Chuẩn bị VERSION và CHANGELOG, không tạo tag trước commit |

Mọi lệnh `kit-*` ghi vào bản clone kit, không sửa project nguồn. Trước khi xin commit, chạy quét dữ liệu riêng theo mẫu chung của CI và theo `~/.agent-kit-state/private-terms.txt` của chủ kit (mục 3).

- Kiểm cây Git sạch **khi bắt đầu** một lượt bảo trì. Sau đó chỉ chấp nhận diff thuộc kế hoạch đó. Nếu bản clone dùng chung đang có thay đổi khác, dừng trước khi ghi. Không tự stash, clean hoặc reset.
- Xác minh chủ repo gốc, tên trong skill và `provides`, nguồn, commit và license. Quét dữ liệu riêng trước khi ghi. Hỏi pack, câu “khi nào dùng” và agent hỗ trợ. Không tự đổi nguồn chưa biết thành `local`. Mục chưa kiểm chứng chỉ ở `pending`.
- Sync hiển thị bảng thay đổi để chọn. Với `modified: false` và nội dung khớp bản đã lưu, chép bản mới. Với `modified: true`, so bản gốc cũ, bản kit và bản gốc mới. Nếu thiếu bản gốc cũ hoặc xung đột, giữ nguyên chờ review. Plugin thay bản ghim sau khi xác minh khả năng cài.
- Phân biệt lỗi mạng, quyền, giới hạn API, đổi tên và nguồn đã xác nhận mất. [GitHub có thể trả 404 khi thiếu quyền](https://docs.github.com/en/rest/using-the-rest-api/troubleshooting-the-rest-api). Không tự archive theo một lỗi. Chỉ chuyển sang `archived` sau xác nhận, giữ bản đã lưu.
- Chạy validate, test CLI, test hook và gitleaks. Thêm skill nâng minor, sửa tương thích nâng patch. Ghi CHANGELOG, kiểm lại diff trước khi xin commit. Chỉ tạo tag `v<version>` trên commit phát hành đã kiểm chứng sau khi được duyệt. Hỏi riêng trước khi push commit và tag.
- Từ v0.3.0 có thể bật GitHub Action hằng tuần chạy `kit-check`. Mặc định tắt. Chỉ mở issue khi người dùng bật tính năng, không tự đồng bộ hay phát hành.

## 8. Phát hiện và xử lý trùng

Kiểm tra riêng từng agent trong phạm vi project, thư mục cha áp dụng, global và plugin đang bật. So tên trong `SKILL.md`, nguồn, bản, phạm vi và `provides`. Không đọc file tài khoản. Khi thiếu quyền hay metadata, trả `unknown` và giữ dữ liệu hiện tại.

| Agent | Project | User và plugin |
|---|---|---|
| Claude Code | `.claude/skills/` | `~/.claude/skills/`, gồm skill đồng bộ nếu có. Dò plugin bằng `claude plugin list --json` |
| Codex | `.agents/skills/` từ thư mục làm việc đến gốc repo | [`~/.agents/skills/` và skill hệ thống](https://developers.openai.com/codex/skills/). Kiểm plugin qua `codex plugin list` và trạng thái kích hoạt |
| Antigravity | `.agents/skills/` và thư mục cha áp dụng | [`~/.agents/skills/` và `~/.gemini/config/skills/`](https://antigravity.google/docs/customization-discovery/), CLI còn có đường dẫn tương thích cũ. Ưu tiên `agy plugin list --json`. Tôn trọng deny, không tự mở thư mục bị chặn |

| Kết quả | Hành vi |
|---|---|
| Bản project tương thích có sẵn | Dùng lại, giữ quyền sở hữu, kiểm khả năng mang theo khi clone |
| Cùng tên trong project nhưng khác nguồn, khác bản hoặc chưa rõ | Không ghi đè. Hiện xung đột để chọn nguồn |
| Chỉ có skill file ở global | Vẫn cung cấp bản dự án cho `kind: skill`. Cảnh báo nếu agent thấy cả hai, ưu tiên bản project trong router. Không tự gỡ global |
| Plugin đã chọn cung cấp cùng tên | Chỉ dùng plugin thay cho bản file khi catalog quy định và plugin cung cấp đúng khả năng cho từng agent đích. Nếu hai agent dùng chung thư mục mà cần hai bản không tương thích, dừng ở xung đột |
| Plugin/CLI chưa cài, bị tắt, chưa đăng nhập hoặc chờ tin cậy | Báo đúng lý do trên từng máy. Không suy ra sẵn sàng từ việc file cấu hình tồn tại |

Với Codex, [hai skill trùng tên có thể cùng xuất hiện](https://developers.openai.com/codex/skills/). Router không bảo đảm agent luôn chọn đúng. Nếu không phân biệt được hai nguồn, đánh dấu xung đột đến khi người dùng chọn cách xử lý. Không đưa trạng thái phát hiện vào lock chung.

## 9. Plugin và skill global

- [Claude Code](https://code.claude.com/docs/en/plugins/install) mặc định cài ở user. Dùng `claude plugin install <name>@<marketplace> --scope project` cho project. Kiểm cả marketplace, `enabledPlugins` và bản thực cài sau clone. Không tự đổi giá trị `false` người dùng đã đặt. Khi chạy installer của agent có thể sửa settings, kiểm lại diff với kế hoạch đã duyệt và bảo toàn cấu hình ngoài phạm vi kit.
- Codex dùng `codex plugin add <name>@<marketplace>`. Antigravity dùng `agy plugin install <target>`. Kiểm agent có hỗ trợ plugin, nguồn, scope và bản yêu cầu trước khi thực thi. Nếu tác động toàn máy, báo phạm vi và yêu cầu đồng ý riêng.
- Phân biệt ghim ref marketplace với ghim plugin. Lưu bản mong muốn trong catalog và lock. Nếu agent không cài được đúng bản, báo giới hạn và bản quan sát được. Không mặc định xem bản mới nhất là đúng. Không tự gỡ plugin/CLI toàn máy khi bỏ pack.
- Skill global từ ngoài chỉ cài khi được chọn. Ghi vào global lock của máy. Skill hệ thống hoặc đồng bộ sẵn chỉ tham chiếu theo agent.

| Plugin | Pack | Mốc đối chiếu ban đầu |
|---|---|---|
| superpowers | core | 7.0.2, `obra/superpowers`, commit `22f0b463e7a5e579904dd6211a520321035526f7`. Xác minh lại theo agent trước khi phát hành |
| ponytail | core | Xác minh bản, nguồn và license |
| claude-code-setup | core | Xác minh bản, nguồn và license |
| vercel | frontend | Xác minh bản, nguồn và license |

## 10. Pack

Danh sách đích cho v0.3.0 gồm 12 pack. Core luôn có. Bảng diễn tả phạm vi dự kiến, `packs.json` khai báo ID chính xác trong từng bản phát hành. Chỉ đưa mục đã kiểm chứng vào pack của bản đó. MCP cần chọn rõ trước khi kích hoạt.

| Pack | Skill | Plugin | CLI | MCP |
|---|---|---|---|---|
| core | agent-kit-add, agent-kit-remove, agent-kit-update, agent-kit-doctor, find-skills, grilling, humanizer, markitdown, prompt-master | superpowers, ponytail, claude-code-setup | git, node, jq, gitleaks, uv, markitdown | — |
| delegate | agy-delegate, codex-delegate | — | codex, agy | — |
| speckit | 9 skill `speckit-*` do `specify` quản lý | — | specify (hỏi trước khi chạy `specify init`) | — |
| research | last30days, notebooklm | — | notebooklm, Python ≥ 3.12 cho last30days | — |
| backend | api-design-principles, supabase-postgres-best-practices, prisma-client-api, prisma-orm-setup, prisma-cli, headroom | — | — (prisma chạy qua npx) | prisma (tùy chọn) |
| frontend | ui-ux-pro-max, frontend-design, vercel-react-best-practices, web-design-guidelines, shadcn, design-system-patterns | vercel | vercel | shadcn, vercel |
| architecture | senior-architect, architecture-patterns, codebase-design, documentation-and-adrs | — | — | — |
| engineering | spec-driven-development, incremental-implementation, code-review-and-quality, debugging-and-error-recovery, security-and-hardening, shipping-and-launch | — | — | — |
| browser | playwright-cli, chrome-devtools-cli, chrome-devtools-troubleshooting, a11y-debugging, debug-optimize-lcp, memory-leak-debugging | — | playwright-cli, chrome-devtools | chrome-devtools |
| graph | graphify, archify (kèm script trong `tools/scripts/`) | — | graphify | — |
| video | remotion-best-practices, remotion-create, remotion-render, remotion-captions, hyperframes, hyperframes-cli, watch-video, baoyu-url-to-markdown | — | ffmpeg, yt-dlp, bun | — |
| cv | tech-resume-optimizer, linkedin-profile-optimizer, resume-ats-optimizer, resume-tailor, job-description-analyzer | — | — | — |

Không đưa vào kit bốn skill `delegate-setup`, `delegate-plan`, `delegate-handoff`, `delegate-quota`, công cụ `tools/delegate-tasks.mjs` và skill `paperclip` gắn với AI Office. Loại ba bản vendor `superpowers-writing-plans`, `ponytail-review`, `test-driven-development`. Khi plugin tương ứng chưa hỗ trợ agent nào, báo thiếu khả năng ở agent đó.

**Spec Kit.** `specify` là chủ sở hữu duy nhất của chín skill và `.specify/`. Kit ghi yêu cầu và phiên bản, kiểm integration, script và template thực tế. Chỉ đề xuất chạy `specify init` khi chưa khởi tạo, cho xem trước và hỏi riêng. Không tự dùng `--force`. Nếu từ chối hoặc thiếu `.specify/scripts/bash/setup-plan.sh` ở integration Bash, báo chưa sẵn sàng. Dùng công cụ gốc để nâng cấp. Kit không chép, sửa hoặc xóa các file này.

## 11. Rule và router

- `rules/base.md` bằng tiếng Anh, tách khỏi remote, project, ID NotebookLM và Tasks app của life-os. Yêu cầu đọc `.agent-kit/ROUTER.md`, ưu tiên skill project, quy trình trước chuyên môn, mở đầu bằng một dòng nêu skill. Trả lời tiếng Việt, dùng tên file tiếng Anh, chuyển PDF/DOCX thành Markdown trước khi đọc, không commit secret.
- `CLAUDE.md` import `@AGENTS.md` và `@memory.md` đúng một lần. `rules/claude.md` hướng dẫn chọn plugin, model subagent và báo khi hook chặn. [Antigravity đọc AGENTS.md](https://antigravity.google/docs/rules/), không tạo thêm GEMINI.md mặc định.
- [Codex](https://developers.openai.com/codex/hooks/) và [Antigravity](https://antigravity.google/docs/hooks/?tab=cli) đều hỗ trợ `SessionStart`. Chỉ hướng dẫn đọc `using-superpowers` thủ công khi có skill mà chưa được nạp. Không tự tin cậy hook mới hoặc thay đổi.
- Tạo file từ template khi chưa có. Đánh dấu khối bằng `<!-- agent-kit:begin base v0.1.0 -->` và `<!-- agent-kit:end base -->`, tương tự cho khối `claude`. Chỉ thay phần thuộc kit còn khớp hash cũ. Nếu marker thiếu một đầu, trùng, lồng sai hoặc bị xóa sau khi cài, dừng trước khi ghi và chỉ rõ cách xử lý.
- Router xuất từ lock, ghi rõ agent hỗ trợ, điều kiện như plugin cần bật, cách gọi và lệnh kiểm trạng thái. Chỉ liệt kê skill được chọn hoặc khả năng nền tảng liên quan, không liệt kê toàn bộ catalog. Không tuyên bố plugin dùng được trên mọi máy.

## 12. Hook, quyền và bảo vệ cấu hình

- Tách logic quét staged dùng chung giữa PreToolUse của Claude và Git pre-commit. Hook Claude là cảnh báo sớm, hook Git kiểm nội dung chuẩn bị commit. Cài đúng quyền thực thi, xử lý đường dẫn có khoảng trắng, dùng Git Bash trên Windows.
- Chỉ báo file, số dòng nếu xác định được và loại phát hiện. Không in đoạn chứa secret, kể cả khi lỗi hoặc chạy JSON. Khi thiếu `jq` cho wrapper Claude hoặc không đọc được diff, trả lỗi rõ và chặn thao tác commit cần kiểm. Phần quét Git không phụ thuộc JSON đầu vào của Claude.
- Kiểm repo hiện tại, hook cũ, Husky và giá trị hiệu lực của `core.hooksPath` trước khi chỉnh. Chỉ đặt `git config --local core.hooksPath .githooks` tại đúng gốc Git nếu không thay thế hook hiện có. Không tự bật hook tải từ repo chưa tin cậy. Nếu có xung đột, giữ nguyên và đề xuất tích hợp. Nếu chưa có Git, báo chờ kích hoạt. Khi gỡ chỉ phục hồi giá trị cũ nếu giá trị hiện tại vẫn do kit quản lý.
- [Git cho phép bỏ qua pre-commit](https://git-scm.com/docs/githooks). Duy trì quét gitleaks trên CI của kit. Không tự cài workflow vào project đích.
- `permissions.json` cho Claude giữ deny đọc `./.env`, `./.env.*`, `~/.ssh/**`, `~/.claude/settings.json`, `~/.gemini/**`, `~/.agy-profiles/**` và hỏi khi `Bash(git push *)`. Không coi đây là bảo vệ cho các agent khác.
- Khi gộp settings, MCP và file ignore, theo dõi từng giá trị hoặc phần tử do kit thêm. Giữ khóa lạ, bình luận và thứ tự có ý nghĩa. Nếu định dạng không đọc hoặc ghi lại an toàn được, dừng và hiển thị vị trí xung đột. Không xóa toàn bộ mảng khi kit chỉ thêm một phần tử.

## 13. Memory

- Tạo `memory.md` từ mẫu nếu chưa có. Agent đọc trước khi làm, ghi bài học có ngày khi có điều tái sử dụng được, giữ dưới 100 dòng. Không chép memory dự án vào repo kit.
- Memory của kit lấy ý chung đã lọc từ bài học công cụ của life-os, bỏ tên riêng, đường dẫn máy và thông tin tài khoản. Không đồng bộ tự động về các project.
- Đưa bài học từ project vào kit là việc của chủ kit: `/agent-kit-promote <đường dẫn project>` chạy trong repo kit (mục 7.6), chỉ đọc `memory.md` của project đó. Cho chọn từng bài, kiểm lại nội dung được chọn ngay trước khi ghi. Nếu còn dấu hiệu dữ liệu riêng, chặn và đề xuất bản đã làm sạch. Kiểm trùng, xem diff và hỏi trước khi commit. Người dùng kit không có skill này trong project.

## 14. MCP và công cụ

| Agent | Cấu hình project | Điều kiện |
|---|---|---|
| Claude Code | `.mcp.json` | Phê duyệt theo cơ chế của Claude |
| Codex | [`.codex/config.toml`](https://developers.openai.com/codex/mcp/) | Project được tin cậy, giữ cấu hình TOML hiện có |
| Antigravity | [`.agents/mcp_config.json`](https://antigravity.google/docs/mcp/) | Kiểm hỗ trợ theo phiên bản CLI và ứng dụng |

`mcp/servers.json` ghi command và args hoặc URL, phiên bản, tên biến môi trường, phạm vi quyền và agent hỗ trợ. Dùng cú pháp tham chiếu biến đúng với từng agent. Nếu không thể giữ bí mật ngoài Git, chỉ in hướng dẫn cấu hình riêng. Không tự ghi vào user config khi cấu hình project không hỗ trợ.

[Prisma](https://www.prisma.io/docs/ai/tools/mcp-server) và [shadcn](https://ui.shadcn.com/docs/mcp) có MCP chính thức. Prisma có thể quản lý tài nguyên cloud, chỉ bật khi cần và sau khi người dùng duyệt quyền. Phân biệt CLI Prisma của project với MCP quản lý dịch vụ. Không tự thực hiện thao tác thay đổi dữ liệu để thử kết nối.

`tools/tools.json` định nghĩa phiên bản tối thiểu, phép kiểm, hướng dẫn cài Linux/Windows theo ID. Tính danh sách skill cần công cụ từ `requires`. Kiểm Python ≥ 3.12 cho last30days, Bun và dependencies riêng cho baoyu, venv và script cho Graphify. Khi chỉ phát hiện được binary nhưng không chạy được lệnh cần thiết, báo thiếu điều kiện.

## 15. Chuyển từ life-os

Thống kê tại ngày review theo file Git theo dõi. Đếm theo tên thư mục trước khi kiểm tra lại tên trong frontmatter.

| Bước | Số lượng |
|---|---:|
| File SKILL.md | 76 |
| Tên thư mục khác nhau | 69 |
| Tên sau khi loại 8 mục ở phần 10 | 61 |
| Trong 61 mục, có đủ repo, path và commit trong `docs/skills/web-skills-sources.json` | 26 |
| Cần đối chiếu thêm, gồm cả skill tự viết | 35 |
| Skill quản lý project viết mới (core) | 4 |
| Tổng mục skill dự kiến cho project | 65 |

Trong 65 mục có 9 skill do `specify` quản lý. Tối đa 56 mục còn lại do kit phân phối nếu tất cả đều được xác minh, gồm cả bản chép (`skill`) lẫn bản tải từ nguồn (`remote-skill`). Ba skill bảo trì trong repo kit (new, sync, promote) không tính vào 65. File nguồn có 28 bản ghi đầy đủ trước khi loại `paperclip` và `test-driven-development`. Tạo lại thống kê khi nhập dữ liệu, không ghi cố định số lượng vào CLI.

| Nguồn | Xử lý |
|---|---|
| `.claude/skills/`, `<project>/.claude/skills/` và `personal-workspace/ai-office/config/skills/vendor/` | Áp danh sách loại trừ và manager. Diff các bản trùng ui-ux-pro-max, senior-architect, design-system-patterns, web-design-guidelines, codebase-design, documentation-and-adrs. Chọn bản xác minh được, ghi lý do vào CHANGELOG |
| `docs/skills/` và `web-skills-sources.json` | Tạo tài liệu tiếng Việt theo tên, loại chi tiết project riêng, điền nguồn và mọi license cần thiết. Giữ cả file ở thư mục cha như `LICENSE-addyosmani-agent-skills` và các notice của Archify |
| `agy-delegate` và `codex-delegate` | Bỏ đường dẫn máy, lệnh Graphify riêng và phụ thuộc bắt buộc vào delegate-setup hoặc `.delegate/config.json`. Cho phép truyền model/effort trực tiếp, lane tùy chọn |
| `baoyu-url-to-markdown`, `last30days`, `watch-video` | Gỡ cấu hình cố định của kênh, ghi yêu cầu runtime, phụ thuộc và bước khởi tạo. Giữ bản vá hữu ích kèm ghi chú |
| `.claude/hooks/` | Tách hàm quét, che dữ liệu nhạy cảm và mở rộng test theo mục 12 trước khi phân phối |
| `personal-workspace/tools/graphify.*`, `archify.ps1` và `graphify-requirements.txt` | Chuyển vào `tools/scripts/`, bỏ đường dẫn cố định, kiểm trên môi trường sạch, ghi rõ nền tảng hỗ trợ |
| `AGENTS.md`, `CLAUDE.md`, `memory.md` | Chỉ lấy rule chung và bài học đã lọc theo mục 11–13 |

Không chép nguyên cây chưa kiểm tra. Loại dependency đã cài, cache, tài khoản và file riêng. So bản nhận với nguồn gốc, ghi `modified` và `note`. Trước khi nhập, quét đường dẫn Windows/Linux, email, tên repo và toàn bộ tên project riêng, kể cả `youtube-channel`. Kiểm cả output sau khi cài lẻ. Phân biệt tên riêng bị rò rỉ với thông báo bản quyền bắt buộc. Chạy gitleaks và chặn phát hành khi còn phát hiện chưa xử lý.

## 16. Windows và liên kết thư mục

1. Trên cả hai hệ điều hành, kiểm tra `.agents/skills` bằng trạng thái file, đích thật và Git index trước khi tạo. Nếu là liên kết đúng thì dùng lại. Nếu là thư mục thật của người dùng, bảo toàn skill sẵn có, chỉ tạo liên kết hoặc bản sao cho từng skill còn thiếu khi không xung đột.
2. Khi đường dẫn chưa tồn tại, ưu tiên symlink tương đối nội bộ đến `.claude/skills`, sau đó thử junction trên Windows, cuối cùng chép cục bộ. Ghi cách tạo và hash bản sao trong `local.json`. Chỉ thêm vào `.gitignore` phần kit vừa tạo, không commit bản sao.
3. [Git với `core.symlinks=false`](https://git-scm.com/docs/git-config#Documentation/git-config.txt-coresymlinks) có thể checkout symlink mode 120000 thành file văn bản. Nếu đường dẫn bị Git theo dõi như vậy, báo cần chuyển đổi riêng. Không tự xóa hoặc thay file tracked. Đưa ra diff để chủ project duyệt việc bỏ liên kết khỏi Git rồi chạy lại `restore`. Không đổi cấu hình toàn máy.
4. Khi dùng bản sao, `restore`, `add`, `update` và `remove` kiểm cả hai phía. Giữ bản sao sửa tay và báo khác biệt, không chép ngược vào bản chuẩn. Khi thiếu trạng thái cục bộ, không mặc nhiên nhận quyền sở hữu file hiện hữu.
5. Kiểm shim trên PowerShell và Git Bash, đường dẫn có khoảng trắng, CRLF, quyền thực thi và hành vi junction khi xóa. Không đi xuyên junction để xóa thư mục đích. Áp dụng cùng cơ chế cho skill bảo trì của repo kit.

## 17. Lộ trình phát hành

| Bản | Phạm vi | Điều kiện phát hành |
|---|---|---|
| v0.1.0 | Catalog, schema, pack, lock, router, init, add, remove, restore, doctor, validate, rule, hook, bảo vệ file, installer HTTPS và CI quét dữ liệu riêng | Cài được core tối thiểu từ repo công khai. Qua test dữ liệu, bảo mật và khôi phục trên Ubuntu và Windows. Chỉ công bố các mục đã hỗ trợ và có license phân phối lại |
| v0.2.0 | Plugin, global skill, MCP, self-update, check, diff, update theo tag, export và import qua init. Hoàn thiện hỗ trợ Windows | Kiểm theo từng agent, clone trên máy sạch, không sai khác lock do môi trường. Qua test nâng cấp và lỗi giữa chừng |
| v0.3.0 | Chuyển đủ danh mục đã xác minh, remote-skill, skill bảo trì new, sync, promote, kit-release và kiểm nguồn định kỳ tùy chọn | Qua quy trình phát hành và kiểm nguồn, license, phụ thuộc. Công bố rõ mục còn pending hoặc thiếu hỗ trợ |
| v0.4.0 | Giao diện web `agent-kit ui` theo mục 19 | Mọi thao tác ghi trên UI đi qua cùng `planId` với CLI. Qua test bảo mật của mục 19 trên Ubuntu và Windows |

Mọi bản phải có CI hai hệ điều hành và kiểm bảo vệ sửa tay. Chỉ cài skill quản lý khi CLI của bản đó đã hỗ trợ lệnh tương ứng. Trước khi có `kit-release`, dùng quy trình phát hành thủ công với cùng bước kiểm, duyệt commit và tạo tag. Không đưa mục chưa dùng được vào router như đã sẵn sàng.

### Việc cần xác minh trong lúc triển khai

- Ghi ma trận phiên bản agent thực sự đã chạy thử. Mốc kiểm tra CLI trên Linux khi review là Claude Code 2.1.332, Codex CLI 0.171.0 và Antigravity CLI 1.6.0. Xác minh cách gọi skill Antigravity, cách dò plugin đang bật và khả năng ghim từng plugin. Phân biệt CLI với ứng dụng desktop.
- Hoàn thiện nguồn và license còn thiếu, nội dung “khi nào dùng”, `requires` và quyền của MCP theo từng agent. Kiểm riêng tool video như yt-dlp, Whisper và các lệnh khởi tạo trên máy sạch.
- Chọn cách đọc và ghi TOML bảo toàn cấu hình, kiểm phiên bản plugin thực tế và cách phục hồi an toàn trên Windows. Khi chưa đáp ứng được, báo giới hạn thay vì ghi cấu hình có nguy cơ làm mất dữ liệu.

## 18. Tiêu chí nghiệm thu

### v0.1.0

- [ ] Trên thư mục trống, init tạo file cơ bản, báo trạng thái chưa có Git, không sửa repo cha. Lần hai không có diff. Core không thể bị gỡ nhầm.
- [ ] Máy A có skill file global riêng cho Claude. Máy B sạch clone và restore vẫn nhận bản chuẩn cho cả ba agent. Không phát sinh diff Git do trạng thái máy.
- [ ] Thử tên trùng loại, trùng tên khác nguồn, hai pack cùng dùng một mục và cài thêm mục đó trực tiếp. Gỡ cả hai pack vẫn giữ lựa chọn lẻ. Không xóa file có sẵn.
- [ ] Sửa file skill, thêm file riêng, sửa bên trong marker và một phần tử permissions. Khi gỡ vẫn giữ thay đổi. Marker lỗi, JSON hỏng, schema quá mới hoặc đường dẫn vượt gốc đều dừng an toàn.
- [ ] Mọi dry-run giữ nguyên file, Git config và môi trường. Giả lập ghi lỗi và ngắt tiến trình. Lần chạy tiếp phục hồi được, không mất chỉnh sửa xen giữa.
- [ ] Repo đã có Husky, hook riêng hoặc đường dẫn có khoảng trắng vẫn giữ hook cũ. Test token giả xác nhận bị chặn và không lộ token trên stdout, stderr, JSON hay log. Thiếu jq hoặc lỗi đọc diff không báo kiểm tra thành công.
- [ ] Test `node:test` và hook trên Ubuntu, Windows. Kiểm liên kết, junction hoặc bản sao khi tắt symlink, file mode 120000 cũ, CRLF và thư mục người dùng đã có. CI, validate và gitleaks đều qua.
- [ ] Cài bằng lệnh HTTPS một dòng và dạng clone trên máy chưa đăng nhập GitHub. CI chặn một commit thử có email cá nhân, đường dẫn `/home/<tên>` và ổ `D:\`. Mọi mục trong `skills/` có file license phân phối lại.

### v0.2.0

- [ ] `init --packs core,frontend` và `restore` sau clone kiểm đúng plugin, MCP, CLI theo agent. Phân biệt đã bật, đã tải, bị tắt, không đủ quyền và chưa đăng nhập. Không tự cài phần mềm toàn máy.
- [ ] Kiểm `check` phát hiện bản cũ, mục biến mất, file lệch hash, plugin thiếu. Khi offline vẫn kiểm được nội dung cục bộ. Export rồi init trên project mới giữ đúng lựa chọn.
- [ ] Đổi tag hoặc chỉnh file sau preview làm kế hoạch cũ bị từ chối. `update` chỉ dùng SHA đã duyệt. Sửa tay rồi update hai lần và remove vẫn giữ thay đổi, không nâng hash cơ sở sai.
- [ ] Khi sửa một khóa MCP, tắt plugin hoặc thêm quyền trong mảng, cập nhật và gỡ chỉ tác động phần kit còn sở hữu. Cấu hình của cả ba agent vẫn đọc được.
- [ ] `/agent-kit-add` cho chọn pack và mục lẻ, xem trước rồi mới cài. `/agent-kit-update` không cập nhật trước khi được duyệt. Kiểm PowerShell và Git Bash trên máy Windows sạch.
- [ ] Một máy chỉ có quyền đọc (không `gh`, không đăng nhập GitHub) cài, `self-update` và dùng đủ bốn skill core. Không thấy skill bảo trì trong project. `self-update` dừng khi `~/.agent-kit` có thay đổi cục bộ.

### v0.3.0

- [ ] Cài riêng từng skill có phụ thuộc trên project sạch, kiểm lệnh thực tế và license tại đích. Thử pack video với Bun, research với Python đúng và sai bản, Spec Kit khi có và thiếu script. Không để hai công cụ cùng sửa file.
- [ ] `/agent-kit-new` nhận đủ ba loại đầu vào (link GitHub, từ khóa skills.sh, đường dẫn project), tạo đủ dữ liệu, chặn trùng tên trong cùng phạm vi, giữ mục thiếu nguồn ở pending. Nguồn không có license thành `remote-skill`, `add` tải đúng commit vào project. `/agent-kit-promote` chặn dữ liệu riêng trước khi ghi và không sửa project nguồn.
- [ ] Dùng dữ liệu giả cho nguồn có bản mới, 404 do thiếu quyền, repo đổi tên, nguồn đã xác nhận mất và giới hạn API. Không tự archive. Sync giữ bản vá cục bộ và báo xung đột.
- [ ] Phát hành thử từ cây sạch qua thêm skill, kiểm tra, nâng minor, duyệt commit và gắn tag đúng commit. Không push khi chưa được duyệt. Dự án khác chỉ nhận bản mới qua thao tác đã chọn.

### v0.4.0

- [ ] `agent-kit ui` chỉ nghe ở 127.0.0.1. Request thiếu token, sai Host hoặc sai Origin bị từ chối. Trang web khác mở trong cùng trình duyệt không gọi được API.
- [ ] Ghi ra ngoài các thư mục gốc đã cho phép, kể cả qua `..`, symlink hay junction, đều bị chặn. UI không bao giờ trả nội dung `.env`, khóa SSH hay file tài khoản.
- [ ] Init, thêm, gỡ, cập nhật trên UI cho cùng kết quả và cùng `planId` với CLI trên cùng project. Đóng trình duyệt giữa chừng không để project ở trạng thái dở.
- [ ] Trang Skill của một project hiển thị đúng tám trạng thái trên dữ liệu giả có đủ các trường hợp. Trang Doctor chỉ chạy lệnh cài sau hộp xác nhận và hiển thị log trực tiếp.
- [ ] Clone kit rồi chạy `agent-kit ui` không cần `npm install` hay bước build. Không có nút nào ghi vào `~/.agent-kit` ngoài `self-update`.

## 19. Giao diện web cho người dùng kit

`agent-kit ui [--port <n>] [--root <thư mục…>]` mở một web app cục bộ để người dùng kit thao tác trên project của họ bằng chuột thay vì gõ lệnh. Giao diện chỉ làm những gì CLI và bốn skill core làm được. Không có chức năng bảo trì kit: không thêm skill vào kit, không sync nguồn, không promote, không phát hành, không commit hay push.

### 19.1. Màn hình

| Màn hình | Nội dung | Thao tác |
|---|---|---|
| Projects | Quét các thư mục gốc đã cho phép, liệt kê project với trạng thái: chưa init, phiên bản kit đang dùng, có bản mới | Thêm hoặc bỏ thư mục gốc, mở một project |
| Init | Ô nhập đường dẫn hoặc chọn thư mục trong các gốc đã cho phép. Gợi ý pack (⭐) theo dấu hiệu trong project như `package.json`, `prisma/`, `remotion/`. Chọn cả pack lẫn mục lẻ | Xem trước, rồi Áp dụng |
| Project → Skill | Bảng mọi skill liên quan đến project, lọc theo pack, loại và trạng thái | Chọn ô để thêm hoặc gỡ, xem trước rồi áp dụng |
| Project → Cập nhật | Phiên bản kit trên máy, bản mới nhất, bản project đang khóa, file sửa tay sẽ được giữ | Cập nhật kit (`self-update`), rồi Cập nhật project |
| Project → Doctor | CLI, plugin, MCP còn thiếu theo từng agent, kèm lệnh cài chính xác | Cài từng mục sau hộp xác nhận, log chạy trực tiếp |
| Project → Xem | `ROUTER.md`, khối rule của kit, settings, lock | Chỉ đọc |
| Catalog | Mọi pack và mục của bản kit trên máy, license, `requires` | Chỉ đọc |
| Máy | Skill global và plugin của từng agent, CLI đã cài | Chỉ đọc |

Trạng thái trên trang Skill:

| Trạng thái | Nghĩa |
|---|---|
| Đã cài | Có trong lock và file khớp hash |
| Sửa tay | Có trong lock nhưng file khác bản kit đã áp |
| Cũ | Bản kit mới hơn có phiên bản khác của mục này |
| Có ở global | Chưa có trong project nhưng agent thấy bản ở phạm vi user |
| Plugin | Do plugin đang bật cung cấp |
| Có sẵn trong nền tảng | Skill tích hợp của agent, chỉ tham chiếu |
| Local | Skill trong project nhưng không thuộc kit, kit không quản lý |
| Chưa cài | Có trong catalog, chưa có trong project |

### 19.2. Bảo mật

- Chỉ nghe ở `127.0.0.1`. Mỗi lần chạy sinh token ngẫu nhiên, in URL có token ra terminal và mở trình duyệt. Mọi request kiểm token, header `Host` và `Origin` để chặn DNS rebinding và trang web khác gọi vào.
- Chỉ đọc và ghi trong các thư mục gốc người dùng đã cho phép bằng `--root` hoặc trên màn hình Projects. Áp cùng quy tắc chặn `..`, symlink và junction như mục 7.5.
- Không đọc hoặc trả về file bí mật: `.env*`, khóa SSH, file tài khoản của agent, các đường dẫn deny ở mục 12. Màn hình Xem chỉ hiện các file kit quản lý.
- Mọi thao tác ghi đều qua xem trước rồi xác nhận, dùng cùng `planId` như skill (mục 7.5). Lệnh cài công cụ ngoài chỉ chạy đúng lệnh `doctor` đã hiển thị, sau hộp xác nhận riêng cho từng mục.
- UI không gọi AI hay agent. Gợi ý pack dựa trên quy tắc cố định trong catalog.

### 19.3. Kỹ thuật

- Server dùng `node:http`, giao diện là HTML và JavaScript thuần với Preact và htm chép sẵn trong `ui/vendor/`. Không có bước build và không cần `npm install` sau khi clone.
- Server không tự chứa logic. Mọi thao tác gọi cùng hàm trong `cli/lib/`, trả JSON như `--json` của CLI, nên CLI, skill và UI luôn cho cùng kết quả. Log của Doctor stream qua Server-Sent Events.
- Danh sách thư mục gốc và project đã mở lưu ở `~/.agent-kit-state/projects.json`, chỉ trên máy, ngoài bản clone và ngoài Git.
- Xây sau khi CLI và skill ổn định (v0.4.0). Màn hình nào cần lệnh CLI chưa có ở bản đó thì ẩn.
