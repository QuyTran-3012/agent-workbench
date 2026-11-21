"use client";

import * as React from "react";
import Link from "next/link";
import { useDemo } from "@/lib/demo-provider";
import { Banner } from "@/components/ui/banner";
import { EmptyState } from "@/components/ui/empty-state";
import { ProgressTimeline } from "@/components/progress/progress-timeline";

export default function AdminProjectsPage() {
  const { state } = useDemo();
  const progressList = state.progress;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-text-primary sm:text-3xl">
          Giám sát tiến độ công trình
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-text-secondary max-w-2xl">
          Danh sách tiến độ các công trình đang thực hiện trong mạng lưới. Xem các mốc thi công đã được cập nhật và kiểm tra hiển thị trên trang công khai.
        </p>
      </div>

      {/* Required note: Demo chưa có quy trình xuất bản thật */}
      <Banner tone="info">
        <p className="font-medium text-sm">
          <strong>Ghi chú:</strong> Demo chưa có quy trình xuất bản thật. Các mốc tiến độ dưới đây ở trạng thái chỉ-xem dành cho quản trị viên theo dõi; khách hàng và công chúng không có quyền can thiệp hay nghiệm thu mốc.
        </p>
      </Banner>

      {progressList.length === 0 ? (
        <EmptyState
          title="Chưa có tiến độ công trình nào"
          description="Hiện chưa có dữ liệu tiến độ trong hệ thống."
        />
      ) : (
        <div className="space-y-8">
          {progressList.map((item) => {
            const contractor = state.contractors.find(
              (c) => c.id === item.contractorId
            );

            return (
              <section
                key={item.publicId}
                className="rounded-card border border-border-subtle bg-surface-default p-5 sm:p-6 shadow-xs space-y-5"
                aria-labelledby={`project-heading-${item.publicId}`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-border-subtle pb-4">
                  <div>
                    <span className="text-xs font-medium text-text-secondary">
                      Nhà thầu:{" "}
                      <strong className="text-text-primary">
                        {contractor?.name || item.contractorId}
                      </strong>
                    </span>
                    <h2
                      id={`project-heading-${item.publicId}`}
                      className="mt-1 text-lg font-bold text-text-primary"
                    >
                      {item.projectName}
                    </h2>
                    <span className="text-xs text-text-secondary">
                      Mã công khai: <code>{item.publicId}</code>
                    </span>
                  </div>

                  {/* Link to public page */}
                  <div>
                    <Link
                      href={`/progress/${item.publicId}`}
                      className="inline-flex min-h-[44px] items-center justify-center rounded-control border border-border-control bg-surface-default px-4 py-2 text-sm font-medium text-text-primary transition-colors hover:bg-surface-page hover:border-action-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-focus-ring focus-visible:ring-offset-2"
                    >
                      Xem trang công khai &rarr;
                    </Link>
                  </div>
                </div>

                {/* Read-only milestones */}
                <div>
                  <h3 className="text-sm font-semibold text-text-primary mb-3">
                    Các mốc thi công (Chỉ-xem)
                  </h3>
                  <ProgressTimeline milestones={item.milestones} />
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
