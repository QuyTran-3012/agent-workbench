"use client";

import * as React from "react";
import Link from "next/link";
import { useDemo } from "@/lib/demo-provider";
import { Badge } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";

export default function ContractorProfilePage() {
  const { account, state } = useDemo();
  const contractor = state.contractors.find(
    (c) => c.id === account?.contractorId
  );

  if (!contractor) {
    return null;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-text-primary sm:text-3xl">
            Hồ sơ nhà thầu
          </h1>
          <p className="text-sm text-text-secondary mt-1">
            Thông tin đơn vị thi công đã được Ban quản trị phê duyệt.
          </p>
        </div>

        <Link
          href={`/contractors/${contractor.id}`}
          className="inline-flex min-h-[44px] items-center justify-center rounded-control border border-border-control bg-surface-default px-4 py-2 text-sm font-medium text-text-primary transition-colors hover:bg-surface-page focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-focus-ring focus-visible:ring-offset-2 shrink-0"
        >
          Xem trang công khai &rarr;
        </Link>
      </div>

      <Banner tone="neutral" title="Chế độ chỉ xem">
        Hồ sơ nhà thầu được kiểm duyệt và cố định trong bản demo. Tính năng chỉnh
        sửa thông tin hồ sơ tạm thời chưa mở trong phiên bản này.
      </Banner>

      <div className="space-y-6 rounded-card border border-border-subtle bg-surface-default p-5 shadow-xs sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle pb-4">
          <div>
            <h2 className="text-xl font-bold text-text-primary">
              {contractor.name}
            </h2>
            <p className="text-xs text-text-secondary mt-0.5">
              Mã nhà thầu: <span className="font-mono">{contractor.id}</span>
            </p>
          </div>

          <Badge tone="success">Nhà thầu được Admin duyệt</Badge>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <div className="space-y-1.5">
            <span className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
              Khu vực hoạt động
            </span>
            <p className="text-base font-medium text-text-primary">
              {contractor.area}
            </p>
          </div>

          <div className="space-y-1.5">
            <span className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
              Trạng thái kiểm duyệt
            </span>
            <div>
              <span className="inline-flex items-center text-sm font-medium text-status-success-text">
                Đã phê duyệt chính thức
              </span>
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
              Số điện thoại liên hệ
            </span>
            <p className="text-base font-medium text-text-primary">
              <a
                href={`tel:${contractor.phone}`}
                className="hover:text-action-primary hover:underline"
              >
                {contractor.phone}
              </a>
            </p>
          </div>

          <div className="space-y-1.5">
            <span className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
              Kênh liên hệ Zalo
            </span>
            <p className="text-base font-medium text-text-primary">
              <a
                href={contractor.zaloUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-action-primary hover:text-action-primary-hover hover:underline"
              >
                {contractor.zaloUrl}
              </a>
            </p>
          </div>
        </div>

        <div className="space-y-2 border-t border-border-subtle pt-4">
          <span className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
            Dịch vụ thi công
          </span>
          <div className="flex flex-wrap gap-2">
            {contractor.services.map((service) => (
              <span
                key={service}
                className="inline-flex items-center rounded-control bg-status-neutral-bg px-3 py-1 text-xs font-medium text-status-neutral-text border border-border-subtle"
              >
                {service}
              </span>
            ))}
          </div>
        </div>

        <div className="space-y-2 border-t border-border-subtle pt-4">
          <span className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
            Giới thiệu năng lực
          </span>
          <p className="text-sm leading-relaxed text-text-primary">
            {contractor.summary}
          </p>
        </div>
      </div>
    </div>
  );
}
