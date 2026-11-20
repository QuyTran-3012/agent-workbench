"use client";

import * as React from "react";
import Link from "next/link";
import { useDemo } from "@/lib/demo-provider";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";

export default function ProgressListPage() {
  const { state, ready } = useDemo();

  if (!ready) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-64 rounded-control" />
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
          <Skeleton className="h-44 w-full rounded-card" />
          <Skeleton className="h-44 w-full rounded-card" />
        </div>
      </div>
    );
  }

  const progressList = state.progress;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-text-primary sm:text-3xl">
          Tiến độ công trình công khai
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-text-secondary max-w-2xl">
          Theo dõi tiến độ thi công thực tế các công trình được nhà thầu công khai. Dữ liệu mốc thi công chỉ mang tính chất tham khảo trực quan, không hiển thị giá thành hay địa chỉ riêng.
        </p>
      </div>

      {progressList.length === 0 ? (
        <EmptyState
          title="Chưa có tiến độ công trình nào"
          description="Hiện chưa có công trình nào được công khai tiến độ trên hệ thống."
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
          {progressList.map((item) => {
            const contractor = state.contractors.find(
              (c) => c.id === item.contractorId
            );
            const completedCount = item.milestones.filter((m) => m.done).length;
            const totalCount = item.milestones.length;
            const percent = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

            return (
              <article
                key={item.publicId}
                className="group flex flex-col justify-between rounded-card border border-border-subtle bg-surface-default p-6 shadow-xs transition-colors hover:border-action-primary"
              >
                <div>
                  <span className="text-xs font-medium text-text-secondary">
                    Nhà thầu: <strong className="text-text-primary">{contractor?.name || "Nhà thầu"}</strong>
                  </span>

                  <h2 className="mt-2 text-lg font-semibold text-text-primary group-hover:text-action-primary transition-colors">
                    <Link
                      href={`/progress/${item.publicId}`}
                      className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-focus-ring rounded-control"
                    >
                      {item.projectName}
                    </Link>
                  </h2>

                  <div className="mt-4 space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-medium text-text-secondary">
                      <span>Tiến độ hoàn thành</span>
                      <span className="text-action-primary font-semibold">
                        {completedCount}/{totalCount} mốc ({percent}%)
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-status-neutral-bg">
                      <div
                        className="h-full bg-action-primary transition-all duration-300"
                        style={{ width: `${percent}%` }}
                      />
                    </div>
                  </div>
                </div>

                <div className="mt-6 border-t border-border-subtle pt-4 flex justify-end">
                  <Link
                    href={`/progress/${item.publicId}`}
                    className="inline-flex min-h-[44px] items-center text-sm font-medium text-action-primary hover:text-action-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-focus-ring rounded-control px-2"
                  >
                    Xem tiến độ chi tiết →
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
