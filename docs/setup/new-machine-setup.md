# Setup repo trên máy mới

Clone repo về là có phần "bộ não" nằm trong git: `AGENTS.md`, `CLAUDE.md`, `.claude/skills/`, `.claude/settings.json`, `.delegate/config.json`, `docs/` và các lộ trình. Những thứ nằm ngoài repo phải dựng lại bằng tay, theo thứ tự dưới đây.

Ký hiệu: `may-cu` là máy đang dùng (truy cập qua SSH), `<repo>` là đường dẫn clone repo trên máy mới.

---

## 1. SSH cho tài khoản GitHub QuyTran-3012

Làm bước này trước. Nếu sai, git sẽ push bằng tài khoản `yukitran30121997` mà không báo lỗi gì.

- [ ] Tạo key mới (an toàn hơn copy key cũ), rồi thêm file `.pub` vào GitHub của **QuyTran-3012** (Settings → SSH and GPG keys):

```bash
ssh-keygen -t ed25519 -f ~/.ssh/id_ed25519_github2 -C "QuyTran-3012"
```

- [ ] Thêm vào `~/.ssh/config`:

```
Host github-2
  HostName github.com
  User git
  IdentityFile ~/.ssh/id_ed25519_github2
```

- [ ] Kiểm tra: lời chào phải có tên **QuyTran-3012**:

```bash
ssh -T git@github-2
```

## 2. Clone và đặt tác giả commit

- [ ] Clone bằng alias `github-2`, không dùng `github.com`:

```bash
git clone git@github-2:QuyTran-3012/Claude-storage.git
```

- [ ] Đặt tác giả trong config **local**. Git config local không đi theo khi clone:

```bash
git -C <repo> config user.name "QuyTran-3012" && git -C <repo> config user.email "351791911+QuyTran-3012@users.noreply.github.com"
```

- [ ] Trên Windows: bật `core.symlinks` trước khi clone, nếu không `.agents/skills` sẽ thành file text và Antigravity mất skill.

## 3. Claude Code

- [ ] Cài Claude Code và đăng nhập.
- [ ] Tạo lại `~/.claude/settings.json` **bằng tay**. File này có token API và cấu hình riêng của máy. Không copy qua git, kể cả repo private.
- [ ] Cài `jq` (hook chặn commit secret cần nó; thiếu thì hook im lặng cho qua): `sudo apt install jq`, trên Windows `winget install jqlang.jq`.
- [ ] Mở Claude Code ở **gốc** `<repo>`, không mở trong thư mục dự án con (nếu không sẽ mất plugin và [lớp cưỡng chế](../harness-enforcement.md)), rồi chọn tin thư mục này. Claude Code sẽ đề nghị cài các marketplace và plugin khai báo trong `.claude/settings.json` (superpowers, claude-code-setup, ponytail). Nếu không thấy đề nghị thì gõ `/plugin` để cài tay.
- [ ] Kiểm tra: gõ `/context all`. Mục **Memory files** phải có `CLAUDE.md`. `AGENTS.md` được nạp qua `@AGENTS.md` (đường dẫn của nó hiện trong `/memory`).

## 4. Những thứ chỉ có trên máy cũ

| Thứ | Vị trí | Cách mang sang |
|---|---|---|
| Quy tắc global (graphify) | `~/.claude/CLAUDE.md` | Copy |
| Skill cá nhân (`laneflow-diagram`, `playwright-cli`) | `~/.claude/skills/` | Copy, hoặc chuyển hẳn vào `.claude/skills/` của repo |
| Auto memory | `~/.claude/projects/<ten-du-an>/memory/` | Copy (xem bên dưới) |
| Dữ liệu nặng hoặc bí mật của dự án | `D:\claude-storage-local\` (thư mục cạnh repo): `tts-local\` (Piper, VieNeu-TTS, 1,1 GB), `muse-profile\` (phiên đăng nhập Muse) | Copy `tts-local\` rồi chạy `uv sync` trong `VieNeu-TTS\`; Piper gọi bằng `.venv\Scripts\python.exe -m piper`. Không copy `muse-profile\`: chạy `python youtube-channel/muse-ai/muse_video.py login` để đăng nhập lại |

- [ ] Copy quy tắc global và skill cá nhân:

```bash
rsync -a may-cu:~/.claude/CLAUDE.md ~/.claude/ && rsync -a may-cu:~/.claude/skills/ ~/.claude/skills/
```

- [ ] Copy auto memory. `<ten-du-an>` là đường dẫn tuyệt đối của repo, thay `/` bằng `-`. Ví dụ trên máy cũ: `/home/user/Yuki/claude-containers` → `-home-user-Yuki-claude-containers`. Clone sang đường dẫn khác thì tên thư mục cũng khác: mở Claude Code trong `<repo>` một lần, chạy `ls ~/.claude/projects/` để xem tên mới, rồi copy:

```bash
rsync -a may-cu:~/.claude/projects/-home-user-Yuki-claude-containers/memory/ ~/.claude/projects/<ten-moi>/memory/
```

Không commit auto memory vào repo này: tài khoản Claude đang dùng chung, mà auto memory chứa thông tin cá nhân. `memory.md` của từng dự án thì nằm trong git, clone về là có.

## 5. MCP (nếu dùng)

MCP ở user scope nằm trong `~/.claude.json` trên từng máy, nên phải thêm lại.

- [ ] Google Sheets: copy file key Service Account qua kênh an toàn (`scp`, không gửi qua chat hay email), đặt quyền `600`, rồi thêm lại MCP:

```bash
mkdir -p ~/.config/mcp-google-sheets && scp may-cu:~/.config/mcp-google-sheets/sa.json ~/.config/mcp-google-sheets/ && chmod 600 ~/.config/mcp-google-sheets/sa.json
```

```bash
claude mcp add google-sheets -s user -e SERVICE_ACCOUNT_PATH=$HOME/.config/mcp-google-sheets/sa.json -- uvx mcp-google-sheets@0.6.3 --include-tools get_sheet_data,get_sheet_formulas,update_cells,batch_update_cells,list_sheets,add_rows,add_columns
```

## 6. Antigravity, Codex, delegate

- [ ] Đăng nhập lại `agy` và Codex trên máy mới. Không copy file đăng nhập từ máy cũ.
- [ ] `.delegate/config.json` đã có trong repo. Nếu máy mới không cài cùng bộ CLI thì chạy skill `delegate-setup` để dựng lại các lane.

## 7. Kiểm tra cuối

- [ ] `git -C <repo> config user.email` ra địa chỉ noreply của QuyTran-3012
- [ ] `git -C <repo> remote get-url origin` có `github-2`
- [ ] Trong Claude Code, hỏi "push repo này thì dùng SSH host nào?" mà chưa cho Claude đọc file. Claude trả lời `github-2` nghĩa là `AGENTS.md` đã được nạp
- [ ] `bash <repo>/.claude/hooks/test-block-secrets-on-commit.sh` ra toàn `ok`
