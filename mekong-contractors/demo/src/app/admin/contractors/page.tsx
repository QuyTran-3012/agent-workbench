"use client";

import * as React from "react";
import { ContractorDecisionTable } from "@/components/admin/contractor-decision-table";

export default function AdminContractorsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-text-primary sm:text-3xl">
          Quản lý xét duyệt nhà thầu
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-text-secondary max-w-2xl">
          Xét duyệt, đình chỉ hoặc mở lại quyền hoạt động cho từng nhà thầu trong mạng lưới Nhà Thầu Miền Tây. Thao tác có hiệu lực ngay lập tức trong phiên mô phỏng.
        </p>
      </div>

      <ContractorDecisionTable />
    </div>
  );
}
