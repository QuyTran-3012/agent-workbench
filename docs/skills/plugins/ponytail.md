# Plugin ponytail

Chế độ "senior dev lười": giải quyết trọn vấn đề với ít code mới nhất, câu trả lời ngắn đọc một lần là hiểu. Bật sẵn mỗi session (mức `full`); tắt bằng cách nói "stop ponytail" hoặc "normal mode".

Nguồn: marketplace `ponytail` (https://github.com/dietrichgebert/ponytail). Trên máy, code nằm ở `~/.claude/plugins/cache/ponytail/ponytail/<phiên-bản>/skills/`.

| Skill / lệnh | Làm gì | Có sửa code không |
|---|---|---|
| `/ponytail [lite\|full\|ultra]` | Bật chế độ ponytail hoặc đổi mức độ. `lite` nhẹ tay, `full` mặc định, `ultra` gọn nhất | Đổi cách Claude làm việc |
| `/ponytail-review` | Review một thay đổi (commit, PR, diff): logic đúng chưa, an toàn chưa, chịu tải thật được không, code rủi ro có test chưa, có dòng nào thừa. Đọc cả code liên quan, không chỉ diff | Không, chỉ báo cáo |
| `/ponytail-audit` | Kiểm tra cả repo: lỗi, lỗ hổng bảo mật, chỗ chậm, code rủi ro thiếu test, thứ nên xóa/gộp/tách. Xếp hạng theo mức nghiêm trọng | Không, chỉ báo cáo |
| `/ponytail-debt` | Liệt kê mọi comment `shortcut:` (chỗ cố ý làm tắt, kèm giới hạn và khi nào cần nâng cấp) thành một danh sách nợ kỹ thuật | Không, chỉ báo cáo |
| `/ponytail-gain` | Hiện số liệu tiết kiệm (code, chi phí, tốc độ) đo từ benchmark của plugin | Không |
| `/ponytail-help` | Bảng tra nhanh các mức, skill, lệnh | Không |
