"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useDemo } from "@/lib/demo-provider";
import { cn } from "@/lib/cn";

interface NavItem {
  href: string;
  label: string;
}

export function SiteHeader() {
  const pathname = usePathname();
  const { account } = useDemo();
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);

  const closeMobileMenu = React.useCallback(() => {
    setMobileMenuOpen(false);
  }, []);

  // Main navigation items according to role (at most 5 main items total)
  const navItems: NavItem[] = React.useMemo(() => {
    const base: NavItem[] = [
      { href: "/contractors", label: "Nhà thầu" },
      { href: "/progress", label: "Tiến độ" },
    ];

    if (!account) {
      return base;
    }

    if (account.role === "customer") {
      return [
        ...base,
        { href: "/customer/favorites", label: "Yêu thích" },
        { href: "/customer/verifications", label: "Xác thực của tôi" },
      ];
    }

    if (account.role === "contractor") {
      return [
        ...base,
        { href: "/contractor/posts", label: "Khu vực nhà thầu" },
      ];
    }

    if (account.role === "admin") {
      return [...base, { href: "/admin/contractors", label: "Quản trị" }];
    }

    return base;
  }, [account]);

  return (
    <header className="sticky top-0 z-20 w-full border-b border-border-subtle bg-surface-default/95 backdrop-blur-sm">
      <div className="mx-auto flex min-h-[64px] max-w-[1280px] items-center justify-between px-4 sm:px-6">
        {/* Brand */}
        <div className="flex items-center gap-3">
          <Link
            href="/contractors"
            onClick={closeMobileMenu}
            className="flex min-h-[44px] items-center text-lg font-bold tracking-tight text-action-primary transition-colors hover:text-action-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-focus-ring focus-visible:ring-offset-2 rounded-control px-2"
          >
            Nhà Thầu Miền Tây
          </Link>
        </div>

        {/* Desktop navigation (≤ 5 items) */}
        <nav
          aria-label="Điều hướng chính"
          className="hidden md:flex md:items-center md:gap-1"
        >
          {navItems.map((item) => {
            const isActive =
              pathname === item.href ||
              (item.href !== "/" && pathname.startsWith(item.href));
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

          {!account && (
            <Link
              href="/sign-in"
              className="ml-2 flex min-h-[44px] items-center rounded-control border border-border-control bg-surface-default px-4 py-2 text-sm font-medium text-text-primary transition-colors hover:bg-surface-page hover:border-action-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-focus-ring focus-visible:ring-offset-2"
            >
              Đăng nhập
            </Link>
          )}
        </nav>

        {/* Mobile menu button (min 44px x 44px touch target) */}
        <button
          type="button"
          onClick={() => setMobileMenuOpen((prev) => !prev)}
          aria-expanded={mobileMenuOpen}
          aria-label={mobileMenuOpen ? "Đóng trình đơn" : "Mở trình đơn"}
          className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-control border border-border-control text-text-primary hover:bg-surface-page focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-focus-ring focus-visible:ring-offset-2 md:hidden"
        >
          {mobileMenuOpen ? (
            <svg
              className="size-6"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
          ) : (
            <svg
              className="size-6"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
                d="M4 6h16M4 12h16M4 18h16"
              />
            </svg>
          )}
        </button>
      </div>

      {/* Mobile navigation drawer/dropdown */}
      {mobileMenuOpen && (
        <div className="border-t border-border-subtle bg-surface-default px-4 py-3 md:hidden">
          <nav
            aria-label="Điều hướng chính trên thiết bị di động"
            className="flex flex-col gap-1"
          >
            {navItems.map((item) => {
              const isActive =
                pathname === item.href ||
                (item.href !== "/" && pathname.startsWith(item.href));
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={closeMobileMenu}
                  className={cn(
                    "flex min-h-[44px] items-center rounded-control px-4 py-2.5 text-base font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-focus-ring focus-visible:ring-offset-2",
                    isActive
                      ? "bg-surface-selected text-action-primary font-semibold"
                      : "text-text-primary hover:bg-surface-page"
                  )}
                  aria-current={isActive ? "page" : undefined}
                >
                  {item.label}
                </Link>
              );
            })}

            {!account && (
              <Link
                href="/sign-in"
                onClick={closeMobileMenu}
                className="mt-2 flex min-h-[44px] items-center justify-center rounded-control border border-border-control bg-surface-default px-4 py-2.5 text-base font-medium text-text-primary transition-colors hover:bg-surface-page focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-focus-ring focus-visible:ring-offset-2"
              >
                Đăng nhập
              </Link>
            )}
          </nav>
        </div>
      )}
    </header>
  );
}
