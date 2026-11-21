import * as React from "react";
import type { Milestone } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/cn";

export interface ProgressTimelineProps {
  milestones: Milestone[];
  className?: string;
}

export function ProgressTimeline({
  milestones,
  className,
}: ProgressTimelineProps) {
  if (milestones.length === 0) {
    return (
      <p className="text-sm text-text-secondary">
        Chưa có mốc tiến độ nào được ghi nhận.
      </p>
    );
  }

  const completedCount = milestones.filter((m) => m.done).length;
  const totalCount = milestones.length;
  const progressPercent = Math.round((completedCount / totalCount) * 100);

  return (
    <div className={cn("space-y-6", className)}>
      {/* Progress summary bar */}
      <div className="rounded-card border border-border-subtle bg-surface-default p-4 shadow-xs">
        <div className="flex items-center justify-between text-sm font-medium text-text-primary">
          <span>Tiến độ tổng thể</span>
          <span className="font-semibold text-action-primary">
            {completedCount}/{totalCount} mốc ({progressPercent}%)
          </span>
        </div>
        <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-status-neutral-bg">
          <div
            className="h-full bg-action-primary transition-all duration-300"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>

      {/* Read-only timeline list */}
      <ol className="relative border-l-2 border-border-subtle ml-3 space-y-6">
        {milestones.map((milestone) => (
          <li key={milestone.id} className="ml-6">
            {/* Status dot */}
            <span
              className={cn(
                "absolute -left-2.5 flex size-5 items-center justify-center rounded-full ring-4 ring-surface-page",
                milestone.done
                  ? "bg-status-success-text text-white"
                  : "bg-border-control text-white"
              )}
              aria-hidden="true"
            >
              {milestone.done ? (
                <svg
                  className="size-3 text-white"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={3}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M5 13l4 4L19 7"
                  />
                </svg>
              ) : (
                <span className="size-1.5 rounded-full bg-white" />
              )}
            </span>

            {/* Milestone card */}
            <div className="rounded-card border border-border-subtle bg-surface-default p-4 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-base font-semibold text-text-primary">
                  {milestone.label}
                </h4>
                {milestone.done ? (
                  <Badge tone="success">Đã hoàn thành</Badge>
                ) : (
                  <Badge tone="neutral">Đang chờ thực hiện</Badge>
                )}
              </div>

              <time className="mt-1 block text-xs font-medium text-text-secondary">
                {milestone.date}
              </time>

              {milestone.note && (
                <p className="mt-2 text-sm leading-relaxed text-text-secondary">
                  {milestone.note}
                </p>
              )}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
