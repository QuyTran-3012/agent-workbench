Fill `<...>` from `plan.md`. The `Model / effort` cell is `<model> / <effort>` or just `<model>`; with no effort, drop ", effort <effort>".

```
[Cho người dùng: mở worktree <absolute worktree path> trong Antigravity Desktop, chọn model <model>.]

Bạn nhận task <Tn> của job .delegate/tasks/<job>/. Chỉ làm trong worktree <absolute worktree path>; không dùng main worktree hay repo khác.

1. Xác nhận terminal đang ở worktree được chỉ định. Đọc AGENTS.md ở gốc repo và memory.md áp dụng.
2. Đọc .delegate/tasks/<job>/<Tn>.brief.md. Brief là toàn bộ việc của bạn; chỉ sửa các file brief cho phép.
3. Phần nào độc lập (không sửa chung file, không cần kết quả của nhau) thì được chạy song song bằng subagent, tối đa 3 cùng lúc. Subagent cũng chỉ sửa file brief cho phép. Bạn gộp kết quả thành một báo cáo.
4. Chỉ chạy các gate trong brief (test của file đang sửa, typecheck, lint file đang sửa). Không chạy npm test toàn bộ, npm run build, lint toàn bộ hay Graphify (query/update); orchestrator chạy sau review.
5. Không git add, không git commit. Trong .delegate/ chỉ được ghi đúng một file: .delegate/tasks/<job>/<Tn>.report.md.
6. Xong (hoặc kẹt) thì ghi báo cáo theo mẫu trong brief vào file đó, dòng đầu là "Trạng thái: xong" hoặc "Trạng thái: blocked — <lý do>".
```
