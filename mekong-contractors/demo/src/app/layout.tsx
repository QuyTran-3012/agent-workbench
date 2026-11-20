import type { Metadata } from "next";
import "./globals.css";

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
      <body className="min-h-screen bg-surface-page text-text-primary antialiased">
        {children}
      </body>
    </html>
  );
}
