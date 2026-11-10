# humanizer

**Làm gì:** sửa văn bản nghe giống AI viết để đọc như người viết, giữ nguyên nội dung, không thêm thông tin. Dựa trên trang "Signs of AI writing" của Wikipedia.

**Khi nào dùng:** sửa bài viết, README, mô tả PR, email… còn giọng AI. Các dấu hiệu nó tìm: kiểu "không chỉ X mà còn Y", câu chốt một dòng lặp ý, liệt kê bộ ba cho đủ nhịp, gạch ngang khắp nơi, từ ngữ phóng đại hoặc giọng bán hàng, in đậm mọi nhãn, câu đệm thừa.

**Cách hoạt động:**
1. Đánh dấu các dấu hiệu AI, mạnh nhất trước.
2. Viết lại, giữ mọi ý có căn cứ. Thiếu chi tiết thì hỏi bạn, không bịa.
3. Đọc lại, kiểm tra không thêm hay mất sự kiện, số liệu, tên.

Nếu bạn đưa một đoạn văn mẫu của mình, nó sẽ bắt chước giọng của đoạn đó.

**Kết quả trả về:**
- Dán văn bản: bản nháp, các dấu hiệu còn sót, bản cuối.
- Chỉ định file: ghi thẳng bản cuối vào file, chỉ sửa phần chữ, giữ nguyên code, lệnh, đường dẫn, link.

**Ví dụ:** "humanize file docs/blog.md".
