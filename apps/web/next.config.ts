import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { NextConfig } from "next";

/*
 * Phiên bản lõi ghi vào file dự án: version của package @kiemtoan/tccs39 kèm mã commit lúc build
 * (GITHUB_SHA trên CI, git cục bộ, hoặc "unknown" khi không có git).
 */
function coreVersion(): string {
  const pkg: unknown = JSON.parse(readFileSync(join(import.meta.dirname, "..", "..", "packages", "tccs39", "package.json"), "utf8"));
  const version = typeof pkg === "object" && pkg !== null && "version" in pkg && typeof pkg.version === "string" ? pkg.version : "0.0.0";
  let sha = process.env["GITHUB_SHA"];
  if (sha === undefined) {
    try {
      sha = execSync("git rev-parse HEAD", { stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
    } catch {
      sha = "unknown";
    }
  }
  return `${version}+${sha.slice(0, 7)}`;
}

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
  env: { NEXT_PUBLIC_CORE_VERSION: coreVersion() },
  transpilePackages: ["@kiemtoan/ui", "@kiemtoan/tccs39", "@kiemtoan/pave-common", "@kiemtoan/optimizer", "@kiemtoan/report"],
  experimental: {
    extensionAlias: { ".js": [".ts", ".tsx", ".js"] }
  }
};

export default config;
