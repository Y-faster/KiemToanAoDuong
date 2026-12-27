import { expect, test, type Page } from "@playwright/test";
import ExcelJS from "exceljs";
import JSZip from "jszip";
import { readFile } from "node:fs/promises";

/* P5: xuất hồ sơ. File tải về phải mở được và có số liệu đúng (G3: ĐK1 97,9%, ĐK2 90,7%). */
async function openReport(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Mở dự án mẫu" }).click();
  await page.getByRole("link", { name: /Đoạn 1/ }).click();
  await page.getByRole("link", { name: /PA1/ }).click();
  await page.getByRole("link", { name: "Xuất hồ sơ" }).click();
}

async function download(page: Page, button: string): Promise<{ name: string; bytes: Buffer }> {
  const [d] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: button }).click()]);
  return { name: d.suggestedFilename(), bytes: await readFile(await d.path()) };
}

test("xem trước đủ 8 mục, thông tin hồ sơ nhập vào hiện ngay và giữ khi tải lại trang", async ({ page }) => {
  await openReport(page);
  const memo = page.getByTestId("report-page");
  for (let i = 1; i <= 8; i++) await expect(memo.getByRole("heading", { name: new RegExp(`^${i}\\. `) })).toHaveCount(1);
  await expect(memo).toContainText("tỷ lệ sử dụng 97,9%");
  await expect(memo).toContainText("KẾT LUẬN: ĐẠT");
  // Lưu ý phần mềm chỉ hiện trên màn hình, không vào thuyết minh nộp.
  await expect(page.getByTestId("report-disclaimer")).toContainText("Phần mềm chỉ hỗ trợ tính toán");
  await expect(memo).not.toContainText(/phần mềm|lõi tính/i);
  await page.getByLabel("Đơn vị lập").fill("Đơn vị tư vấn mẫu");
  await page.getByLabel("Căn cứ thêm của dự án").fill("Hồ sơ khảo sát địa chất bước TKKT");
  await expect(memo).toContainText("Hồ sơ khảo sát địa chất bước TKKT");
  await page.reload();
  await expect(memo).toContainText("Đơn vị tư vấn mẫu");
});

test("tải Word: mở được, đủ số liệu, có hình mặt cắt", async ({ page }) => {
  await openReport(page);
  const { name, bytes } = await download(page, "Tải Word");
  expect(name).toMatch(/_thuyet-minh\.docx$/);
  const zip = await JSZip.loadAsync(bytes);
  const xml = (await zip.file("word/document.xml")?.async("string")) ?? "";
  const text = xml.replace(/<[^>]+>/g, "");
  expect(text.includes("tỷ lệ sử dụng 97,9%")).toBe(true);
  expect(text.includes("tỷ lệ sử dụng 90,7%")).toBe(true);
  expect(text.includes("Hình không nhúng được")).toBe(false);
  const png = Object.values(zip.files).find((f) => f.name.startsWith("word/media/") && f.name.endsWith(".png"));
  expect((await png?.async("uint8array"))?.length ?? 0).toBeGreaterThan(5000);
});

test("logo đơn vị lập: hiện ở đầu trang, vào Word kèm phông nhúng, giữ khi tải lại, bỏ được", async ({ page }) => {
  await openReport(page);
  const head = page.getByTestId("report-letterhead");
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  await page.getByLabel(/^Logo đầu trang/).setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: png });
  await expect(head.getByRole("img")).toHaveCount(1);
  const zip = await JSZip.loadAsync((await download(page, "Tải Word")).bytes);
  expect((await zip.file("word/header1.xml")?.async("string")) ?? "").toContain("<w:drawing>");
  expect((await zip.file("word/fontTable.xml")?.async("string")) ?? "").toContain("w:embedBold");
  await page.reload();
  await expect(head.getByRole("img")).toHaveCount(1);
  await page.getByRole("button", { name: "Bỏ logo" }).click();
  await expect(head.getByRole("img")).toHaveCount(0);
  await page.getByLabel(/^Logo đầu trang/).setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: Buffer.from("không phải ảnh") });
  await expect(page.getByText("Không đọc được file ảnh này")).toBeVisible();
});

test("tải Excel thẩm tra: mở được, công thức thật, kết quả đúng", async ({ page }) => {
  await openReport(page);
  const { name, bytes } = await download(page, "Tải Excel thẩm tra");
  expect(name).toMatch(/_tham-tra\.xlsx$/);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(new Uint8Array(bytes).buffer);
  const cell = (id: string) => {
    const [, sheet = "", col = "", row = ""] = /^'?(.+?)'?!\$([A-Z]+)\$(\d+)$/.exec(wb.definedNames.getRanges(id).ranges[0] ?? "") ?? [];
    return wb.getWorksheet(sheet)?.getCell(`${col}${row}`);
  };
  expect(cell("DK1_tyle")?.formula).toBeTruthy();
  expect(Number(cell("DK1_tyle")?.result)).toBeCloseTo(0.9794, 3);
  expect(Number(cell("DK2_tyle")?.result)).toBeCloseTo(0.9073, 3);
  expect(cell("ket_luan_cuongdo")?.result).toBe("ĐẠT");
});

test("bản in: chỉ còn tờ hồ sơ khổ A4, nhiều trang", async ({ page }) => {
  await openReport(page);
  await page.emulateMedia({ media: "print" });
  await expect(page.getByRole("button", { name: "Tải Word" })).toBeHidden();
  await expect(page.getByRole("navigation", { name: "Đường dẫn" })).toBeHidden();
  await expect(page.getByTestId("report-page")).toBeVisible();
  await expect(page.getByTestId("report-disclaimer")).toBeHidden();
  const pdf = (await page.pdf({ preferCSSPageSize: true })).toString("latin1");
  expect(pdf.match(/\/Type\s*\/Page\b(?!s)/g)?.length ?? 0).toBeGreaterThan(5);
  expect(pdf).toMatch(/\/MediaBox\s*\[0 0 59[45](\.\d+)? 84[12](\.\d+)?\]/);
});

test("phương án thiếu số liệu: không cho xuất, nêu ô còn thiếu", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Dự án mới" }).click();
  await page.getByRole("button", { name: "Thêm đoạn" }).click();
  await page.getByRole("button", { name: "Thêm phương án" }).click();
  await page.getByRole("link", { name: "Xuất hồ sơ" }).click();
  await expect(page.getByTestId("report-problems")).toContainText("Chưa nhập: Cấp đường");
  await expect(page.getByRole("button", { name: "Tải Word" })).toHaveCount(0);
});

test("tải file nhập G8: sheet Công trình, khối lượng theo diện tích", async ({ page }) => {
  await openReport(page);
  const panel = page.getByTestId("g8-panel");
  await panel.getByLabel(/^Diện tích mặt đường/).fill("2.000");
  await panel.getByLabel(/^Diện tích mặt đường/).blur();
  await expect(panel.getByTestId("g8-notes")).toContainText("chưa có mã định mức");
  const { name, bytes } = await download(page, "Tải file nhập G8");
  expect(name).toMatch(/_nhap-g8\.xlsx$/);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(new Uint8Array(bytes).buffer);
  const ws = wb.getWorksheet("Công trình");
  expect(ws?.getCell("E7").value).toBe("TT");
  expect(ws?.getCell("O8").value).toBe(480);
});
