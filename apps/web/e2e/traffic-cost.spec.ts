import { expect, test, type Page } from "@playwright/test";

/* Quy đổi trục xe của đoạn → phương án tự nhận số; sổ đơn giá → chi phí /m². Số nhập kiểu Việt Nam. */
const field = (page: Page, name: string) => page.locator(`input[name="${name}"]`);
const crumb = (page: Page, name: string) => page.getByRole("navigation", { name: "Đường dẫn" }).getByRole("link", { name });

async function openSample(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Mở dự án mẫu" }).click();
  await page.getByRole("link", { name: /Đoạn 1/ }).click();
}

test("nhập phổ trục, N_e khớp G6, phương án mới tự nhận trục đơn nặng nhất", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Dự án mới" }).click();
  await page.getByRole("button", { name: "Thêm đoạn" }).click();
  await page.getByRole("link", { name: "Lập bảng quy đổi" }).click();
  await field(page, "ADTT").fill("300");
  await field(page, "gr").fill("5");
  await page.getByTestId("suggest-kch").getByRole("button", { name: "Điền 0,5", exact: true }).click();
  await field(page, "kch").fill("0,55");
  await field(page, "fL").fill("1");
  await field(page, "designLife").fill("20");
  await field(page, "eta").fill("0,35");
  await page.getByLabel("Cách lấy phổ trục").selectOption({ label: "Phổ trục cân xe (p, P và n/3000)" });
  const results = page.getByTestId("traffic-results");
  await expect(results).toContainText("n/3000");
  await field(page, "nPer3000").fill("1");
  const groups = [["40", "60"], ["35", "100"], ["20", "120"], ["5", "150"]] as const;
  for (const [i, [p, P]] of groups.entries()) {
    await page.getByRole("button", { name: "Thêm nhóm trục" }).click();
    await field(page, `axleSpectrum.${i}.p`).fill(p);
    await field(page, `axleSpectrum.${i}.P`).fill(P);
  }
  await expect(results).toHaveAttribute("data-state", "ok");
  const Ne = Number(await page.getByTestId("traffic-ne").getAttribute("data-value"));
  expect(Math.abs(Ne / 25711811.816872355 - 1)).toBeLessThan(1e-3);
  await expect(page.getByTestId("traffic-max-axle")).toHaveText("150 kN");

  // Σp thiếu: cảnh báo; gõ sai: ẩn kết quả.
  await field(page, "axleSpectrum.0.p").fill("30");
  await expect(page.getByTestId("traffic-sum-warning")).toBeVisible();
  await field(page, "axleSpectrum.0.p").fill("4x");
  await expect(results).toHaveAttribute("data-state", "error");
  await field(page, "axleSpectrum.0.p").fill("40");
  await expect(results).toHaveAttribute("data-state", "ok");

  await crumb(page, "Đoạn 1").click();
  await page.getByRole("button", { name: "Thêm phương án" }).click();
  await expect(page.getByTestId("traffic-link")).toHaveAttribute("data-linked", "true");
  await expect(page.locator('[data-linked="maxAxleLoad"]')).toContainText("150");
  await page.getByRole("button", { name: "Chuyển sang nhập tay" }).click();
  await expect(field(page, "maxAxleLoad")).toHaveValue("150");
});

test("sửa bảng trục xe của đoạn thì phương án mẫu đổi kết quả theo", async ({ page }) => {
  await openSample(page);
  const row = page.getByTestId("alternative-list").locator("tbody tr").first();
  await expect(row).toContainText("97,9%");
  await page.getByRole("link", { name: "Mở bảng quy đổi" }).click();
  await expect(page.getByTestId("traffic-ne")).toContainText("6.349.627");
  await field(page, "vehicleMix.0.axles").fill("30, 65");
  await expect(page.getByTestId("traffic-results")).toHaveAttribute("data-state", "error");
  await field(page, "vehicleMix.0.axles").fill("30 + 65");
  await field(page, "ADTT").fill("1.200");
  await field(page, "ADTT").blur();
  await expect(field(page, "ADTT")).toHaveValue("1.200");
  await crumb(page, "Đoạn 1").click();
  await expect(row).not.toContainText("97,9%");
  await expect(row).toContainText("KHÔNG ĐẠT");
});

test("tạo đơn giá từ công tác chưa gán, nhập giá, ra chi phí /m² và giữ khi tải lại trang", async ({ page }) => {
  await openSample(page);
  await page.getByRole("link", { name: /PA1/ }).click();
  await expect(page.getByTestId("cost-progress")).toContainText("Đã có đơn giá cho 0/");
  const works = await page.getByTestId("cost-table").locator("tbody tr").count();
  await page.getByRole("button", { name: "Tạo đơn giá cho công tác chưa gán" }).click();
  await expect(page.getByTestId("price-items").getByText("Chưa dùng được")).toHaveCount(works);
  for (let i = 0; i < works; i++) {
    // Dòng 2 gõ có nhóm hàng nghìn rồi đánh dấu ngay: bố cục không được nhảy làm trượt cú bấm.
    await field(page, `items.${i}.unitPrice`).fill(["2.285.556", "170.000"][i] ?? "0");
    await page.getByLabel("Giá giả định").nth(i).check();
  }
  await expect(page.getByText("Chưa dùng được")).toHaveCount(0);
  await page.goBack();
  // h_c = 0,24 m: BTXM 0,24 × 2.285.556 + ván khuôn 0,24 × (5/12 + 1/100) × 170.000 = 565.941 đ/m².
  await expect(page.getByTestId("cost-total")).toContainText("565.941");
  await expect(page.getByTestId("cost-panel")).toContainText("SƠ BỘ");
  await page.getByLabel("Khối lượng BTXM tính theo").selectOption({ label: "h_tk = h_c + 6 mm" });
  await expect(page.getByTestId("cost-total")).toContainText("580.090");
  await field(page, "slab.fr").fill("4,5");
  await expect(page.getByTestId("cost-total")).toHaveCount(0);
  await field(page, "slab.fr").fill("5");
  await page.reload();
  await expect(page.getByTestId("cost-total")).toContainText("580.090");
  await crumb(page, "Đoạn 1").click();
  await expect(page.getByTestId("alternative-cost")).toContainText("580.090 đ · sơ bộ");
});

test("dùng đơn giá mẫu: chỉ gán công tác đúng vật liệu, đủ giá thì ra tổng sơ bộ", async ({ page }) => {
  await openSample(page);
  await page.getByRole("link", { name: /PA1/ }).click();
  await expect(page.getByTestId("cost-progress")).toContainText("Đã có đơn giá cho 0/");
  const works = await page.getByTestId("cost-table").locator("tbody tr").count();
  await page.getByRole("button", { name: "Dùng đơn giá mẫu (tạm tính)" }).click();
  // Dự án mẫu chưa khai báo vật liệu móng dưới.
  await expect(page.getByTestId("cost-progress")).toContainText(`Đã có đơn giá cho ${works - 1}/${works}`);
  await expect(page.getByTestId("cost-total")).toHaveCount(0);
  await expect(page.getByTestId("reference-price-note")).toContainText("Tạm tính");
  await expect(page.getByRole("button", { name: "Dùng đơn giá mẫu (tạm tính)" })).toHaveCount(0);
  await page.reload();
  await expect(page.getByTestId("cost-progress")).toContainText(`Đã có đơn giá cho ${works - 1}/${works}`);
  // Người dùng tự chọn đơn giá CPĐD có sẵn trong sổ cho lớp móng dưới.
  await page.getByTestId("cost-table").locator("tr", { hasText: "Móng dưới lớp 1" }).getByRole("combobox").selectOption({ label: "Móng dưới CPĐD, K ≥ 0,98 (dày 15 cm)" });
  await expect(page.getByTestId("cost-total")).toContainText("963.");
  await expect(page.getByTestId("cost-panel")).toContainText("SƠ BỘ");
});
