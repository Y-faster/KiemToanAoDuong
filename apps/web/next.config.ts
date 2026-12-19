import type { NextConfig } from "next";

/*
 * Xuất tĩnh: tính toán chạy hoàn toàn trên trình duyệt, không cần máy chủ (docs/plan.md, Kiến trúc).
 * Các package lõi để nguyên mã TypeScript (exports → src/index.ts) nên phải transpile.
 * Lõi viết import kiểu NodeNext ("./check.js" trỏ tới check.ts). Turbopack (mặc định của Next 16)
 * chưa ánh xạ được .js → .ts nên dev/build chạy bằng webpack (--webpack) với extensionAlias.
 */
const config: NextConfig = {
  output: "export",
  trailingSlash: true,
  reactStrictMode: true,
  transpilePackages: ["@kiemtoan/ui", "@kiemtoan/tccs39", "@kiemtoan/pave-common"],
  experimental: {
    extensionAlias: { ".js": [".ts", ".tsx", ".js"] }
  }
};

export default config;
