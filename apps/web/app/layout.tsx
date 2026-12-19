import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "Kiểm toán áo đường",
  description: "Kiểm toán kết cấu áo đường cứng BTXM theo TCCS 39:2022/TCĐBVN"
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="vi">
      <body>{children}</body>
    </html>
  );
}
