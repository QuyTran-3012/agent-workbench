"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ContractorGate } from "@/components/contractor/contractor-gate";
import { cn } from "@/lib/cn";
import { useDemo } from "@/lib/demo-provider";

interface ContractorLayoutProps {
  children: React.ReactNode;
}

const navItems = [
  { href: "/contractor/posts", label: "Bài công trình" },
  { href: "/contractor/profile", label: "Hồ sơ" },
];

export default function ContractorLayout({ children }: ContractorLayoutProps) {
  const pathname = usePathname();
  const { account, state } = useDemo();
  const contractor = state.contractors.find(
    (c) => c.id === account?.contractorId
  );

  return (
    <ContractorGate>
      <div className="mx-auto max-w-[1280px] px-4 py-6 sm:px-6">
        <div className="flex flex-col lg:flex-row lg:gap-8">
          {/* Mobile sub-navigation (< 1024px) */}
          <div className="mb-6 lg:hidden">
            <nav
              aria-label="Điều hướng khu vực nhà thầu"
              className="flex items-center gap-2 border-b border-border-subtle pb-3 overflow-x-auto"
            >
              {navItems.map((item) => {
                const isActive =
                  pathname === item.href ||
                  (item.href === "/contractor/posts" &&
                    pathname.startsWith("/contractor/posts"));
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      "inline-flex min-h-[44px] items-center rounded-control px-4 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-focus-ring focus-visible:ring-offset-2 shrink-0",
                      isActive
                        ? "bg-surface-selected text-action-primary font-semibold border border-action-primary/30"
                        : "text-text-secondary hover:bg-surface-page hover:text-text-primary"
                    )}
                    aria-current={isActive ? "page" : undefined}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          {/* Desktop sidebar (>= 1024px, ~240px wide) */}
          <aside className="hidden lg:block lg:w-60 lg:shrink-0">
            <div className="sticky top-24 space-y-6">
              <div className="rounded-card border border-border-subtle bg-surface-default p-4 shadow-xs">
                <div className="mb-3">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
                    Khu vực nhà thầu
                  </h2>
                  {contractor && (
                    <p
                      className="mt-1 truncate text-sm font-bold text-text-primary"
                      title={contractor.name}
                    >
                      {contractor.name}
                    </p>
                  )}
                </div>

                <nav
                  aria-label="Điều hướng khu vực nhà thầu"
                  className="space-y-1"
                >
                  {navItems.map((item) => {
                    const isActive =
                      pathname === item.href ||
                      (item.href === "/contractor/posts" &&
                        pathname.startsWith("/contractor/posts"));
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        className={cn(
                          "flex min-h-[44px] items-center rounded-control px-3.5 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-focus-ring focus-visible:ring-offset-2",
                          isActive
                            ? "bg-surface-selected text-action-primary font-semibold"
                            : "text-text-primary hover:bg-surface-page hover:text-action-primary"
                        )}
                        aria-current={isActive ? "page" : undefined}
                      >
                        {item.label}
                      </Link>
                    );
                  })}
                </nav>
              </div>

              {contractor && (
                <div className="rounded-card border border-border-subtle bg-surface-default p-4 text-xs text-text-secondary space-y-2">
                  <div className="font-medium text-text-primary">
                    Trang công khai
                  </div>
                  <p>Xem thông tin nhà thầu hiển thị đối với khách hàng.</p>
                  <Link
                    href={`/contractors/${contractor.id}`}
                    className="inline-flex min-h-[36px] items-center text-xs font-semibold text-action-primary hover:text-action-primary-hover hover:underline"
                  >
                    Mở hồ sơ công khai &rarr;
                  </Link>
                </div>
              )}
            </div>
          </aside>

          {/* Main content area */}
          <main className="flex-1 min-w-0">{children}</main>
        </div>
      </div>
    </ContractorGate>
  );
}
