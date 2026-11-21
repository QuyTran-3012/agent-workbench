import type { Metadata } from "next";
import "./globals.css";
import { DemoProvider } from "@/lib/demo-provider";
import { DemoBar } from "@/components/shell/demo-bar";
import { SiteHeader } from "@/components/shell/site-header";

export const metadata: Metadata = {
  title: "Nhà Thầu Miền Tây — Demo",
  description: "Dữ liệu và đăng nhập mô phỏng Nhà Thầu Miền Tây",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi">
      <body className="min-h-screen bg-surface-page text-text-primary antialiased flex flex-col">
        <DemoProvider>
          <DemoBar />
          <SiteHeader />
          <main className="flex-1 w-full max-w-[1280px] mx-auto px-4 py-6 sm:px-6 sm:py-8">
            {children}
          </main>
        </DemoProvider>
      </body>
    </html>
  );
}
