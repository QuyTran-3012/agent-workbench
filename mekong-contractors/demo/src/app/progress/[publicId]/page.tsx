"use client";

import * as React from "react";
import Link from "next/link";
import { useDemo } from "@/lib/demo-provider";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { ProgressTimeline } from "@/components/progress/progress-timeline";

export default function PublicProgressDetailPage({
  params,
}: {
  params: Promise<{ publicId: string }>;
}) {
  const { publicId } = React.use(params);
  const { state, ready } = useDemo();

  if (!ready) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-48 rounded-control" />
        <Skeleton className="h-32 w-full rounded-card" />
        <Skeleton className="h-64 w-full rounded-card" />
      </div>
    );
  }

  const progress = state.progress.find((p) => p.publicId === publicId);

  if (!progress) {
    return (
      <div className="py-8">
        <EmptyState
          title="Không tìm thấy tiến độ công trình"
          description="Tiến độ công trình bạn đang tìm kiếm không tồn tại hoặc đã ngừng công khai."
          action={
            <Link
              href="/progress"
              className="inline-flex min-h-[44px] items-center justify-center rounded-control bg-action-primary px-4 py-2 text-sm font-medium text-action-primary-text transition-colors hover:bg-action-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-focus-ring focus-visible:ring-offset-2"
            >
              Quay lại danh sách tiến độ
            </Link>
          }
        />
      </div>
    );
  }

  const contractor = state.contractors.find(
    (c) => c.id === progress.contractorId
  );

  return (
    <div className="space-y-8">
      {/* Back link */}
      <div>
        <Link
          href="/progress"
          className="inline-flex min-h-[44px] items-center text-sm font-medium text-action-primary hover:text-action-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-focus-ring rounded-control px-2"
        >
          ← Quay lại danh sách tiến độ
        </Link>
      </div>

      {/* Progress header */}
      <section
        aria-label="Thông tin tiến độ công trình"
        className="rounded-card border border-border-subtle bg-surface-default p-6 shadow-xs sm:p-8"
      >
        <div className="flex flex-col gap-2">
          <span className="text-xs font-medium text-text-secondary">
            Nhà thầu thi công:{" "}
            {contractor ? (
              <Link
                href={`/contractors/${contractor.id}`}
                className="font-semibold text-action-primary hover:text-action-primary-hover"
              >
                {contractor.name} ({contractor.area})
              </Link>
            ) : (
              <strong className="text-text-primary">Nhà thầu</strong>
            )}
          </span>

          <h1 className="text-2xl font-bold text-text-primary sm:text-3xl">
            {progress.projectName}
          </h1>

          <p className="mt-1 text-xs text-text-secondary">
            Tiến độ công khai chỉ hiển thị các mốc thi công. Không bao gồm thông tin giá trị hợp đồng hay địa chỉ riêng tư.
          </p>
        </div>
      </section>

      {/* Read-only Progress Timeline */}
      <section aria-label="Các mốc tiến độ thi công">
        <h2 className="text-xl font-bold text-text-primary mb-4">
          Các mốc thi công
        </h2>
        <ProgressTimeline milestones={progress.milestones} />
      </section>
    </div>
  );
}
