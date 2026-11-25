# Phần 2: Yêu cầu, ước lượng và đánh đổi

Tách bạch yêu cầu chức năng và phi chức năng, ước lượng tài nguyên back-of-the-envelope và định nghĩa SLA/SLO.

> **Thời gian:** Tuần 3

## Mục tiêu

- Biết cách tách yêu cầu chức năng (FR) và phi chức năng (NFR) trước khi vẽ bất kỳ thành phần nào.
- Nằm lòng các con số độ trễ vật lý: L1 cache (0.5ns), RAM (100ns), SSD (100μs), Datacenter round-trip (0.5ms), Vòng quanh trái đất (150ms).
- Công thức tính QPS đọc/ghi, dung lượng lưu trữ 5 năm, băng thông mạng và chi phí sơ bộ.
- Hiểu sâu về SLA/SLO/SLI, Error Budget và phân bố độ trễ p50/p95/p99.
- Xây dựng bảng ước lượng tài nguyên chi tiết cho ứng dụng quy mô 10 triệu active users.
- Viết tài liệu SLO chuẩn cho 2 luồng cốt lõi của Personal Workspace.

## Yêu cầu Phi chức năng, Con số Độ trễ & SLO / SLA

> **Thời lượng:** 3 giờ

Không có hệ thống nào vừa 'siêu nhanh, luôn sẵn sàng tuyệt đối, dữ liệu nhất quán 100% mà chi phí lại rẻ'. Thiết kế hệ thống là nghệ thuật quản lý sự đánh đổi. Ta phải lượng hóa yêu cầu bằng con số: Đọc 10.000 QPS, Ghi 500 QPS, lưu trữ 2TB/năm. Từ đó tính ra cần bao nhiêu server, dung lượng RAM cho cache và băng thông mạng.

### Sơ đồ Quy trình Ước lượng Back-of-the-Envelope

*Từ quy mô người dùng (DAU/MAU) suy ra QPS, Băng thông, Dung lượng đĩa và RAM Cache*

```mermaid
flowchart LR
  step1["DAU & Tần suất sử dụng (Traffic Input)"]
  step2["QPS Đọc & Ghi (Trung bình & Peak) (QPS Calculator)"]
  step3["Băng thông Mạng Ingress & Egress (Network Bandwidth)"]
  step4["Dung lượng Lưu trữ 5 năm (Disk Storage)"]
  step5["Dung lượng RAM cho Cache (Pareto) (Redis Memory)"]
  step1 --> step2 --> step3 --> step4 --> step5
```

**Chi tiết các bước:**
- **Bước 1: DAU & Tần suất sử dụng** (Traffic Input): Ví dụ: 10M MAU -> ~2M DAU. Mỗi người dùng thực hiện trung bình 20 lượt xem (đọc) và 5 thao tác tạo mới (ghi)/ngày.
- **Bước 2: QPS Đọc & Ghi (Trung bình & Peak)** (QPS Calculator): QPS đọc trung bình = (2M * 20)/86.400s ≈ 463 QPS. Peak QPS (hệ số x3) = ~1.390 QPS. QPS ghi trung bình ≈ 116 QPS.
- **Bước 3: Băng thông Mạng Ingress & Egress** (Network Bandwidth): Payload trung bình 2KB -> Băng thông Ingress = 463 * 2KB ≈ 926 KB/s (~1 MB/s). Egress tải ảnh/video tính riêng.
- **Bước 4: Dung lượng Lưu trữ 5 năm** (Disk Storage): Ghi 116 req/s * 1KB * 86.400s ≈ 10 GB/ngày -> 5 năm = ~18.25 TB (thêm 20% cho index + replication x3 = ~65 TB).
- **Bước 5: Dung lượng RAM cho Cache (Pareto)** (Redis Memory): Quy tắc 80/20: 20% dữ liệu nóng tạo ra 80% lưu lượng -> Cần lưu 20% lượng đọc ngày trong RAM Redis (khoảng 8–16 GB RAM).

### Danh mục trọng tâm
- [ ] Tách yêu cầu chức năng và phi chức năng trước khi vẽ
- [ ] Các con số độ trễ cần nhớ (RAM, SSD, mạng trong datacenter, giữa các vùng); ghi nguồn khi chép
- [ ] Ước lượng QPS đọc/ghi, dung lượng lưu trữ, băng thông từ số người dùng
- [ ] Availability (số 9), SLA/SLO/SLI, error budget; latency p50/p95/p99
- [ ] Ước lượng chi phí hạ tầng ở mức thô
- [ ] Cách trình bày đánh đổi: phương án, tiêu chí, lựa chọn, cái giá phải trả

### Ví dụ thực tế: SLO trong Personal Workspace

Với Personal Workspace: Luồng đăng nhập yêu cầu SLO availability 99.9%, p95 latency < 300ms. Luồng mở danh sách Tasks yêu cầu availability 99.95%, p95 latency < 150ms. Khi database bị khóa hoặc query chậm vượt quá p95, Error Budget bị hao hụt và cảnh báo phải kích hoạt.

### Điểm cốt lõi
- Độ trễ trung bình (p50) che giấu trải nghiệm tồi tệ của khách hàng; Senior Engineer luôn nhìn vào p95 và p99.
- Sai số 1 bậc (order of magnitude) trong ước lượng dung lượng sẽ dẫn đến chọn sai kiến trúc (ví dụ: dùng Redis lưu dữ liệu 50TB thay vì S3).

### Cạm bẫy & Đánh đổi
- Cố gắng đạt 99.999% availability cho một hệ thống nội bộ chỉ phục vụ giờ hành chính, gây lãng phí ngân sách khổng lồ.

## Bảng ước lượng 10M MAU & SLO Personal Workspace

> **Thời lượng:** 3 giờ

Lập bảng tính chi tiết: QPS đọc, QPS ghi, Băng thông Ingress/Egress, Dung lượng lưu trữ 5 năm (kèm hệ số dự phòng 20% index + replication x3) và chi phí cloud ước tính.

### Điểm cốt lõi
- Mọi con số trong bài phỏng vấn System Design phải được tính toán từ các giả định rõ ràng, không được đoán mò ngẫu hứng.

## Từ vựng kỹ thuật

| Thuật ngữ | Tiếng Việt | Định nghĩa |
|---|---|---|
| **SLA, SLO, SLI & Error Budget** | Cam kết, Mục tiêu, Chỉ số độ tin cậy và Ngân sách lỗi | SLI là chỉ số đo lường thực tế (ví dụ: tỷ lệ request thành công); SLO là mục tiêu nội bộ nhóm kỹ thuật hướng tới (ví dụ: 99.9% request dưới 200ms); SLA là cam kết pháp lý với khách hàng kèm mức đền bù; Error Budget là khoảng lỗi cho phép (100% - SLO) được dùng để đánh đổi cho tốc độ phát hành tính năng mới. |

## Code mẫu

### Hàm tính toán nhanh tài nguyên hệ thống (TypeScript Back-of-Envelope)

*Công thức tự động hóa tính QPS, Băng thông và Dung lượng đĩa 5 năm*

```typescript
export function estimateSystemScale(params: {
  dau: number
  readsPerDay: number
  writesPerDay: number
  readPayloadKb: number
  writePayloadKb: number
}) {
  const SECONDS_PER_DAY = 86400
  const avgReadQps = Math.round((params.dau * params.readsPerDay) / SECONDS_PER_DAY)
  const peakReadQps = avgReadQps * 3 // Hệ số cao điểm x3
  const avgWriteQps = Math.round((params.dau * params.writesPerDay) / SECONDS_PER_DAY)

  const ingressMbPerSec = (avgReadQps * params.readPayloadKb) / 1024
  const dailyStorageGb = (params.dau * params.writesPerDay * params.writePayloadKb) / (1024 * 1024)
  const fiveYearStorageTb = (dailyStorageGb * 365 * 5) / 1024

  return {
    avgReadQps,
    peakReadQps,
    avgWriteQps,
    ingressMbPerSec: ingressMbPerSec.toFixed(2) + " MB/s",
    dailyStorageGb: dailyStorageGb.toFixed(2) + " GB/ngày",
    fiveYearStorageTb: fiveYearStorageTb.toFixed(2) + " TB (chưa tính replication)",
    recommendedRedisRamGb: (dailyStorageGb * 0.2).toFixed(1) + " GB",
  }
}

// Chạy thử với 2 triệu active users mỗi ngày
console.log(estimateSystemScale({
  dau: 2_000_000,
  readsPerDay: 20,
  writesPerDay: 5,
  readPayloadKb: 2,
  writePayloadKb: 1
}))
```

Sử dụng hàm này để kiểm tra chéo các giả định trong các bài toán System Design quy mô lớn.

## Thực hành

### Sản phẩm bàn giao: Bảng ước lượng tài nguyên và tài liệu SLO
Bảng tính chi tiết có trích dẫn nguồn số liệu hoặc đánh dấu rõ ràng các giả định ước tính.

## Kiểm tra tự đánh giá

1. Hệ thống có 10 triệu người dùng hoạt động hàng tháng (MAU), trung bình mỗi người tạo 5 thao tác/ngày. Hãy tính QPS trung bình và Peak QPS (hệ số x3).
2. Nếu người dùng tải lên ảnh trung bình 2MB, băng thông mạng hàng tháng là bao nhiêu GB?

## Tài liệu tham khảo
- Nguồn: system-design-study-plan.md (## Phần 2: Yêu cầu, ước lượng và đánh đổi (tuần 3))
- Nguồn: system-design-study-plan.md (## Phần 2: Yêu cầu, ước lượng và đánh đổi (tuần 3) - Việc cần xong)
