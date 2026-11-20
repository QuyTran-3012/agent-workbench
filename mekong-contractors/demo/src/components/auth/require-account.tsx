"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useDemo } from "@/lib/demo-provider";
import type { Role } from "@/lib/types";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";

export interface RequireAccountProps {
  roles?: Role[];
  children: React.ReactNode;
}

export function RequireAccount({ roles, children }: RequireAccountProps) {
  const { account, ready } = useDemo();
  const pathname = usePathname();

  // 1. Not ready: show Skeleton
  if (!ready) {
    return (
      <div className="space-y-4 py-8">
        <Skeleton className="h-8 w-64 rounded-control" />
        <Skeleton className="h-44 w-full rounded-card" />
      </div>
    );
  }

  // 2. Signed-out: show empty state linking to /sign-in?returnTo=<current path>
  if (!account) {
    const returnTo = pathname ? encodeURIComponent(pathname) : "";
    const signInHref = returnTo ? `/sign-in?returnTo=${returnTo}` : "/sign-in";

    return (
      <div className="py-8">
        <EmptyState
          title="Yêu cầu đăng nhập"
          description="Vui lòng chọn một tài khoản mẫu để tiếp tục trải nghiệm tính năng này."
          action={
            <Link
              href={signInHref}
              className="inline-flex min-h-[44px] items-center justify-center rounded-control bg-action-primary px-5 py-2.5 text-sm font-medium text-action-primary-text transition-colors hover:bg-action-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-focus-ring focus-visible:ring-offset-2"
            >
              Đăng nhập tài khoản mẫu
            </Link>
          }
        />
      </div>
    );
  }

  // 3. Wrong role: show "Không có quyền truy cập" (different from signed-out) and renders no children
  if (roles && roles.length > 0 && !roles.includes(account.role)) {
    return (
      <div className="py-8">
        <EmptyState
          title="Không có quyền truy cập"
          description={`Tài khoản hiện tại (${account.name} — vai trò: ${account.role}) không có quyền truy cập trang này. Khu vực này chỉ dành cho vai trò: ${roles.join(", ")}.`}
          action={
            <Link
              href="/contractors"
              className="inline-flex min-h-[44px] items-center justify-center rounded-control border border-border-control bg-surface-default px-4 py-2 text-sm font-medium text-text-primary transition-colors hover:bg-surface-page focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-focus-ring focus-visible:ring-offset-2"
            >
              Quay lại danh sách nhà thầu
            </Link>
          }
        />
      </div>
    );
  }

  // 4. Allowed
  return <>{children}</>;
}
