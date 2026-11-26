import * as React from "react";
import { cn } from "@/components/ui/cn";

export function Skeleton({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "animate-pulse rounded-[var(--radius-control)] bg-[var(--border-subtle)]/50",
        className
      )}
      {...props}
    />
  );
}
