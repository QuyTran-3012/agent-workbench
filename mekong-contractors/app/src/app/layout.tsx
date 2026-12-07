import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@/app/globals.css";
import { SiteFooter, SiteHeader } from "@/components/ui/site-shell";
import { ToastProvider } from "@/components/ui/toast";

export const metadata: Metadata = {
  title: "Nhà Thầu Miền Tây",
  description:
    "Nền tảng kết nối và giới thiệu nhà thầu tại Đồng bằng sông Cửu Long",
};

export default function RootLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <html lang="vi">
      <body className="flex min-h-screen flex-col">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:inline-flex focus:min-h-11 focus:items-center focus:rounded-[var(--radius-control)] focus:bg-[var(--action-primary-background)] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-[var(--action-primary-text)]"
        >
          Bỏ qua đến nội dung chính
        </a>
        <ToastProvider>
          <SiteHeader />
          <div
            id="main-content"
            tabIndex={-1}
            className="mx-auto w-full max-w-[var(--layout-max-width)] flex-1 px-4 py-6 focus:outline-none md:px-6 lg:px-8"
          >
            {children}
          </div>
          <SiteFooter />
        </ToastProvider>
      </body>
    </html>
  );
}
