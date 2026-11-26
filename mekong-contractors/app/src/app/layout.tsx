import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Nhà Thầu Miền Tây",
  description: "Nền tảng kết nối và giới thiệu nhà thầu tại Đồng bằng sông Cửu Long",
};

export default function RootLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <html lang="vi">
      <body>{children}</body>
    </html>
  );
}
