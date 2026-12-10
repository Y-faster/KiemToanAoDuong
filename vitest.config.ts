import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Kế hoạch (mục CI): độ phủ dòng lệnh của tccs39 ≥ 95%. Chạy bằng pnpm test:coverage.
    coverage: {
      provider: "v8",
      include: ["packages/tccs39/src/**/*.ts"],
      exclude: ["packages/tccs39/src/stubs.ts", "packages/tccs39/src/index.ts"],
      reporter: ["text-summary", "text"],
      thresholds: { lines: 95 }
    },
    projects: [
      {
        test: {
          name: "unit",
          include: ["packages/*/test/**/*.test.ts"],
          exclude: ["packages/*/test/golden/**"]
        }
      },
      {
        test: {
          name: "golden",
          include: ["packages/*/test/golden/**/*.test.ts"]
        }
      }
    ]
  }
});
