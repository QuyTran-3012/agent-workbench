import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { AlertCircle, AlertTriangle, CheckCircle2, Info } from "lucide-react";
import { cn } from "@/components/ui/cn";

export const alertVariants = cva(
  "flex items-start gap-3 rounded-[var(--radius-card)] border p-4 text-sm leading-5",
  {
    variants: {
      variant: {
        info: "border-[var(--border-subtle)] bg-[var(--surface-selected)] text-[var(--text-primary)]",
        success:
          "border-[var(--status-success-text)]/30 bg-[var(--status-success-background)] text-[var(--status-success-text)]",
        warning:
          "border-[var(--status-warning-text)]/30 bg-[var(--status-warning-background)] text-[var(--status-warning-text)]",
        error:
          "border-[var(--status-danger-text)]/30 bg-[var(--status-danger-background)] text-[var(--status-danger-text)]",
      },
    },
    defaultVariants: {
      variant: "info",
    },
  }
);

const ALERT_ICONS = {
  info: Info,
  success: CheckCircle2,
  warning: AlertTriangle,
  error: AlertCircle,
};

export interface AlertProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof alertVariants> {}

export function Alert({
  className,
  variant = "info",
  children,
  ...props
}: AlertProps) {
  const Icon = ALERT_ICONS[variant ?? "info"];
  const role = variant === "error" || variant === "warning" ? "alert" : "status";

  return (
    <div
      role={role}
      className={cn(alertVariants({ variant }), className)}
      {...props}
    >
      <Icon className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
      <div className="flex flex-1 flex-col gap-1">{children}</div>
    </div>
  );
}

export function AlertTitle({
  className,
  ...props
}: React.HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn("font-semibold", className)} {...props} />;
}

export function AlertDescription({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("text-sm leading-5", className)} {...props} />;
}
