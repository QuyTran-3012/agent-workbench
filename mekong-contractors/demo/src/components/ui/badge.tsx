import * as React from "react";
import { cn } from "@/lib/cn";

export type BadgeTone = "neutral" | "success" | "warning" | "danger" | "info";

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone;
  children: React.ReactNode;
}

export function Badge({
  tone = "neutral",
  className,
  children,
  ...props
}: BadgeProps) {
  const toneClasses: Record<BadgeTone, string> = {
    neutral: "bg-status-neutral-bg text-status-neutral-text border-border-subtle",
    success: "bg-status-success-bg text-status-success-text border-status-success-text/20",
    warning: "bg-status-warning-bg text-status-warning-text border-status-warning-text/20",
    danger: "bg-status-danger-bg text-status-danger-text border-status-danger-text/20",
    info: "bg-status-info-bg text-status-info-text border-status-info-text/20",
  };

  return (
    <span
      className={cn(
        "inline-flex items-center rounded-control border px-2.5 py-0.5 text-xs font-semibold tracking-wide",
        toneClasses[tone],
        className
      )}
      {...props}
    >
      {children}
    </span>
  );
}
