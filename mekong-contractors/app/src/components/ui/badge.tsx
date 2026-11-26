import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import {
  CheckCircle2,
  Clock,
  EyeOff,
  FileText,
  ShieldCheck,
  AlertTriangle,
  XCircle,
} from "lucide-react";
import { cn } from "@/components/ui/cn";

export const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs leading-[18px] font-semibold",
  {
    variants: {
      variant: {
        neutral:
          "border-[var(--border-subtle)] bg-[var(--surface-page)] text-[var(--text-secondary)]",
        success:
          "border-[var(--status-success-text)]/25 bg-[var(--status-success-background)] text-[var(--status-success-text)]",
        warning:
          "border-[var(--status-warning-text)]/25 bg-[var(--status-warning-background)] text-[var(--status-warning-text)]",
        danger:
          "border-[var(--status-danger-text)]/25 bg-[var(--status-danger-background)] text-[var(--status-danger-text)]",
        selected:
          "border-[var(--action-primary-background)]/25 bg-[var(--surface-selected)] text-[var(--action-primary-background)]",
      },
    },
    defaultVariants: {
      variant: "neutral",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}

export type ContractorApprovalState =
  | "approved"
  | "pending"
  | "rejected"
  | "suspended";

const CONTRACTOR_APPROVAL_CONFIG: Record<
  ContractorApprovalState,
  {
    label: string;
    variant: VariantProps<typeof badgeVariants>["variant"];
    Icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  }
> = {
  approved: {
    label: "Nhà thầu được Admin duyệt",
    variant: "selected",
    Icon: ShieldCheck,
  },
  pending: {
    label: "Chờ Admin duyệt",
    variant: "warning",
    Icon: Clock,
  },
  rejected: {
    label: "Chưa được duyệt",
    variant: "danger",
    Icon: XCircle,
  },
  suspended: {
    label: "Tài khoản đang tạm khóa",
    variant: "danger",
    Icon: XCircle,
  },
};

export function ContractorApprovalBadge({
  status,
  className,
}: {
  status: ContractorApprovalState;
  className?: string;
}) {
  const { label, variant, Icon } = CONTRACTOR_APPROVAL_CONFIG[status];
  return (
    <Badge variant={variant} className={className}>
      <Icon className="size-3.5 shrink-0" aria-hidden={true} />
      <span>{label}</span>
    </Badge>
  );
}

export type PublicationStatusState =
  | "published"
  | "pending_review"
  | "draft"
  | "hidden";

const PUBLICATION_STATUS_CONFIG: Record<
  PublicationStatusState,
  {
    label: string;
    variant: VariantProps<typeof badgeVariants>["variant"];
    Icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  }
> = {
  published: {
    label: "Đã xuất bản",
    variant: "neutral",
    Icon: FileText,
  },
  pending_review: {
    label: "Chờ duyệt nội dung",
    variant: "warning",
    Icon: Clock,
  },
  draft: {
    label: "Bản nháp",
    variant: "neutral",
    Icon: FileText,
  },
  hidden: {
    label: "Đã ẩn",
    variant: "danger",
    Icon: EyeOff,
  },
};

export function PublicationStatusBadge({
  status,
  className,
}: {
  status: PublicationStatusState;
  className?: string;
}) {
  const { label, variant, Icon } = PUBLICATION_STATUS_CONFIG[status];
  return (
    <Badge variant={variant} className={className}>
      <Icon className="size-3.5 shrink-0" aria-hidden={true} />
      <span>{label}</span>
    </Badge>
  );
}

export type ProjectVerificationState =
  | "confirmed"
  | "pending"
  | "declined"
  | "expired"
  | "revoked"
  | "needs_reconfirmation";

const PROJECT_VERIFICATION_CONFIG: Record<
  ProjectVerificationState,
  {
    label: string;
    variant: VariantProps<typeof badgeVariants>["variant"];
    Icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  }
> = {
  confirmed: {
    label: "Công trình được khách xác nhận",
    variant: "success",
    Icon: CheckCircle2,
  },
  pending: {
    label: "Đang chờ khách phản hồi",
    variant: "warning",
    Icon: Clock,
  },
  declined: {
    label: "Khách không xác nhận",
    variant: "danger",
    Icon: XCircle,
  },
  expired: {
    label: "Đề nghị đã hết hạn",
    variant: "neutral",
    Icon: Clock,
  },
  revoked: {
    label: "Đề nghị đã thu hồi",
    variant: "neutral",
    Icon: XCircle,
  },
  needs_reconfirmation: {
    label: "Cần xác nhận lại",
    variant: "warning",
    Icon: AlertTriangle,
  },
};

export function ProjectVerificationBadge({
  status,
  className,
}: {
  status: ProjectVerificationState;
  className?: string;
}) {
  const { label, variant, Icon } = PROJECT_VERIFICATION_CONFIG[status];
  return (
    <Badge variant={variant} className={className}>
      <Icon className="size-3.5 shrink-0" aria-hidden={true} />
      <span>{label}</span>
    </Badge>
  );
}
