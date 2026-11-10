Fill `<...>` from `plan.md`. Take model and effort verbatim from the `Model / effort` column; if the column has only a model, drop ", effort <effort>".

```
[Cho người dùng: dán vào <Claude Code | Codex | Antigravity>. Chọn model <model>, effort <effort>.]

Bạn nhận task <Tn> của job .delegate/tasks/<job>/.

1. Đọc AGENTS.md ở gốc repo và memory.md áp dụng (của thư mục dự án nếu task nằm trong dự án, không thì memory.md gốc).
2. Đọc .delegate/tasks/<job>/<Tn>.brief.md. Brief là toàn bộ việc của bạn; chỉ sửa các file brief cho phép.
3. Phần nào độc lập (không sửa chung file, không cần kết quả của nhau) thì được chạy song song bằng subagent, tối đa 3 cùng lúc. Subagent cũng chỉ sửa file brief cho phép. Bạn gộp kết quả thành một báo cáo.
4. Không git add, không git commit. Trong .delegate/ chỉ được ghi đúng một file: .delegate/tasks/<job>/<Tn>.report.md.
5. Xong (hoặc kẹt) thì ghi báo cáo theo mẫu trong brief vào file đó, dòng đầu là "Trạng thái: xong" hoặc "Trạng thái: blocked — <lý do>".
```
