# Lớp cưỡng chế của harness

> Mức 3 trong [phân tích bộ não 4 file](../claude-ai-learning/four-file-brain-and-harness-analysis.md): những việc Claude **không thể** làm, dù quên lời dặn trong `AGENTS.md`. Đã đối chiếu với docs [Settings](https://code.claude.com/docs/en/settings), [Permissions](https://code.claude.com/docs/en/permissions), [Hooks](https://code.claude.com/docs/en/hooks) ngày 2026-11-05, Claude Code 2.1.241.

Tất cả nằm trong `.claude/settings.json` (commit vào repo). Script hook nằm ở `.claude/hooks/`. Một thư mục script đứng riêng không có tác dụng gì: harness chỉ chạy script khi `settings.json` trỏ tới nó.

## Đang cưỡng chế những gì

| Quy tắc trong `AGENTS.md` | Cơ chế | Cách làm |
|---|---|---|
| Không commit secret | Hook `PreToolUse` → `.claude/hooks/block-secrets-on-commit.sh` | Khi lệnh Bash có `git commit`, script quét phần sắp commit: tên file (`.env`, `settings.local.json`, file đăng nhập Antigravity) và dòng thêm vào (API key Anthropic, GitHub, Google, private key). Gặp thì thoát mã 2, Claude Code chặn lệnh |
| Không đọc file chứa token | `permissions.deny` | `Read(~/.claude/settings.json)`, `~/.ssh/**`, `~/.gemini/**`, `~/.agy-profiles/**`, `.env`, `.env.*` (chặn cả template `.env.example`; tên biến của personal-workspace ghi trong `personal-workspace/docs/local-setup.md`) |
| Giữ alias `github-2` | `permissions.deny` | `Bash(git remote set-url *)` |
| Chỉ push khi người dùng đồng ý | `permissions.ask` | `Bash(git push *)`: luôn hiện hộp hỏi |
| Không sửa file glossary | `permissions.deny` | `Edit(/english-learning/glossary-terms.*)`, áp cho mọi tool sửa file |

## Phải mở Claude ở gốc repo

`.claude/settings.json` chỉ được đọc từ thư mục mở Claude Code, không tìm lên thư mục cha. Chạy `cd cv-job-search && claude` thì mất cả lớp cưỡng chế lẫn plugin. Mở ở gốc thì `CLAUDE.md` của từng dự án vẫn được nạp khi Claude đọc file trong thư mục đó.

## Giới hạn (biết để không tin quá mức)

- `deny Read` chỉ chặn tool Read, Grep, Glob. Lệnh `cat` qua Bash vẫn đọc được.
- Luật Bash so theo chữ của lệnh: `git -C . push` hay `git 'push'` không khớp `Bash(git push *)`. Lệnh ghép (`cd x && git push`) thì vẫn khớp.
- Hook quét `git diff --cached`, riêng `git commit -a` thì quét mọi thay đổi đã track. `git commit <đường-dẫn>` chưa được xử lý riêng. Mẫu secret là danh sách cố định nên không bắt được mọi loại.
- Hook cần `jq` trên máy. **Thiếu `jq` thì hook cho qua mọi lệnh mà không báo gì**, kể cả `git commit` có secret. Kiểm bằng `jq --version`; Windows cài bằng `winget install jqlang.jq`, Ubuntu bằng `sudo apt install jq`. Máy Windows đã cài jq 1.8.2 ngày 2026-12-13, test hook qua hết.
- Lớp này chỉ áp cho Claude Code. Antigravity và Codex, hay chính bạn chạy `git commit` trong terminal, đều không bị chặn.

## Kiểm tra

```bash
bash .claude/hooks/test-block-secrets-on-commit.sh
```

Mỗi dòng phải bắt đầu bằng `ok`. Trong Claude Code, gõ `/status` để xem dòng `Setting sources` có `Project settings` không, và `/hooks` để xem hook đã được nạp.

## Thêm luật mới

- Chặn hẳn một lệnh hoặc file: thêm vào `permissions.deny`.
- Luôn hỏi trước: thêm vào `permissions.ask`.
- Cần kiểm tra nội dung (như quét secret): viết script trong `.claude/hooks/`, khai báo trong `hooks.PreToolUse`, kèm file test.

`settings.json` được project khác dùng lại, nên giữ luật ở dạng chung. Luật riêng của repo này (`github-2`, glossary) vô hại ở nơi khác vì đường dẫn không tồn tại.
