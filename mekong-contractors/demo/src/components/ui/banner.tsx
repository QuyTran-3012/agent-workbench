import * as React from "react";
import { cn } from "@/lib/cn";

export type BannerTone = "neutral" | "success" | "warning" | "danger" | "info";

export interface BannerProps extends React.HTMLAttributes<HTMLDivElement> {
  tone?: BannerTone;
  title?: string;
  children: React.ReactNode;
}

export function Banner({
  tone = "neutral",
  title,
  children,
  className,
  ...props
}: BannerProps) {
  const toneClasses: Record<BannerTone, string> = {
    neutral: "bg-status-neutral-bg text-status-neutral-text border-border-subtle",
    success: "bg-status-success-bg text-status-success-text border-status-success-text/30",
    warning: "bg-status-warning-bg text-status-warning-text border-status-warning-text/30",
    danger: "bg-status-danger-bg text-status-danger-text border-status-danger-text/30",
    info: "bg-status-info-bg text-status-info-text border-status-info-text/30",
  };

  const role = tone === "danger" ? "alert" : "status";

  return (
    <div
      role={role}
      className={cn(
        "rounded-card border p-4 text-sm leading-relaxed",
        toneClasses[tone],
        className
      )}
      {...props}
    >
      {title && <div className="mb-1 font-semibold">{title}</div>}
      <div>{children}</div>
    </div>
  );
}
