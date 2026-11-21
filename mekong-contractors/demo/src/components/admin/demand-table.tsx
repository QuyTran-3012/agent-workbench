"use client";

import * as React from "react";
import { useDemo } from "@/lib/demo-provider";
import { Badge } from "@/components/ui/badge";

function DemandStatusBadge({ status }: { status: "new" | "assigned" | "quoted" }) {
  if (status === "quoted") {
    return <Badge tone="success">Đã có báo giá</Badge>;
  }
  if (status === "assigned") {
    return <Badge tone="info">Đã phân phối</Badge>;
  }
  return <Badge tone="neutral">Mới tiếp nhận</Badge>;
}

export function DemandTable() {
  const { state } = useDemo();
  const demands = state.demands;

  const moneyFormatter = React.useMemo(() => {
    return new Intl.NumberFormat("vi-VN", {
      style: "currency",
      currency: "VND",
    });
  }, []);

  return (
    <div className="space-y-4">
      {/* Header notice / badge */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-border-subtle bg-surface-default p-4 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-base font-semibold text-text-primary">
              Danh sách nhu cầu & Báo giá
            </h2>
            <Badge tone="neutral">Nội bộ — khách không thấy</Badge>
          </div>
          <p className="mt-1 text-xs text-text-secondary">
            Bảng chỉ-xem dành cho Admin quản lý nhu cầu tiếp nhận và báo giá nội bộ từ nhà thầu. Không có nút thao tác dành cho khách hàng.
          </p>
        </div>
      </div>

      {/* Mobile view: Stacked Cards (< 768px) - prevents horizontal page scroll */}
      <div className="space-y-4 md:hidden">
        {demands.map((demand) => {
          const contractor = state.contractors.find(
            (c) => c.id === demand.assignedContractorId
          );
          return (
            <div
              key={demand.id}
              className="rounded-card border border-border-subtle bg-surface-default p-4 shadow-xs space-y-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-sm font-bold text-text-primary">
                  {demand.title}
                </h3>
                <DemandStatusBadge status={demand.status} />
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs text-text-secondary pt-1">
                <div>
                  <span className="block text-text-secondary font-medium">Khu vực:</span>
                  <span className="text-text-primary">{demand.area}</span>
                </div>
                <div>
                  <span className="block text-text-secondary font-medium">Nhà thầu được giao:</span>
                  <span className="text-text-primary font-medium">
                    {contractor ? contractor.name : "Chưa giao"}
                  </span>
                </div>
              </div>

              <div className="border-t border-border-subtle pt-2 flex items-center justify-between text-xs">
                <span className="font-medium text-text-secondary">Tổng báo giá:</span>
                <span className="text-sm font-bold text-action-primary">
                  {demand.quoteTotal != null
                    ? moneyFormatter.format(demand.quoteTotal)
                    : "Chưa có"}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Desktop view: Table (>= 768px) inside scroll container */}
      <div className="hidden md:block overflow-x-auto rounded-card border border-border-subtle bg-surface-default shadow-xs">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border-subtle bg-surface-page text-xs font-semibold uppercase tracking-wider text-text-secondary">
            <tr>
              <th scope="col" className="px-5 py-3.5">
                Nhu cầu xây dựng
              </th>
              <th scope="col" className="px-5 py-3.5">
                Khu vực
              </th>
              <th scope="col" className="px-5 py-3.5">
                Trạng thái
              </th>
              <th scope="col" className="px-5 py-3.5">
                Nhà thầu được giao
              </th>
              <th scope="col" className="px-5 py-3.5 text-right">
                Tổng báo giá (VND)
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border-subtle">
            {demands.map((demand) => {
              const contractor = state.contractors.find(
                (c) => c.id === demand.assignedContractorId
              );
              return (
                <tr
                  key={demand.id}
                  className="transition-colors hover:bg-surface-page/50"
                >
                  <td className="px-5 py-4 font-medium text-text-primary">
                    {demand.title}
                  </td>
                  <td className="px-5 py-4 text-text-primary whitespace-nowrap">
                    {demand.area}
                  </td>
                  <td className="px-5 py-4 whitespace-nowrap">
                    <DemandStatusBadge status={demand.status} />
                  </td>
                  <td className="px-5 py-4 text-text-primary whitespace-nowrap">
                    {contractor ? (
                      <span className="font-medium">{contractor.name}</span>
                    ) : (
                      <span className="text-text-secondary italic">Chưa giao</span>
                    )}
                  </td>
                  <td className="px-5 py-4 text-right whitespace-nowrap font-semibold text-text-primary">
                    {demand.quoteTotal != null ? (
                      <span className="text-action-primary">
                        {moneyFormatter.format(demand.quoteTotal)}
                      </span>
                    ) : (
                      <span className="text-text-secondary font-normal italic">
                        Chưa có
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
