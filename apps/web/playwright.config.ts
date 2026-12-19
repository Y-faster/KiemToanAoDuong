import { defineConfig, devices } from "@playwright/test";

/* E2E trên bản xuất tĩnh (pnpm build trước). Trace tắt mặc định; bật bằng --trace on khi gỡ lỗi. */
export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: !!process.env["CI"],
  retries: process.env["CI"] ? 1 : 0,
  reporter: process.env["CI"] ? [["github"], ["list"]] : "list",
  use: { baseURL: "http://127.0.0.1:4173", trace: "off", locale: "vi-VN" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: { command: "node e2e/serve.mjs", url: "http://127.0.0.1:4173/", reuseExistingServer: !process.env["CI"] }
});
