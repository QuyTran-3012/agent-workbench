"use client";

import * as React from "react";
import Link from "next/link";
import { Menu, Phone } from "lucide-react";
import { cn } from "@/components/ui/cn";
import { Dialog, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export interface NavItem {
  label: string;
  href: string;
}

const PUBLIC_NAV_ITEMS: NavItem[] = [
  { label: "Trang chủ", href: "/" },
  { label: "Nhà thầu", href: "/contractors" },
  { label: "Dịch vụ", href: "/#dich-vu" },
  { label: "Công trình", href: "/#cong-trinh" },
  { label: "Liên hệ", href: "/#lien-he" },
];

export function SiteHeader() {
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--border-subtle)] bg-[var(--surface-default)]">
      <div className="mx-auto flex w-full max-w-[var(--layout-max-width)] items-center justify-between gap-4 px-4 py-3 md:px-6 lg:px-8">
        <Link
          href="/"
          className="inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-control)] font-serif text-lg leading-7 font-bold text-[var(--public-editorial-heading)]"
        >
          <span>Nhà Thầu Miền Tây</span>
        </Link>

        <div className="flex items-center gap-2">
          <Link
            href="/#lien-he"
            className="inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-control)] border border-[var(--border-control)] bg-[var(--surface-default)] px-3 py-2 text-sm leading-5 font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-page)]"
          >
            <Phone className="size-4 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">Liên hệ người quản lý</span>
            <span className="sm:hidden">Liên hệ</span>
          </Link>

          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Mở menu điều hướng"
            aria-expanded={mobileMenuOpen}
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-[var(--radius-control)] border border-[var(--border-control)] bg-[var(--surface-default)] text-[var(--text-primary)] hover:bg-[var(--surface-page)] lg:hidden"
          >
            <Menu className="size-5" aria-hidden="true" />
          </button>
        </div>
      </div>

      <nav
        aria-label="Điều hướng chính"
        className="on-brand-surface hidden bg-[var(--public-brand-surface)] text-[var(--public-brand-on-surface)] lg:block"
      >
        <ul className="mx-auto flex w-full max-w-[var(--layout-max-width)] items-center gap-2 px-4 py-1 md:px-6 lg:px-8">
          {PUBLIC_NAV_ITEMS.map((item) => (
            <li key={item.href}>
              <Link
                href={item.href}
                className="inline-flex min-h-11 items-center rounded-[var(--radius-control)] px-3 py-2 text-sm leading-5 font-semibold text-[var(--public-brand-on-surface)] transition-colors hover:bg-white/10"
              >
                {item.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <Dialog
        open={mobileMenuOpen}
        onOpenChange={setMobileMenuOpen}
        variant="drawer"
        titleId="mobile-nav-title"
        ariaLabel="Menu điều hướng"
      >
        <DialogHeader>
          <DialogTitle id="mobile-nav-title">Menu điều hướng</DialogTitle>
        </DialogHeader>
        <nav aria-label="Điều hướng di động" className="mt-4">
          <ul className="flex flex-col gap-1">
            {PUBLIC_NAV_ITEMS.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex min-h-11 items-center rounded-[var(--radius-control)] px-3 py-2 text-base leading-6 font-medium text-[var(--text-primary)] hover:bg-[var(--surface-selected)]"
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </Dialog>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-[var(--border-subtle)] bg-[var(--surface-default)] text-[var(--text-secondary)]">
      <div className="mx-auto flex w-full max-w-[var(--layout-max-width)] flex-col gap-2 px-4 py-6 text-sm leading-5 md:flex-row md:items-center md:justify-between md:px-6 lg:px-8">
        <p className="font-semibold text-[var(--text-primary)]">
          Nhà Thầu Miền Tây — Đồng bằng sông Cửu Long
        </p>
        <p>Thông tin hồ sơ công khai, minh bạch theo từng công trình.</p>
      </div>
    </footer>
  );
}

export function ManagementShell({
  sidebarTitle,
  items,
  children,
  className,
}: {
  sidebarTitle: string;
  items: NavItem[];
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-6 lg:flex-row lg:items-start",
        className
      )}
    >
      <aside
        aria-label={sidebarTitle}
        className="w-full shrink-0 rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--surface-default)] p-4 lg:w-[var(--layout-sidebar-width)]"
      >
        <p className="mb-3 text-sm leading-5 font-semibold text-[var(--text-secondary)]">
          {sidebarTitle}
        </p>
        <nav aria-label={sidebarTitle}>
          <ul className="flex flex-col gap-1">
            {items.slice(0, 5).map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className="flex min-h-11 items-center rounded-[var(--radius-control)] px-3 py-2 text-sm leading-5 font-medium text-[var(--text-primary)] hover:bg-[var(--surface-selected)]"
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </aside>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
