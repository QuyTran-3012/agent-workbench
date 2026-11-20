"use client";

import * as React from "react";
import { DemandTable } from "@/components/admin/demand-table";

export default function AdminRequestsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-text-primary sm:text-3xl">
          Nhu cầu & Báo giá nội bộ
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-text-secondary max-w-2xl">
          Theo dõi nhu cầu xây dựng tiếp nhận và tổng giá trị báo giá được phân phối cho nhà thầu. Đây là dữ liệu nội bộ, không hiển thị và không có bất kỳ nút hành động nào cho khách hàng.
        </p>
      </div>

      <DemandTable />
    </div>
  );
}
