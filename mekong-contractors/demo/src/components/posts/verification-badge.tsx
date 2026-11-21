import * as React from "react";
import { Badge } from "@/components/ui/badge";

export interface VerificationBadgeProps {
  state?: "verified" | "needs-reverify" | "none";
  className?: string;
}

export function VerificationBadge({ state, className }: VerificationBadgeProps) {
  if (state === "verified") {
    return (
      <Badge tone="success" className={className}>
        Công trình được khách xác nhận
      </Badge>
    );
  }

  if (state === "needs-reverify") {
    return (
      <Badge tone="warning" className={className}>
        Cần xác nhận lại
      </Badge>
    );
  }

  return null;
}
