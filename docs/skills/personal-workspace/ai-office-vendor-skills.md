# Skill vendor của AI Office

- Phạm vi: riêng `personal-workspace`, đặt tại `personal-workspace/ai-office/config/skills/vendor/<tên>/`. Chỉ các agent của AI Office đọc (qua `registry.yaml`); không nằm trong `.claude/skills/` nên Claude Code Desktop không tự nạp.
- Nguồn (MIT, license kèm trong thư mục `vendor/`): [addyosmani/agent-skills](https://github.com/addyosmani/agent-skills) và [mattpocock/skills](https://github.com/mattpocock/skills). Commit đã ghim trong [web-skills-sources.json](../web-skills-sources.json).
- Mỗi skill có `sha256` của `SKILL.md` (đã đổi CRLF thành LF) trong `ai-office/config/skills/registry.yaml`; sai hash thì stage bị chặn. Cập nhật skill thì tính lại hash.

| Skill (mỗi skill có file giải thích riêng cùng thư mục) | Vai trò dùng (`profiles.yaml`) | Dùng để |
|---|---|---|
| `spec-driven-development` | requirement-analyst | viết spec trước khi code (thay `grilling`, vì skill này hỏi người dùng liên tục, không hợp khi chạy ngầm) |
| `documentation-and-adrs` | system-architect | tài liệu và ADR |
| `codebase-design` | system-architect | từ vựng thiết kế module sâu |
| `incremental-implementation` | developer | làm từng bước nhỏ, kiểm từng bước |
| `test-driven-development` | developer | viết test trước |
| `code-review-and-quality` | qa-engineer | review và cổng chất lượng |
| `debugging-and-error-recovery` | qa-engineer | gỡ lỗi có hệ thống |
| `security-and-hardening` | auditor | checklist bảo mật |
| `shipping-and-launch` | release-manager | checklist trước khi phát hành |

- Không cài `git-workflow-and-versioning` (bỏ 2026-11-22), `taste-skill` (38 MB, có hook Stop, cần Chrome) và `to-spec` (đăng lên issue tracker, cần người dùng xác nhận, `disable-model-invocation`).
- `spec-driven-development` có bước hỏi người dùng; khi agent chạy ngầm nó phải ghi câu hỏi vào handoff thay vì chờ.
- `profiles.yaml` chỉ là dữ liệu seed: project đã có trong DB chỉ nhận skill mới sau khi seed lại (API `roles/seed` với `force`, sẽ đặt lại profile mặc định) hoặc sửa trong UI Settings.
