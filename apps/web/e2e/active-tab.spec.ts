import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";

const KEY = "kiemtoan.workspace.v1";

test("mở app ở hai thẻ: thẻ cũ khóa, không ghi đè; dùng lại thẻ cũ thì nhận dữ liệu mới nhất", async ({ page: first, context }) => {
  await first.goto("/");
  await first.getByRole("button", { name: "Mở dự án mẫu" }).click();
  await first.getByRole("textbox", { name: "Tên dự án" }).fill("Dự án thẻ một");

  const second = await context.newPage();
  await second.goto("/");
  await expect(second.getByText("Dự án thẻ một")).toBeVisible();
  await expect(first.getByTestId("inactive-tab")).toBeVisible();
  await expect(first.getByTestId("unsaved-projects")).toHaveCount(0);

  await second.getByRole("button", { name: "Dự án mới" }).click();
  await second.getByRole("textbox", { name: "Tên dự án" }).fill("Dự án thẻ hai");
  const names = () => second.evaluate((k) => (JSON.parse(localStorage.getItem(k) ?? "{}") as { projects: { name: string }[] }).projects.map((p) => p.name), KEY);
  await expect.poll(names).toEqual(["Dự án thẻ một", "Dự án thẻ hai"]);

  await first.getByRole("button", { name: "Dùng ở thẻ này" }).click();
  await first.getByRole("navigation", { name: "Đường dẫn" }).getByRole("link", { name: "Dự án", exact: true }).click();
  await expect(first.getByText("Dự án thẻ hai")).toBeVisible();
  await expect(second.getByTestId("inactive-tab")).toBeVisible();
  expect(await names()).toEqual(["Dự án thẻ một", "Dự án thẻ hai"]);
});

test("tải lại trang và mở hướng dẫn không khóa thẻ đang làm việc", async ({ page, context }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Mở dự án mẫu" }).click();
  await page.reload();
  await expect(page.getByTestId("inactive-tab")).toHaveCount(0);
  const [guide] = await Promise.all([context.waitForEvent("page"), page.getByRole("link", { name: "Hướng dẫn sử dụng" }).click()]);
  await expect(guide.getByRole("heading", { level: 1 })).toBeVisible();
  await page.bringToFront();
  await expect(page.getByTestId("inactive-tab")).toHaveCount(0);
});

const stored = (page: Page) => page.evaluate((k) => localStorage.getItem(k) ?? "", KEY);

test("mất quyền mà chưa nhận sự kiện: sửa tiếp thì không ghi đè, thẻ khóa và cho lưu phần chưa lưu", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Mở dự án mẫu" }).click();
  const before = await stored(page);
  // Đổi chủ ngay trong thẻ này thì trình duyệt không phát sự kiện storage.
  await page.evaluate(() => localStorage.setItem("kiemtoan.active-tab.v1", "thẻ khác"));
  await page.getByRole("textbox", { name: "Tên dự án" }).fill("Tên mới chưa lưu");
  await expect(page.getByTestId("inactive-tab")).toBeVisible();
  await expect(page.getByTestId("unsaved-projects")).toContainText("Tên mới chưa lưu");
  expect(await stored(page)).toBe(before);
  // Xóa dữ liệu trình duyệt không làm thẻ đã khóa hoạt động lại với bản cũ.
  await page.evaluate(() => {
    localStorage.clear();
    window.dispatchEvent(new Event("focus"));
  });
  await expect(page.getByTestId("inactive-tab")).toBeVisible();
  expect(await stored(page)).toBe("");
});

test("bộ nhớ trình duyệt đầy: báo ngay, thẻ khóa vẫn tải được bản chưa lưu", async ({ page, context }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Mở dự án mẫu" }).click();
  await expect.poll(() => stored(page)).not.toBe("");
  await page.evaluate(() => {
    let chunk = "x".repeat(1_000_000);
    for (let i = 0; chunk.length > 0; ) {
      try {
        localStorage.setItem(`day-${i}`, chunk);
        i++;
      } catch {
        chunk = chunk.slice(0, Math.floor(chunk.length / 2));
      }
    }
  });
  const name = `Tên dài ${"a".repeat(200)}`;
  await page.getByRole("textbox", { name: "Tên dự án" }).fill(name);
  await expect(page.getByText("Trình duyệt không lưu được thay đổi")).toBeVisible();
  // Chừa chỗ để thẻ mới ghi được quyền.
  await page.evaluate(() => localStorage.removeItem("day-0"));
  const second = await context.newPage();
  await second.goto("/");
  await expect(page.getByTestId("inactive-tab")).toBeVisible();
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /Lưu file JSON/ }).click()]);
  expect(readFileSync(await download.path(), "utf8")).toContain(name);
});
