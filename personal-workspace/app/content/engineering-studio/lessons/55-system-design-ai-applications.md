# Phần 9: System design cho ứng dụng AI

Kiến trúc RAG, LLM at scale, streaming responses, quản trị chi phí tokens, AI Agents và vòng lặp eval.

> **Thời gian:** Tuần 16–17

## Mục tiêu

- Kiến trúc Retrieval-Augmented Generation (RAG): Ingestion, Chunking strategies, Embedding models, Vector Databases (pgvector, Pinecone), Reranking, và Semantic Cache.
- Triển khai LLM ở quy mô lớn: Server-Sent Events (SSE) streaming tới UI, Timeout, Retry, Fallback model chain.
- Tối ưu hóa chi phí và độ trễ: Prompt Caching (Anthropic/OpenAI), Batch processing, Model routing (chọn model rẻ cho việc đơn giản).
- Kiến trúc AI Agent: Tool calling loop, Task queue, Guardrails, State persistence, Step limit.
- Hệ thống đánh giá chất lượng (Eval Framework): LLM-as-a-judge, Ground truth dataset, Tracking chất lượng tự động.
- Thiết kế kiến trúc hệ thống cho sản phẩm AI của dự án (AI Engineer study lab hoặc English Agent).
- Lập bảng dự toán chi phí Token chi tiết theo các kịch bản sử dụng (p50, p95).

## Kiến trúc Hệ thống AI: RAG Pipeline, LLM Streaming & Chi phí Token

> **Thời lượng:** 4 giờ

Tích hợp AI vào sản phẩm thật đòi hỏi tư duy hệ thống nghiêm ngặt hơn nhiều so với việc gọi một API đơn giản. Các thách thức cốt lõi: 1. Độ trễ cao (vài giây): Bắt buộc dùng Streaming SSE để người dùng thấy token đầu tiên sau vài trăm mili-giây. 2. Chi phí biến đổi: Prompt caching và semantic caching giúp tiết kiệm tới 80% chi phí gọi model. 3. Độ bất định (Non-deterministic): Agent có thể rơi vào vòng lặp vô tận nếu không có step limit và circuit breaker chặt chẽ.

### Danh mục trọng tâm
- [ ] Kiến trúc RAG: ingest, chunk, embedding, vector store, rerank, cache câu trả lời
- [ ] Gọi LLM ở quy mô lớn: streaming tới giao diện, timeout, retry, rate limit của nhà cung cấp, fallback model
- [ ] Chi phí và độ trễ: prompt caching, batch, chọn model theo việc
- [ ] Agent: vòng lặp tool, hàng đợi việc, giới hạn bước, lưu trạng thái
- [ ] Đánh giá và giám sát: bộ eval, log prompt/kết quả, phát hiện lỗi chất lượng

### Ví dụ thực tế: Pipeline Sinh Kịch bản AI trong YouTube Studio

Trong YouTube Studio của Personal Workspace (`src/modules/studio/script-job.ts`): Hệ thống gửi yêu cầu viết kịch bản kèm nhân vật và bối cảnh từ Library. Sử dụng JSON Schema Mode để bắt buộc AI trả về cấu trúc phân cảnh JSON hợp lệ. Nếu model trả JSON hỏng hoặc bị rate limit (429), worker kích hoạt fallback retry và ghi nhận log lỗi chi tiết.

### Điểm cốt lõi
- Prompt Caching là bước nhảy vọt về mặt chi phí và tốc độ đối với các ứng dụng RAG có context tài liệu lớn.
- AI Agent phải chạy trong môi trường cô lập (Sandbox), không bao giờ cấp quyền truy cập trực tiếp vào database production hoặc hạ tầng máy chủ.

### Cạm bẫy & Đánh đổi
- Để người dùng spam request tạo prompt dài không có rate limit hoặc budget limit dẫn đến hóa đơn API nhảy vọt hàng nghìn USD chỉ sau một đêm.

## Thiết kế Sản Phẩm AI & Dự Toán Chi Phí

> **Thời lượng:** 4 giờ

Bản thiết kế gồm sơ đồ luồng streaming, cơ chế xử lý lỗi khi provider bị quá tải, giải pháp semantic cache cho câu hỏi trùng và bảng tính chi phí dự kiến hàng tháng theo số lượng active users.

### Điểm cốt lõi
- Thiết kế AI phải đi kèm ngân sách và cơ chế kiểm soát chi phí tự động.

## Thực hành

### Sản phẩm bàn giao: Bản thiết kế sản phẩm AI kèm bảng dự toán chi phí vận hành hàng tháng
Kiến trúc hệ thống RAG / Agent AI hoàn chỉnh có giải pháp bảo vệ ngân sách và độ trễ.

## Kiểm tra tự đánh giá

1. Vẽ sơ đồ luồng dữ liệu của một RAG Pipeline hoàn chỉnh: từ lúc người dùng đặt câu hỏi đến khi nhận được câu trả lời có trích dẫn nguồn.
2. Khi nhà cung cấp LLM chính (OpenAI) bị sự cố sập toàn cầu, cơ chế Fallback sang nhà cung cấp phụ (Anthropic/Google) cần xử lý chuyển đổi prompt định dạng ra sao?

## Tài liệu tham khảo
- Nguồn: system-design-study-plan.md (## Phần 9: System design cho ứng dụng AI (tuần 16–17))
- Nguồn: system-design-study-plan.md (## Phần 9: System design cho ứng dụng AI (tuần 16–17) - Việc cần xong)
