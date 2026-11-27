import * as React from "react";
import { Inbox } from "lucide-react";
import { cn } from "@/components/ui/cn";

export interface EmptyStateProps {
  title: string;
  description?: string;
  action?: React.ReactNode;
  icon?: React.ReactNode;
  className?: string;
}

export function EmptyState({
  title,
  description,
  action,
  icon,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-3 rounded-[var(--card-radius)] border border-dashed border-[var(--border-subtle)] bg-[var(--surface-default)] px-6 py-10 text-center",
        className
      )}
    >
      <div className="flex size-12 items-center justify-center rounded-full bg-[var(--surface-page)] text-[var(--text-secondary)]">
        {icon ?? <Inbox className="size-6" aria-hidden="true" />}
      </div>
      <div className="flex max-w-md flex-col gap-1">
        <p className="text-base leading-6 font-semibold text-[var(--text-primary)]">
          {title}
        </p>
        {description ? (
          <p className="text-sm leading-5 text-[var(--text-secondary)]">
            {description}
          </p>
        ) : null}
      </div>
      {action ? <div className="mt-1">{action}</div> : null}
    </div>
  );
}
