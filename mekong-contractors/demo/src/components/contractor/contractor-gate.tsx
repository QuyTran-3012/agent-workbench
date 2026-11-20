"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useDemo } from "@/lib/demo-provider";
import { contractorAreaAccess } from "@/lib/queries";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";

export interface ContractorGateProps {
  children: React.ReactNode;
}

export function ContractorGate({ children }: ContractorGateProps) {
  const { account, state, ready } = useDemo();
  const pathname = usePathname();

  // 1. Storage not ready: show Skeleton
  if (!ready) {
    return (
      <div className="mx-auto max-w-[1280px] px-4 py-8 sm:px-6 space-y-4">
        <Skeleton className="h-8 w-64 rounded-control" />
        <Skeleton className="h-44 w-full rounded-card" />
      </div>
    );
  }

  const access = contractorAreaAccess(account, state);

  if (!access.allowed) {
    // 2. Signed-out: behaves like RequireAccount
    if (access.reason === "signed-out") {
      const returnTo = pathname ? encodeURIComponent(pathname) : "";
      const signInHref = returnTo ? `/sign-in?returnTo=${returnTo}` : "/sign-in";

      return (
        <div className="mx-auto max-w-[1280px] px-4 py-8 sm:px-6">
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

    // 3. Wrong role: behaves like RequireAccount
    if (access.reason === "wrong-role") {
      return (
        <div className="mx-auto max-w-[1280px] px-4 py-8 sm:px-6">
          <EmptyState
            title="Không có quyền truy cập"
            description={`Tài khoản hiện tại (${account?.name || "Khách"} — vai trò: ${account?.role || "none"}) không có quyền truy cập trang này. Khu vực này chỉ dành cho vai trò: contractor.`}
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

    // 4. Pending: shows "Tài khoản đang chờ Admin duyệt" with NO editor or management buttons
    if (access.reason === "pending") {
      return (
        <div className="mx-auto max-w-[1280px] px-4 py-8 sm:px-6">
          <EmptyState
            title="Tài khoản đang chờ Admin duyệt"
            description="Hồ sơ nhà thầu của bạn đang trong quá trình xét duyệt bởi Ban quản trị. Bạn chưa thể truy cập khu vực đăng bài hoặc quản lý hồ sơ cho đến khi được duyệt."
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

    // 5. Suspended: shows "Tài khoản đang bị đình chỉ"
    if (access.reason === "suspended") {
      return (
        <div className="mx-auto max-w-[1280px] px-4 py-8 sm:px-6">
          <EmptyState
            title="Tài khoản đang bị đình chỉ"
            description="Tài khoản nhà thầu này hiện đang bị tạm khóa hoặc đình chỉ hoạt động bởi Admin. Vui lòng liên hệ ban quản trị để biết thêm thông tin."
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
  }

  // Allowed
  return <>{children}</>;
}
