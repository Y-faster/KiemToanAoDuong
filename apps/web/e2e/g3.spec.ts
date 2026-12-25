import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/*
 * Nghiệm thu P3 (docs/plan.md): nhập case G3 (bảng tính hiện hành) qua giao diện, kết quả hiển thị khớp golden.
 * Số nhập theo kiểu Việt Nam (dấu phẩy thập phân), T_g theo °C/cm như bảng tính.
 */
const G3 = JSON.parse(readFileSync(join(import.meta.dirname, "..", "..", "..", "packages", "tccs39", "test", "golden", "G3-sheet-current.json"), "utf8")) as {
  expected: Record<string, { value: number | string }>;
};
const expected = (k: string): number => {
  const v = G3.expected[k]?.value;
  if (typeof v !== "number") throw new Error(`G3 thiếu ${k}`);
  return v;
};

async function newAlternative(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Dự án mới" }).click();
  await page.getByLabel("Tên dự án").fill("Dự án mẫu E2E");
  await page.getByRole("button", { name: "Thêm đoạn" }).click();
  await page.getByRole("button", { name: "Thêm phương án" }).click();
  await expect(page.getByTestId("alternative-form")).toBeVisible();
}

const field = (page: Page, name: string) => page.locator(`input[name="${name}"]`);

async function enterG3(page: Page) {
  await page.getByLabel("Cấp đường").selectOption({ label: "Cấp III" });
  await page.getByLabel("Loại lề").selectOption({ label: "Lề gia cố cùng chiều dày tấm" });
  await field(page, "Ne").fill("6349626,909776813");
  await field(page, "gammaR").fill("1,13");
  await field(page, "Pm").fill("180");
  await field(page, "designLife").fill("20");
  await field(page, "eta").fill("0,35");
  await field(page, "maxAxleLoad").fill("140");
  await field(page, "carriagewayWidth").fill("12");

  await field(page, "slab.hc").fill("0,24");
  await field(page, "slab.fr").fill("5");
  await field(page, "slab.muC").fill("0,15");
  await page.getByLabel("Loại cốt liệu").selectOption({ label: "Granit" });
  await field(page, "Tg").fill("0,92");
  await field(page, "L").fill("4,5");
  await field(page, "B").fill("3,5");

  await page.getByLabel("Loại móng trên").selectOption({ label: "CPĐD gia cố xi măng" });
  await field(page, "base.hb").fill("0,18");
  await field(page, "base.Eb").fill("1300");
  await field(page, "base.muB").fill("0,2");

  await page.getByRole("button", { name: "Thêm lớp móng dưới" }).click();
  await field(page, "subbaseLayers.0.h").fill("0,15");
  await field(page, "subbaseLayers.0.E").fill("260");
  await field(page, "E0").fill("40");
}

async function ratioOf(page: Page, code: string): Promise<number> {
  const attr = await page.locator(`[data-check="${code}"] [data-ratio]`).getAttribute("data-ratio");
  return Number(attr);
}

test.describe("P3: nhập G3 qua giao diện ra đúng kết quả", () => {
  test("ĐK1 97,9%, ĐK2 90,7%, đạt cường độ và cấu tạo", async ({ page }) => {
    const errors: string[] = [];
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    page.on("pageerror", (e) => errors.push(e.message));
    await newAlternative(page);
    await expect(page.getByTestId("overall")).toContainText("Chưa đủ dữ liệu");
    await enterG3(page);

    const results = page.getByTestId("results");
    await expect(results).toHaveAttribute("data-overall", "pass");
    const dk1 = page.locator('[data-check="ĐK1"]');
    const dk2 = page.locator('[data-check="ĐK2"]');
    await expect(dk1).toContainText("97,9%");
    await expect(dk1).toHaveAttribute("data-status", "near");
    await expect(dk2).toContainText("90,7%");
    await expect(dk2).toHaveAttribute("data-status", "pass");
    await expect(page.locator('[data-check="ĐK3"]')).toHaveAttribute("data-status", "na");
    // Sai số 0,1% so với golden (giá trị đầy đủ, không phải chữ đã làm tròn).
    expect(Math.abs((await ratioOf(page, "ĐK1")) / expected("dk1Ratio") - 1)).toBeLessThan(1e-3);
    expect(Math.abs((await ratioOf(page, "ĐK2")) / expected("dk2Ratio") - 1)).toBeLessThan(1e-3);
    await expect(page.getByTestId("traffic-class")).toHaveText("Nặng");
    await expect(page.getByTestId("h-design")).toHaveText("0,246 m");
    await expect(page.getByTestId("strength-ok")).toContainText("ĐẠT");

    await expect(page.getByTestId("constructive-ok")).toContainText("ĐẠT CẤU TẠO");
    await expect(page.locator('[data-check="interlayerCheck"]')).toHaveAttribute("data-status", "not-required");

    // Chưa nhập vệt rải: khe dọc giả chưa đánh giá, có cảnh báo PAVING-WIDTH.
    await page.getByRole("tab", { name: "Khe nối" }).click();
    await expect(page.getByTestId("joints")).toContainText("Chưa đánh giá");
    // Mỗi dòng khe nối tìm được dòng truy vết của lõi (căn cứ, nguồn gốc); lõi đổi ký hiệu thì test này báo.
    await expect(page.getByTestId("joints").locator("[data-provenance]")).toHaveCount(10);
    await page.getByRole("tab", { name: /Cảnh báo/ }).click();
    await expect(page.locator('[data-code="PAVING-WIDTH"]')).toBeVisible();
    await field(page, "pavingWidth").fill("3,5");
    await expect(page.locator('[data-code="PAVING-WIDTH"]')).toHaveCount(0);
    await page.getByRole("tab", { name: "Khe nối" }).click();
    await expect(page.getByTestId("joints")).toContainText("Không cần");

    // Danh sách phương án của đoạn hiển thị cùng kết luận.
    await page.getByRole("navigation", { name: "Đường dẫn" }).getByRole("link", { name: "Đoạn 1" }).click();
    const row = page.getByTestId("alternative-list").locator('[data-alternative="Phương án 1"]');
    await expect(row).toContainText("97,9%");
    await expect(row).toContainText("ĐẠT");
    expect(errors).toEqual([]);
  });

  test("gõ sai: ô đỏ, không đưa vào lõi, kết quả tạm ẩn đến khi sửa", async ({ page }) => {
    await newAlternative(page);
    await enterG3(page);
    await expect(page.getByTestId("results")).toHaveAttribute("data-overall", "pass");
    const hc = field(page, "slab.hc");
    await hc.fill("0,2a");
    await expect(hc).toHaveAttribute("aria-invalid", "true");
    await expect(page.getByTestId("results")).toHaveAttribute("data-overall", "error");
    await expect(page.getByTestId("results")).toContainText("Chiều dày tấm h_c");
    await hc.fill("0,24");
    await expect(page.locator('[data-check="ĐK1"]')).toContainText("97,9%");
  });

  test("gợi ý nhập: hiện số tra bảng theo cấp đường, nút điền nhanh đưa giá trị vào ô", async ({ page }) => {
    await newAlternative(page);
    await enterG3(page);
    await expect(page.getByTestId("suggest-gammaR")).toContainText("1,08 – 1,13");
    await expect(page.getByTestId("suggest-slab.hc")).toContainText("0,24 – 0,27 m");
    const tg = field(page, "Tg");
    await tg.fill("");
    await expect(page.getByTestId("results")).toHaveAttribute("data-overall", "incomplete");
    await page.getByTestId("suggest-Tg").getByRole("button", { name: "Điền Nam 0,92" }).click();
    await expect(tg).toHaveValue("0,92");
    await expect(page.locator('[data-check="ĐK1"]')).toContainText("97,9%");
    // Gõ sai rồi bấm điền đúng giá trị đang dùng: ô phải hiện lại số, hết đỏ.
    await tg.fill("abc");
    await expect(tg).toHaveAttribute("aria-invalid", "true");
    await page.getByTestId("suggest-Tg").getByRole("button", { name: "Điền Nam 0,92" }).click();
    await expect(tg).toHaveValue("0,92");
    await expect(tg).toHaveAttribute("aria-invalid", "false");
    await expect(page.getByTestId("results")).toHaveAttribute("data-overall", "pass");
  });

  test("xóa trắng ô bắt buộc: báo còn thiếu, không giữ số cũ khi mở lại", async ({ page }) => {
    await newAlternative(page);
    await enterG3(page);
    await field(page, "E0").fill("");
    await expect(page.getByTestId("results")).toHaveAttribute("data-overall", "incomplete");
    await expect(page.getByTestId("results")).toContainText("Mô đun đàn hồi nền E_0");
    await page.getByRole("navigation", { name: "Đường dẫn" }).getByRole("link", { name: "Đoạn 1" }).click();
    await page.getByRole("link", { name: "Phương án 1" }).click();
    await expect(field(page, "E0")).toHaveValue("");
  });

  test("xóa một lớp móng dưới không bỏ lỗi của lớp còn lại", async ({ page }) => {
    await newAlternative(page);
    await enterG3(page);
    await page.getByRole("button", { name: "Thêm lớp móng dưới" }).click();
    await field(page, "subbaseLayers.1.h").fill("0,1");
    await field(page, "subbaseLayers.1.E").fill("200");
    await field(page, "subbaseLayers.0.E").fill("26o");
    await expect(page.getByTestId("results")).toHaveAttribute("data-overall", "error");
    await page.getByRole("button", { name: "Xóa lớp 2" }).click();
    await expect(field(page, "subbaseLayers.0.E")).toHaveValue("26o");
    await expect(page.getByTestId("results")).toHaveAttribute("data-overall", "error");
    await field(page, "subbaseLayers.0.E").fill("260");
    await expect(page.locator('[data-check="ĐK1"]')).toContainText("97,9%");
  });

  test("lưu file JSON có phiên bản lõi, bảng tra; mở lại ra đúng kết quả", async ({ page }) => {
    await newAlternative(page);
    await enterG3(page);
    await page.getByRole("navigation", { name: "Đường dẫn" }).getByRole("link", { name: "Dự án mẫu E2E" }).click();
    const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Lưu file JSON" }).click()]);
    expect(download.suggestedFilename()).toBe("du-an-mau-e2e.kcad.json");
    const path = await download.path();
    const saved = JSON.parse(readFileSync(path, "utf8")) as { engine: { coreVersion: string; data: Array<{ id: string; dataVersion: string }> } };
    expect(saved.engine.coreVersion).toMatch(/^\d+\.\d+\.\d+\+/);
    expect(saved.engine.data.length).toBe(12);

    // Mở lại trong trình duyệt khác (không còn dữ liệu cũ).
    const fresh = await page.context().browser()?.newPage();
    if (fresh === undefined) throw new Error("không mở được trang mới");
    await fresh.goto("/");
    await fresh.getByTestId("open-file").setInputFiles(path);
    await expect(fresh.getByTestId("notice").filter({ hasText: "Đã mở" })).toContainText("Cùng phiên bản lõi và bảng tra");
    await fresh.getByRole("link", { name: /Đoạn 1/ }).click();
    await expect(fresh.getByTestId("alternative-list").locator('[data-alternative="Phương án 1"]')).toContainText("97,9%");
    await fresh.close();
  });

  test("dự án mẫu mở được và cho cùng kết quả G3", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Mở dự án mẫu" }).click();
    await page.getByRole("link", { name: /Đoạn 1/ }).click();
    await page.getByRole("link", { name: /PA1/ }).click();
    await expect(page.locator('[data-check="ĐK1"]')).toContainText("97,9%");
    await expect(page.locator('[data-check="ĐK2"]')).toContainText("90,7%");
  });
});
