# Lesson 15: Event-Driven Architecture

In this lesson, we explore event-driven architecture, event buses, message queues, and sagas.

## 1. Lý thuyết tổng quan

Tổng quan về Event-Driven Architecture và Message Brokers.

## 2. Kiến trúc chi tiết

Các mô hình Pub/Sub, Event Stream và Saga Pattern.

## 3. Luồng dữ liệu

Phân tích cách event di chuyển giữa các microservices.

## 4. Code mẫu: Event Bus

```typescript
// Implement event bus
export class SimpleEventBus {
  ## not a heading inside code block
  emit(event: string) {
    console.log("Emitting:", event);
  }
}
```

## 5. Phân tích hiệu năng

Throughput, latency và backpressure handling.

## 6. Mẫu thiết kế liên quan

CQRS kết hợp Event Sourcing.

# PHỤ LỤC D: Ghi chú kiến trúc hệ thống

Phụ lục này nằm trong nội dung của mục 6, không làm tách thêm section mới.

## 7. Bài thực hành: Xây dựng Saga Orchestrator

Thực hành cài đặt Orchestration Saga với rollback compensation.

## 8. Từ vựng chuyên ngành

- Idempotency
- At-least-once delivery

## 9. Câu hỏi phỏng vấn

Cách xử lý split-brain và out-of-order events.

## 10. Kiểm tra tự đánh giá

10 câu hỏi trắc nghiệm kiểm tra kiến thức kiến trúc.

## 11. Tình huống thực tế

Phân tích sự cố mất tin nhắn tại hệ thống thanh toán.

## 12. Tài liệu tham khảo

- Enterprise Integration Patterns
- Designing Data-Intensive Applications

## 13. Tóm tắt bài học

Các điểm chính cần nhớ khi thiết kế hệ thống hướng sự kiện.

## 14. Bài tập về nhà

Thiết kế kiến trúc cho sàn giao dịch thương mại điện tử.
