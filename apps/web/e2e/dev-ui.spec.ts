import { expect, test } from "@playwright/test";

test.describe("/dev/ui: design system", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/dev/ui/");
  });

  test("trạng thái luôn có chữ, không chỉ màu", async ({ page }) => {
    const status = page.locator("#status");
    for (const text of ["ĐẠT", "ĐẠT · sát ngưỡng", "KHÔNG ĐẠT", "Không xét"]) {
      await expect(status.getByText(text, { exact: true })).toBeVisible();
    }
  });

  test("thẻ kết luận: tỷ lệ vi-VN và mức sát ngưỡng", async ({ page }) => {
    const dk2 = page.locator('[data-check="ĐK2"]');
    await expect(dk2).toHaveAttribute("data-status", "near");
    await expect(dk2).toContainText("97,9%");
    await expect(page.locator('[data-check="ĐK3"]')).toHaveAttribute("data-status", "fail");
  });

  test("ô nhập nhận dấu phẩy thập phân và quy đổi đơn vị chỉ ở UI", async ({ page }) => {
    const hc = page.getByLabel("Chiều dày tấm");
    await hc.fill("0,27");
    await expect(page.getByTestId("internal-values")).toContainText("h_c = 0.27 m");
    await hc.fill("0.15");
    await expect(hc).toHaveAttribute("aria-invalid", "true");
    await expect(page.getByText("Ngoài khoảng cho phép 0,18 – 0,35")).toBeVisible();

    const tg = page.getByLabel("Gradient nhiệt");
    await expect(tg).toHaveValue("0,86");
    await tg.fill("0,9");
    await expect(page.getByTestId("internal-values")).toContainText("T_g = 90 °C/m");
  });

  test("nơi gọi bỏ qua giá trị lỗi: ô vẫn giữ chữ đang gõ, lõi không nhận giá trị lỗi", async ({ page }) => {
    await page.getByRole("tab", { name: "Nền đất" }).click();
    const e0 = page.getByLabel("Mô đun nền");
    await e0.fill("40");
    await expect(page.getByTestId("e0-value")).toHaveText("E_0 đưa vào lõi = 40");
    await e0.fill("0,");
    await expect(e0).toHaveValue("0,");
    await e0.fill("4a");
    await expect(e0).toHaveValue("4a");
    await expect(e0).toHaveAttribute("aria-invalid", "true");
    await expect(page.getByTestId("e0-value")).toHaveText("E_0 đưa vào lõi = 40");
  });

  test("một dấu chấm và 3 chữ số: nhắc cách hiểu", async ({ page }) => {
    const fr = page.getByLabel("Cường độ kéo uốn");
    await fr.fill("4.500");
    await expect(page.getByText("Hiểu là 4,5 (dấu chấm là dấu thập phân)")).toBeVisible();
  });

  test("lõi tccs39 chạy trong trình duyệt: 13 bảng tra qua schema, chỉ bảng đo võng chờ soát", async ({ page }) => {
    const rows = page.getByTestId("core-data-table").locator("tbody tr");
    await expect(rows).toHaveCount(13);
    // P6: deflection-processing chờ kỹ sư soát; soát xong thì trở lại 0.
    await expect(rows.filter({ hasText: "Chưa soát" })).toHaveCount(1);
    await expect(rows.filter({ hasText: "Chưa soát" })).toContainText("đo võng");
  });

  test("công tắc Giảm hiệu ứng đặt data-fx, ghi nhớ và áp cả trang không có công tắc", async ({ page }) => {
    await page.getByText("Giảm hiệu ứng").click();
    await expect(page.locator("html")).toHaveAttribute("data-fx", "reduced");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-fx", "reduced");
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-fx", "reduced");
  });

  test("thanh tỷ lệ và ô nhập có tên cho trình đọc màn hình", async ({ page }) => {
    await expect(page.getByRole("meter", { name: "Tỷ lệ sử dụng ĐK3" })).toHaveAttribute("aria-valuenow", "106.4");
    await expect(page.getByRole("region", { name: "Nhập liệu" })).toBeVisible();
    const hc = page.getByLabel("Chiều dày tấm");
    await expect(hc).toHaveAccessibleDescription(/^m/);
  });

  test("không lỗi console", async ({ page }) => {
    const errors: string[] = [];
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    await page.reload();
    await page.waitForLoadState("networkidle");
    expect(errors).toEqual([]);
  });
});
