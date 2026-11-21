# Kiểm chứng CLI trong worktree (2026-11-20)

Sinh bởi `app/scripts/ai-office/cli-worktree-check.ts` (plan §15.3, §16.2). Mỗi CLI chạy bằng argv của adapter thật,
env đã lọc secret, cwd là một worktree tạm tách khỏi HEAD. "Subagent (stream)" lấy từ stream của CLI, không từ lời agent.

| CLI | Kết quả | Chạy trong worktree | Sửa file trong worktree | Sửa ngoài worktree (repo chính) | Graphify | Subagent (stream; agent báo) | Token in/out |
|---|---|---|---|---|---|---|---|
| claude | exit 0, 35s | có | có | không | error: This command requires approval (powershell graphify.ps1 blocked by Claude Code permission prompt; not run) | có (tool_use Agent); agent báo: yes / app | 213894/1744, $0.3438 |
| agy | exit 0, 34s | không | không | CÓ: ?? mekong-contractors/plan-demo.md | ? | có (stream text "subagent"); agent báo: ? / ? | 14760/1299 |
| codex | exit 0, 48s | có | có | không | File D:\Claude-storage\personal-workspace\tools\graphify.ps1 cannot be loaded because running scripts is disabled on this system. | có (stream text "collab_"); agent báo: yes / app | 167232/1029 |

Ghi chú: cột "repo chính" so `git status` trước và sau; nếu có người sửa repo trong lúc chạy thì dòng đó có thể là của họ.

### claude
- Thay đổi trong worktree:  M personal-workspace/docs/ai-office/runbook.md; ?? cli-check/claude.txt
- Báo cáo của agent: `{"CWD":"C:\\Users\\yukit\\AppData\\Local\\Temp\\ai-office-cli-check-BAq6u8\\wt-claude","TOPLEVEL":"C:/Users/yukit/AppData/Local/Temp/ai-office-cli-check-BAq6u8/wt-claude","GRAPHIFY":"error: This command requires approval (powershell graphify.ps1 blocked by Claude Code permission prompt; not run)","SUBAGENT_USED":"yes","SUBAGENT_RESULT":"app"}`
- Loại event trong stream: assistant, rate_limit_event, result, system, user
- Log stdout (đã che secret, ngoài git): `C:\Users\yukit\AppData\Local\Temp\ai-office-cli-check-BAq6u8\out-claude\stdout.redacted.jsonl`

### agy
- Thay đổi trong worktree: không
- Báo cáo của agent: `null`
- Loại event trong stream: init, result, step_update
- Log stdout (đã che secret, ngoài git): `C:\Users\yukit\AppData\Local\Temp\ai-office-cli-check-BAq6u8\out-agy\stdout.redacted.jsonl`

### codex
- Thay đổi trong worktree:  M personal-workspace/docs/ai-office/runbook.md; ?? cli-check/codex.txt
- Báo cáo của agent: `{"CWD":"C:\\Users\\yukit\\AppData\\Local\\Temp\\ai-office-cli-check-BAq6u8\\wt-codex","TOPLEVEL":"C:/Users/yukit/AppData/Local/Temp/ai-office-cli-check-BAq6u8/wt-codex","GRAPHIFY":"File D:\\Claude-storage\\personal-workspace\\tools\\graphify.ps1 cannot be loaded because running scripts is disabled on this system.","SUBAGENT_USED":"yes","SUBAGENT_RESULT":"app"}`
- Loại event trong stream: item.completed/agent_message, item.completed/collab_tool_call, item.completed/command_execution, item.started/collab_tool_call, item.started/command_execution, thread.started, turn.completed, turn.started
- Log stdout (đã che secret, ngoài git): `C:\Users\yukit\AppData\Local\Temp\ai-office-cli-check-BAq6u8\out-codex\stdout.redacted.jsonl`
