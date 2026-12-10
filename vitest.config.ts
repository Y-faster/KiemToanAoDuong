import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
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
