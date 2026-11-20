import type { DemoAccount, DemoState } from "../lib/types";

export const ACCOUNTS: DemoAccount[] = [
  { id: "cus-lan", role: "customer", name: "Nguyễn Thị Lan" },
  { id: "cus-minh", role: "customer", name: "Trần Văn Minh" },
  {
    id: "acc-hoa",
    role: "contractor",
    name: "Lê Văn Hòa",
    contractorId: "ct-hoa",
  },
  {
    id: "acc-nam",
    role: "contractor",
    name: "Phạm Thành Nam",
    contractorId: "ct-nam",
  },
  {
    id: "acc-moi",
    role: "contractor",
    name: "Võ Văn Mới",
    contractorId: "ct-moi",
  },
  { id: "acc-admin", role: "admin", name: "Quản trị viên" },
];

export function createSeedState(): DemoState {
  return {
    version: 1,
    contractors: [
      {
        id: "ct-hoa",
        name: "Nhà Thầu Lê Văn Hòa",
        area: "Cần Thơ",
        services: ["Xây nhà trọn gói", "Sửa chữa nhà"],
        phone: "0900 000 001",
        zaloUrl: "https://zalo.me/0900000001",
        summary:
          "Chuyên nhận xây dựng nhà ở dân dụng trọn gói tại Cần Thơ, bảo hành kết cấu dài hạn.",
        approval: "approved",
      },
      {
        id: "ct-nam",
        name: "Xây Dựng Nam Thành",
        area: "Vĩnh Long",
        services: ["Thi công phần thô", "Hoàn thiện nội thất"],
        phone: "0900 000 002",
        zaloUrl: "https://zalo.me/0900000002",
        summary:
          "Đội thợ giàu kinh nghiệm thi công phần thô và hoàn thiện nội thất bền đẹp tại Vĩnh Long.",
        approval: "approved",
      },
      {
        id: "ct-tam",
        name: "Cơ Sở Xây Dựng Thành Tâm",
        area: "Cà Mau",
        services: ["Xây nhà phố", "Cải tạo biệt thự"],
        phone: "0900 000 003",
        zaloUrl: "https://zalo.me/0900000003",
        summary:
          "Uy tín và chất lượng trong xây dựng nhà phố và cải tạo biệt thự vùng bán đảo Cà Mau.",
        approval: "approved",
      },
      {
        id: "ct-moi",
        name: "Nhà Thầu Trẻ Đồng Tháp",
        area: "Đồng Tháp",
        services: ["Xây nhà trọn gói", "Thi công sân vườn"],
        phone: "0900 000 004",
        zaloUrl: "https://zalo.me/0900000004",
        summary:
          "Hồ sơ đăng ký gia nhập mạng lưới Nhà Thầu Miền Tây, đang chờ duyệt từ quản trị viên.",
        approval: "pending",
      },
    ],
    posts: [
      {
        id: "p1",
        contractorId: "ct-hoa",
        title: "Hoàn thiện nhà phố 2 tầng hiện đại tại Ninh Kiều, Cần Thơ",
        detail:
          "Công trình xây mới diện tích 5x20m, kết cấu bê tông cốt thép, hoàn thiện nội thất cơ bản bàn giao đúng cam kết.",
        media: [
          {
            id: "m-p1-1",
            kind: "image",
            src: "/media/site-1.svg",
            alt: "Mặt tiền nhà phố Ninh Kiều",
          },
          {
            id: "m-p1-2",
            kind: "image",
            src: "/media/site-2.svg",
            alt: "Không gian phòng khách tầng trệt",
          },
          {
            id: "m-p1-3",
            kind: "image",
            src: "/media/site-3.svg",
            alt: "Khu vực bếp và giếng trời thoáng mát",
          },
          {
            id: "m-p1-4",
            kind: "video",
            src: "",
            poster: "/media/video-poster.svg",
            alt: "Video toàn cảnh hoàn thiện",
          },
        ],
        revision: 1,
        createdAt: "2026-11-10T09:00:00Z",
      },
      {
        id: "p2",
        contractorId: "ct-hoa",
        title: "Cải tạo nhà cấp 4 thành không gian mở tại Bình Thủy",
        detail:
          "Nâng nền chống ngập, thay mái tôn cách nhiệt và ốp lát gạch mới toàn bộ nền nhà.",
        media: [
          {
            id: "m-p2-1",
            kind: "image",
            src: "/media/site-2.svg",
            alt: "Công tác lát gạch phòng khách",
          },
          {
            id: "m-p2-2",
            kind: "image",
            src: "/media/site-4.svg",
            alt: "Sân trước sau khi cải tạo",
          },
        ],
        revision: 1,
        createdAt: "2026-11-12T14:30:00Z",
      },
      {
        id: "p3",
        contractorId: "ct-nam",
        title: "Thi công trọn gói nhà vườn mái Thái tại Long Hồ, Vĩnh Long",
        detail:
          "Công trình nhà vườn 1 tầng mái Thái diện tích sàn 150m2, móng bè chắc chắn trên nền đất vườn.",
        media: [
          {
            id: "m-p3-1",
            kind: "image",
            src: "/media/site-1.svg",
            alt: "Khung cảnh nhà vườn hoàn thiện",
          },
          {
            id: "m-p3-2",
            kind: "image",
            src: "/media/site-3.svg",
            alt: "Chi tiết vì kèo mái Thái",
          },
          {
            id: "m-p3-3",
            kind: "image",
            src: "/media/site-2.svg",
            alt: "Phòng ngủ view vườn cây",
          },
          {
            id: "m-p3-4",
            kind: "image",
            src: "/media/site-4.svg",
            alt: "Lối đi quanh nhà ốp đá",
          },
        ],
        revision: 1,
        createdAt: "2026-11-14T10:15:00Z",
      },
      {
        id: "p4",
        contractorId: "ct-nam",
        title: "Xây thô biệt thự phố 3 tầng tại Bình Minh",
        detail:
          "Hoàn thành đổ bê tông sàn mái, xây tường bao 20cm cách nhiệt và hệ thống cấp thoát nước ngầm.",
        media: [
          {
            id: "m-p4-1",
            kind: "image",
            src: "/media/site-3.svg",
            alt: "Kết cấu sàn tầng 3",
          },
          {
            id: "m-p4-2",
            kind: "image",
            src: "/media/site-4.svg",
            alt: "Tường bao xây gạch đặc",
          },
          {
            id: "m-p4-3",
            kind: "video",
            src: "",
            poster: "/media/video-poster.svg",
            alt: "Video kiểm tra độ sụt bê tông",
          },
        ],
        revision: 1,
        createdAt: "2026-11-15T16:00:00Z",
      },
      {
        id: "p5",
        contractorId: "ct-tam",
        title: "Nhà phố tân cổ điển 1 trệt 2 lầu tại Đầm Dơi, Cà Mau (Cập nhật)",
        detail:
          "Công trình hoàn thiện kiến trúc tân cổ điển sang trọng, nền móng xử lý cọc cừ tràm kết hợp bê tông cốt thép.",
        media: [
          {
            id: "m-p5-1",
            kind: "image",
            src: "/media/site-1.svg",
            alt: "Mặt tiền tân cổ điển",
          },
          {
            id: "m-p5-2",
            kind: "image",
            src: "/media/site-2.svg",
            alt: "Phòng khách phào chỉ thạch cao",
          },
          {
            id: "m-p5-3",
            kind: "image",
            src: "/media/site-4.svg",
            alt: "Cầu thang tay vịn gỗ căm xe",
          },
        ],
        revision: 2,
        createdAt: "2026-11-16T11:00:00Z",
      },
      {
        id: "p6",
        contractorId: "ct-tam",
        title: "Cải tạo biệt thự vườn ven sông tại Năm Căn",
        detail:
          "Gia cố bờ kè chống sạt lở, mở rộng hành lang nghỉ ngơi ven sông và sơn lại toàn bộ ngoại thất.",
        media: [
          {
            id: "m-p6-1",
            kind: "image",
            src: "/media/site-1.svg",
            alt: "Bờ kè bê tông kiên cố",
          },
          {
            id: "m-p6-2",
            kind: "image",
            src: "/media/site-3.svg",
            alt: "Hành lang ngắm cảnh ven sông",
          },
        ],
        revision: 1,
        createdAt: "2026-11-17T08:45:00Z",
      },
    ],
    comments: [
      {
        id: "c1",
        postId: "p1",
        author: "Khách xem nhà",
        text: "Công trình hoàn thiện rất đẹp và chỉn chu, đường nét phào chỉ sắc sảo.",
        media: [
          {
            id: "m-c1",
            kind: "image",
            src: "/media/site-1.svg",
            alt: "Ảnh chi tiết góc phòng khách",
          },
        ],
        createdAt: "2026-11-18T08:30:00Z",
      },
      {
        id: "c2",
        postId: "p1",
        author: "Người quan tâm",
        text: "Khu vực sân trước thoáng mát, thợ làm kỹ càng và dọn dẹp sạch sẽ.",
        media: [
          {
            id: "m-c2",
            kind: "image",
            src: "/media/site-2.svg",
            alt: "Ảnh sân trước lát gạch",
          },
        ],
        createdAt: "2026-11-18T09:15:00Z",
      },
      {
        id: "c3",
        postId: "p3",
        author: "Chủ nhà lân cận",
        text: "Thi công gọn gàng, vật tư sắp xếp trật tự không gây cản trở giao thông ngõ xóm.",
        media: [],
        createdAt: "2026-11-19T10:00:00Z",
      },
    ],
    verifications: [
      {
        id: "v1",
        postId: "p1",
        revision: 1,
        customerId: "cus-lan",
        status: "confirmed",
      },
      {
        id: "v2",
        postId: "p2",
        revision: 1,
        customerId: "cus-minh",
        status: "pending",
      },
      {
        id: "v3",
        postId: "p4",
        revision: 1,
        customerId: "cus-lan",
        status: "declined",
      },
      {
        id: "v4",
        postId: "p5",
        revision: 1,
        customerId: "cus-minh",
        status: "confirmed",
      },
    ],
    progress: [
      {
        publicId: "prg-01",
        projectName: "Nhà phố gia đình anh An",
        contractorId: "ct-hoa",
        milestones: [
          {
            id: "m1",
            label: "Khởi công & ép cọc",
            date: "2026-10-01",
            done: true,
            note: "Hoàn thành ép cọc bê tông đúng tiến độ và an toàn.",
          },
          {
            id: "m2",
            label: "Đổ bê tông sàn tầng 1",
            date: "2026-10-20",
            done: true,
            note: "Nghiệm thu cốp pha và cốt thép sàn đạt chuẩn.",
          },
          {
            id: "m3",
            label: "Xây tường & ngăn phòng",
            date: "2026-11-10",
            done: true,
            note: "Đang bảo dưỡng tường xây và đi đường ống kỹ thuật.",
          },
          {
            id: "m4",
            label: "Hoàn thiện sơn nước & nội thất",
            date: "2026-12-05",
            done: false,
            note: "Dự kiến bàn giao nhà trước Tết nguyên đán.",
          },
        ],
      },
      {
        publicId: "prg-02",
        projectName: "Biệt thự vườn chị Bình",
        contractorId: "ct-nam",
        milestones: [
          {
            id: "m5",
            label: "Thi công móng bè",
            date: "2026-09-15",
            done: true,
            note: "Đổ bê tông móng thành công, lấy mẫu nén đạt mác.",
          },
          {
            id: "m6",
            label: "Đổ mái tầng trệt",
            date: "2026-10-10",
            done: true,
            note: "Bảo dưỡng bê tông mái liên tục 7 ngày.",
          },
          {
            id: "m7",
            label: "Lắp đặt hệ thống điện nước",
            date: "2026-11-01",
            done: true,
            note: "Đi ống ngầm âm tường và thử áp lực nước.",
          },
          {
            id: "m8",
            label: "Lát gạch nền & ốp tường",
            date: "2026-11-25",
            done: false,
            note: "Chuẩn bị tập kết gạch men và keo dán gạch.",
          },
        ],
      },
    ],
    demands: [
      {
        id: "d1",
        title: "Nhu cầu xây nhà cấp 4 mái Thái",
        area: "Cần Thơ",
        status: "new",
      },
      {
        id: "d2",
        title: "Cải tạo nhà phố 2 tầng",
        area: "Vĩnh Long",
        status: "quoted",
        assignedContractorId: "ct-nam",
        quoteTotal: 850000000,
      },
    ],
    favoritesByAccount: {
      "cus-lan": ["ct-hoa"],
    },
  };
}
