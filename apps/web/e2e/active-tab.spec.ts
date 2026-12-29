import { expect, test } from "@playwright/test";

const KEY = "kiemtoan.workspace.v1";

test("mở app ở hai thẻ: thẻ cũ khóa, không ghi đè; dùng lại thẻ cũ thì nhận dữ liệu mới nhất", async ({ page: first, context }) => {
  await first.goto("/");
  await first.getByRole("button", { name: "Mở dự án mẫu" }).click();
  await first.getByRole("textbox", { name: "Tên dự án" }).fill("Dự án thẻ một");

  const second = await context.newPage();
  await second.goto("/");
  await expect(second.getByText("Dự án thẻ một")).toBeVisible();
  await expect(first.getByTestId("inactive-tab")).toBeVisible();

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
