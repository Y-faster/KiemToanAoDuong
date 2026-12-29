import { expect, test } from "@playwright/test";

test("mở hướng dẫn từ app: ảnh tải được, có phiên bản, quay lại app được", async ({ page, context }) => {
  await page.goto("/");
  await expect(page.getByTestId("app-version")).toContainText(/Phiên bản \d+\.\d+\.\d+\+/);
  const [guide] = await Promise.all([context.waitForEvent("page"), page.getByRole("link", { name: "Hướng dẫn sử dụng" }).click()]);
  await expect(guide.getByRole("heading", { level: 1 })).toHaveText("Hướng dẫn sử dụng");
  for (const image of await guide.locator("figure img").all()) {
    await image.scrollIntoViewIfNeeded();
    await expect.poll(() => image.evaluate((e: HTMLImageElement) => e.naturalWidth)).toBeGreaterThan(0);
  }
  expect(await guide.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await guide.getByRole("link", { name: "Mở ứng dụng" }).click();
  await expect(guide.getByRole("button", { name: "Dự án mới" })).toBeVisible();
});
