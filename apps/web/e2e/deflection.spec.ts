import { expect, test, type Page } from "@playwright/test";

/* P6 (KB3): bảng đo võng của đoạn → E_t từng đoạn đồng nhất → kiểm toán theo đoạn bất lợi nhất.
   Đoạn 2 của dự án mẫu là golden G7 trường hợp A (số liệu giả định): E_t 213,5 / 131,7 / 185,8 MPa, ĐK1 89,6%. */
const LABEL = /chưa đối chiếu hồ sơ thực tế/i;

async function openRehab(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Mở dự án mẫu" }).click();
  await page.getByRole("link", { name: /Đoạn 2/ }).click();
  await expect(page.getByTestId("unverified")).toContainText("TCVN 8867:2025");
}

const et = (page: Page, section: string) =>
  page.getByTestId("deflection-sections").locator(`tr[data-section="${section}"] td[data-value]`).getAttribute("data-value").then(Number);

test("bảng đo võng mẫu: E_t ba đoạn khớp số tính độc lập, có nhãn chưa đối chiếu", async ({ page }) => {
  await openRehab(page);
  await page.getByRole("link", { name: "Mở bảng đo võng" }).click();
  await expect(page.getByTestId("deflection-results")).toHaveAttribute("data-state", "ok");
  await expect(page.getByTestId("unverified")).toContainText(LABEL);
  await expect(page.getByTestId("unverified")).toContainText("TCVN 8867:2025");
  for (const [name, value] of [["Đoạn 1", 213.533], ["Đoạn 2", 131.7184], ["Đoạn 3", 185.7833]] as const) {
    expect(Math.abs((await et(page, name)) / value - 1)).toBeLessThan(1e-3);
  }
  await expect(page.getByTestId("deflection-chart").locator("svg")).toBeVisible();
});

test("gợi ý ranh giới chỉ áp dụng khi kỹ sư bấm; loại điểm đo thì E_t đổi", async ({ page }) => {
  await openRehab(page);
  await page.getByRole("link", { name: "Mở bảng đo võng" }).click();
  await page.locator('input[name="boundaries"]').fill("");
  await page.locator('input[name="boundaries"]').blur();
  await expect(page.getByTestId("deflection-sections").locator("tbody tr")).toHaveCount(1);
  await page.getByRole("button", { name: "Dùng ranh giới gợi ý" }).click();
  await expect(page.getByTestId("boundary-suggestion")).toContainText("đang dùng");
  expect(await page.getByTestId("deflection-sections").locator("tbody tr").count()).toBeGreaterThan(1);
  const before = await et(page, "Đoạn 1");
  await page.getByRole("checkbox", { name: "Loại điểm đo 1 khỏi tính toán" }).check();
  await expect.poll(() => et(page, "Đoạn 1")).not.toBe(before);
});

test("dán số liệu từ Excel: dòng sai thì không nhận, đúng thì tính được", async ({ page }) => {
  page.on("dialog", (d) => void d.accept());
  await openRehab(page);
  await page.getByRole("link", { name: "Mở bảng đo võng" }).click();
  const box = page.getByLabel(/Dán từ Excel/);
  await box.fill("Km0+000\tx\t27");
  await page.getByRole("button", { name: "Nhận số liệu" }).click();
  await expect(page.getByText("Dòng 1: độ võng “x” không đọc được")).toBeVisible();
  await box.fill(`Lý trình\tĐộ võng\tNhiệt độ\n${[40, 42, 44, 41, 43].map((w, i) => `Km0+${i}00\t${w},5\t30`).join("\n")}`);
  await page.getByRole("button", { name: "Nhận số liệu" }).click();
  await expect(page.getByTestId("deflection-points")).toContainText("5 điểm");
  await expect(page.getByTestId("deflection-results")).toHaveAttribute("data-state", "ok");
  await page.reload();
  await expect(page.getByTestId("deflection-points")).toContainText("5 điểm");
});

test("phương án: kiểm toán mọi đoạn, chỉ rõ đoạn bất lợi nhất, không nhập E_t bằng tay", async ({ page }) => {
  await openRehab(page);
  await page.getByRole("link", { name: /PA1/ }).click();
  await expect(page.getByTestId("unverified")).toContainText(LABEL);
  await expect(page.getByTestId("old-asphalt-source")).toBeVisible();
  await expect(page.locator('input[name="E0"]')).toHaveCount(0);
  const rows = page.getByTestId("section-checks").locator("tbody tr");
  await expect(rows).toHaveCount(3);
  await expect(page.getByTestId("section-checks").locator('tr[data-governing="true"]')).toHaveAttribute("data-section", "Đoạn 2");
  await expect(page.getByTestId("results")).toContainText("89,6%");
});

test("xuất hồ sơ cải tạo: nhãn chỉ hiện trên màn hình, thuyết minh có phụ lục số liệu đo, tải được Word và Excel", async ({ page }) => {
  await openRehab(page);
  await page.getByRole("link", { name: /PA1/ }).click();
  await page.getByRole("link", { name: "Xuất hồ sơ" }).click();
  await expect(page.getByTestId("unverified")).toContainText(LABEL);
  const memo = page.getByTestId("report-page");
  await expect(memo).toContainText("Phụ lục C. Số liệu đo võng mặt đường nhựa cũ");
  await expect(memo).toContainText("Đoạn bất lợi nhất: Đoạn 2");
  await expect(memo).not.toContainText(LABEL);
  for (const [button, ext] of [["Tải Word", "docx"], ["Tải Excel thẩm tra", "xlsx"]] as const) {
    const [d] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: button }).click()]);
    expect(d.suggestedFilename()).toMatch(new RegExp(`\\.${ext}$`));
  }
});

test("đổi phương pháp đo rồi đổi lại không mất cách hiệu chỉnh; lỗi ranh giới không kẹt lại", async ({ page }) => {
  await openRehab(page);
  await page.getByRole("link", { name: "Mở bảng đo võng" }).click();
  const before = await et(page, "Đoạn 1");
  const method = page.getByLabel("Phương pháp đo");
  await method.selectOption({ index: 1 });
  await expect(page.getByLabel("Tổng chiều dày lớp nhựa cũ")).toHaveCount(0);
  await method.selectOption({ index: 2 });
  await expect.poll(() => et(page, "Đoạn 1")).toBe(before);
  await page.locator('input[name="boundaries"]').fill("abc");
  await expect(page.getByTestId("deflection-results")).not.toHaveAttribute("data-state", "ok");
  await page.getByRole("button", { name: "Xóa điểm đo 1", exact: true }).click();
  await expect(page.getByTestId("deflection-results")).toHaveAttribute("data-state", "ok");
});
