import type { Metadata } from "next";
import type { ReactNode } from "react";
import { FX_INIT_SCRIPT } from "@kiemtoan/ui";
import "./globals.css";

export const metadata: Metadata = {
  title: "Kiểm toán áo đường",
  description: "Kiểm toán kết cấu áo đường cứng BTXM theo TCCS 39:2022/TCĐBVN"
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // data-fx do FX_INIT_SCRIPT đặt trước khi hydrate, nên bỏ qua khác biệt thuộc tính trên <html>.
    <html lang="vi" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: FX_INIT_SCRIPT }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
