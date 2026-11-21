"use client";

import * as React from "react";
import Link from "next/link";
import { useDemo } from "@/lib/demo-provider";
import { setContractorApproval } from "@/lib/actions";
import type { ApprovalStatus, Contractor } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Banner } from "@/components/ui/banner";

function ApprovalBadge({ status }: { status: ApprovalStatus }) {
  if (status === "approved") {
    return <Badge tone="info">Nhà thầu được Admin duyệt</Badge>;
  }
  if (status === "pending") {
    return <Badge tone="warning">Chờ Admin duyệt</Badge>;
  }
  return <Badge tone="danger">Đình chỉ hoạt động</Badge>;
}

export function ContractorDecisionTable() {
  const { state, update } = useDemo();
  const [feedback, setFeedback] = React.useState<string | null>(null);

  const handleApproval = (contractor: Contractor, nextStatus: ApprovalStatus) => {
    update((prev) => setContractorApproval(prev, contractor.id, nextStatus));
    const actionLabel =
      nextStatus === "approved"
        ? contractor.approval === "suspended"
          ? "mở lại hoạt động"
          : "duyệt"
        : "đình chỉ";
    setFeedback(`Đã ${actionLabel} nhà thầu "${contractor.name}".`);
  };

  const contractors = state.contractors;

  return (
    <div className="space-y-4">
      {feedback && (
        <Banner tone="success" role="status" className="flex items-center justify-between">
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="ml-4 text-xs font-semibold underline cursor-pointer hover:opacity-80"
          >
            Đóng
          </button>
        </Banner>
      )}

      {/* Mobile view: Stacked Cards (< 768px) - prevents horizontal page scroll */}
      <div className="space-y-4 md:hidden">
        {contractors.map((c) => (
          <div
            key={c.id}
            className="rounded-card border border-border-subtle bg-surface-default p-4 shadow-xs space-y-3"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-text-primary">
                  <Link
                    href={`/contractors/${c.id}`}
                    className="hover:text-action-primary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-focus-ring rounded-control"
                  >
                    {c.name}
                  </Link>
                </h3>
                <p className="text-xs text-text-secondary mt-0.5">
                  Khu vực: <span className="font-medium text-text-primary">{c.area}</span>
                </p>
              </div>
              <ApprovalBadge status={c.approval} />
            </div>

            <div className="text-xs text-text-secondary space-y-1">
              <p>
                <span className="font-medium">Dịch vụ:</span> {c.services.join(", ")}
              </p>
              <p>
                <span className="font-medium">Điện thoại:</span> {c.phone}
              </p>
              {c.summary && <p className="line-clamp-2 text-text-secondary">{c.summary}</p>}
            </div>

            {/* Actions for this contractor */}
            <div className="border-t border-border-subtle pt-3 flex flex-wrap gap-2">
              {c.approval === "pending" && (
                <>
                  <Button
                    variant="primary"
                    onClick={() => handleApproval(c, "approved")}
                    aria-label={`Duyệt nhà thầu ${c.name} — cho phép đăng bài và hiển thị công khai`}
                    className="text-sm px-3 py-1.5 min-h-[44px]"
                  >
                    Duyệt
                  </Button>
                  <Button
                    variant="destructive"
                    onClick={() => handleApproval(c, "suspended")}
                    aria-label={`Đình chỉ nhà thầu ${c.name} — từ chối duyệt và tạm dừng hồ sơ`}
                    className="text-sm px-3 py-1.5 min-h-[44px]"
                  >
                    Đình chỉ
                  </Button>
                </>
              )}

              {c.approval === "approved" && (
                <Button
                  variant="destructive"
                  onClick={() => handleApproval(c, "suspended")}
                  aria-label={`Đình chỉ nhà thầu ${c.name} — ẩn khỏi danh sách công khai và chặn quản lý`}
                  className="text-sm px-3 py-1.5 min-h-[44px]"
                >
                  Đình chỉ
                </Button>
              )}

              {c.approval === "suspended" && (
                <Button
                  variant="primary"
                  onClick={() => handleApproval(c, "approved")}
                  aria-label={`Mở lại nhà thầu ${c.name} — khôi phục quyền hoạt động và hiển thị công khai`}
                  className="text-sm px-3 py-1.5 min-h-[44px]"
                >
                  Mở lại
                </Button>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Desktop view: Table (>= 768px) inside overflow-x-auto container */}
      <div className="hidden md:block overflow-x-auto rounded-card border border-border-subtle bg-surface-default shadow-xs">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border-subtle bg-surface-page text-xs font-semibold uppercase tracking-wider text-text-secondary">
            <tr>
              <th scope="col" className="px-5 py-3.5">
                Nhà thầu
              </th>
              <th scope="col" className="px-5 py-3.5">
                Khu vực
              </th>
              <th scope="col" className="px-5 py-3.5">
                Dịch vụ
              </th>
              <th scope="col" className="px-5 py-3.5">
                Trạng thái duyệt
              </th>
              <th scope="col" className="px-5 py-3.5 text-right">
                Thao tác
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border-subtle">
            {contractors.map((c) => (
              <tr key={c.id} className="transition-colors hover:bg-surface-page/50">
                <td className="px-5 py-4">
                  <div className="font-semibold text-text-primary">
                    <Link
                      href={`/contractors/${c.id}`}
                      className="hover:text-action-primary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-focus-ring rounded-control"
                    >
                      {c.name}
                    </Link>
                  </div>
                  <div className="text-xs text-text-secondary mt-0.5">
                    ĐT: {c.phone}
                  </div>
                </td>
                <td className="px-5 py-4 text-text-primary whitespace-nowrap">
                  {c.area}
                </td>
                <td className="px-5 py-4 text-text-secondary max-w-xs">
                  {c.services.join(", ")}
                </td>
                <td className="px-5 py-4 whitespace-nowrap">
                  <ApprovalBadge status={c.approval} />
                </td>
                <td className="px-5 py-4 text-right whitespace-nowrap">
                  <div className="inline-flex items-center justify-end gap-2">
                    {c.approval === "pending" && (
                      <>
                        <Button
                          variant="primary"
                          onClick={() => handleApproval(c, "approved")}
                          aria-label={`Duyệt nhà thầu ${c.name} — cho phép đăng bài và hiển thị công khai`}
                          className="text-xs px-3 py-1.5 min-h-[40px]"
                        >
                          Duyệt
                        </Button>
                        <Button
                          variant="destructive"
                          onClick={() => handleApproval(c, "suspended")}
                          aria-label={`Đình chỉ nhà thầu ${c.name} — từ chối duyệt và tạm dừng hồ sơ`}
                          className="text-xs px-3 py-1.5 min-h-[40px]"
                        >
                          Đình chỉ
                        </Button>
                      </>
                    )}

                    {c.approval === "approved" && (
                      <Button
                        variant="destructive"
                        onClick={() => handleApproval(c, "suspended")}
                        aria-label={`Đình chỉ nhà thầu ${c.name} — ẩn khỏi danh sách công khai và chặn quản lý`}
                        className="text-xs px-3 py-1.5 min-h-[40px]"
                      >
                        Đình chỉ
                      </Button>
                    )}

                    {c.approval === "suspended" && (
                      <Button
                        variant="primary"
                        onClick={() => handleApproval(c, "approved")}
                        aria-label={`Mở lại nhà thầu ${c.name} — khôi phục quyền hoạt động và hiển thị công khai`}
                        className="text-xs px-3 py-1.5 min-h-[40px]"
                      >
                        Mở lại
                      </Button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
