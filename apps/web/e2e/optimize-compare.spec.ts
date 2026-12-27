import { expect, test, type Page } from "@playwright/test";

/* P4: tối ưu quanh dự án mẫu G3 (quy mô Nặng) → đơn giá → phương án rẻ nhất → lưu → so sánh và độ nhạy. */
const field = (page: Page, name: string) => page.locator(`input[name="${name}"]`);
const crumb = (page: Page, name: string) => page.getByRole("navigation", { name: "Đường dẫn" }).getByRole("link", { name });

test("tối ưu: thiếu giá thì báo, đủ giá thì xếp hạng, lưu phương án và so sánh", async ({ page }) => {
  const failures: string[] = [];
  page.on("pageerror", (e) => failures.push(e.message));
  await page.goto("/");
  await page.getByRole("button", { name: "Mở dự án mẫu" }).click();
  await page.getByRole("link", { name: /Đoạn 1/ }).click();
  await page.getByRole("link", { name: "Tối ưu" }).click();
  // Dự án mẫu chưa khai báo vật liệu móng dưới: phải chọn thì mới kiểm tra được chiều dày theo Điều 5.2.6.
  await expect(page.getByTestId("search-space")).toContainText("chọn vật liệu");
  await page.getByTestId("search-space").getByLabel("Vật liệu").selectOption({ label: "Vật liệu hạt" });
  // f_r,min = 5 MPa (Nặng): chỉ gợi ý 5 và 5,5; móng dưới bắt buộc nên không xét bỏ lớp.
  await expect(page.getByLabel(/^4,5 \(E_c/)).toHaveCount(0);
  await expect(page.getByLabel(/^5 \(E_c/)).toBeChecked();
  await expect(page.getByLabel("Xét cả phương án bỏ lớp này")).not.toBeChecked();
  await expect(page.getByTestId("grid-size")).toContainText("1.056");

  await page.getByRole("button", { name: "Chạy tối ưu" }).click();
  await expect(page.getByTestId("unpriced")).toContainText("THIẾU ĐƠN GIÁ");
  await expect(page.getByTestId("top-plans")).toHaveCount(0);
  await page.getByRole("button", { name: "Tạo đơn giá cho công tác chưa gán" }).click();

  // Đơn giá giả định cho phép tính: BTXM theo f_r, móng; công tác khác 0 đ.
  const items = page.getByTestId("price-items");
  await expect(items.getByText("Chưa dùng được").first()).toBeVisible();
  const count = await page.getByLabel("Giá giả định").count();
  for (let i = 0; i < count; i++) {
    const name = await page.getByLabel(/^Tên công tác/).nth(i).inputValue();
    const price = /f_r = 5 MPa/.test(name) ? "2.285.556" : /f_r = 5,5/.test(name) ? "2.334.167" : /^Móng trên/.test(name) ? "1.124.713" : /^Móng dưới/.test(name) ? "982.778" : "0";
    await field(page, `items.${i}.unitPrice`).fill(price);
    await page.getByLabel("Giá giả định").nth(i).check();
  }
  await page.goBack();

  // Khoảng tìm chưa lưu vào dự án nên quay lại phải chọn lại vật liệu.
  await page.getByTestId("search-space").getByLabel("Vật liệu").selectOption({ label: "Vật liệu hạt" });
  await field(page, "maxRatio").fill("95");
  await page.getByTestId("suggest-stressPm").getByRole("button", { name: "Điền 240 kN" }).click();
  await page.getByRole("button", { name: "Chạy tối ưu" }).click();
  const top = page.getByTestId("top-plans").locator("tbody tr");
  await expect(top).toHaveCount(10);
  await expect(page.getByTestId("unpriced")).toHaveCount(0);
  await expect(page.getByTestId("optimize-results")).toContainText("SƠ BỘ");
  await expect(top.first()).toContainText(/Bền vững|Nhạy cảm/);
  const best = await top.first().getAttribute("data-plan");

  // Bấm một điểm trên biểu đồ: hiện phương án đã chọn.
  const svg = page.getByTestId("scatter").locator("svg");
  await svg.scrollIntoViewIfNeeded();
  const dot = await svg.locator("circle").last().boundingBox();
  if (dot === null) throw new Error("biểu đồ không có điểm");
  await page.mouse.click(dot.x + dot.width / 2, dot.y + dot.height / 2);
  await expect(page.getByTestId("picked-plan")).toBeVisible();

  // Đổi khoảng tìm: kết quả cũ bị đánh dấu, không lưu được; trả lại thì vẫn phải chạy lại.
  await field(page, "hc.to").fill("0,3");
  await expect(page.getByTestId("optimize-results")).toHaveAttribute("data-stale", "true");
  await expect(top.first().getByRole("button", { name: "Lưu thành phương án" })).toBeDisabled();
  await page.getByRole("button", { name: "Chạy tối ưu" }).click();
  await expect(page.getByTestId("optimize-results")).toHaveAttribute("data-stale", "false");
  await expect(top.first()).toHaveAttribute("data-plan", best ?? "");
  const cost = (await top.first().locator("td").nth(6).textContent()) ?? "";
  await top.first().getByRole("button", { name: "Lưu thành phương án" }).click();
  await expect(top.first().getByRole("link", { name: "Đã lưu, mở phương án" })).toBeVisible();

  await crumb(page, "Đoạn 1").click();
  const list = page.getByTestId("alternative-list").locator("tbody tr");
  await expect(list).toHaveCount(2);
  // Chi phí ở màn hình tối ưu trùng chi phí của phương án đã lưu.
  await expect(list.nth(1)).toContainText(cost);
  await expect(list.nth(1)).toContainText("ĐẠT");

  await page.getByRole("link", { name: "So sánh" }).click();
  await expect(page.getByTestId("compare-cost")).toContainText(cost);
  await expect(page.getByTestId("compare-ratio")).toContainText("97,9%");
  await field(page, "margin").fill("10");
  const fr = page.getByTestId("sensitivity-table").locator('[data-parameter="slab.fr"]');
  await expect(fr).toContainText("KHÔNG ĐẠT");
  await page.getByTestId("compare-pick").getByRole("checkbox").first().uncheck();
  await expect(page.getByTestId("compare-table")).toHaveCount(0);
  expect(failures).toEqual([]);
});

test("gõ sai khoảng tìm thì không chạy; điện thoại không tràn ngang", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("button", { name: "Mở dự án mẫu" }).click();
  await page.getByRole("link", { name: /Đoạn 1/ }).click();
  await page.getByRole("link", { name: "Tối ưu" }).click();
  await field(page, "hc.from").fill("0,2x");
  await expect(page.getByRole("button", { name: "Chạy tối ưu" })).toBeDisabled();
  await page.getByRole("button", { name: "Lấy lại khoảng gợi ý" }).click();
  await expect(field(page, "hc.from")).toHaveValue("0,24");
  // Lỗi của ô đã ẩn không được khóa nút chạy.
  const vary = page.getByLabel("Duyệt chiều dày móng dưới");
  await vary.check();
  await page.getByTestId("search-space").getByLabel("Vật liệu").selectOption({ label: "Vật liệu hạt" });
  await field(page, "hsb.E").fill("26x");
  await expect(page.getByRole("button", { name: "Chạy tối ưu" })).toBeDisabled();
  // Đổi vật liệu thì khoảng tìm đổi theo Điều 5.2.6.
  await page.getByTestId("search-space").getByLabel("Vật liệu").selectOption({ label: "Gia cố xi măng" });
  await expect(field(page, "hsb.from")).toHaveValue("0,15");
  await expect(field(page, "hsb.to")).toHaveValue("0,2");
  await vary.uncheck();
  // Lớp giữ nguyên của dự án mẫu chưa khai báo vật liệu: phải khai báo hoặc cho phép ngoài khoảng.
  await expect(page.getByTestId("search-space")).toContainText("Lớp móng dưới thứ 1");
  await page.getByLabel("Cho phép chiều dày móng ngoài khoảng sơ bộ").check();
  await expect(page.getByRole("button", { name: "Chạy tối ưu" })).toBeEnabled();
  await field(page, "hc.to").fill("0,2");
  await expect(page.getByTestId("search-space")).toContainText("từ ≤ đến");
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});
