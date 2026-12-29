// Chụp lại ảnh của trang Hướng dẫn sử dụng từ dự án mẫu. Chạy sau `pnpm build:web`: node apps/web/scripts/guide-shots.mjs
// Giao diện đổi thì chạy lại để ảnh khớp bản đang phát hành.
import { spawn } from "node:child_process";
import { join, resolve } from "node:path";
import { chromium } from "@playwright/test";

const web = resolve(import.meta.dirname, "..");
const out = join(web, "public", "huong-dan", "anh");
const port = 4199;
const server = spawn("node", [join(web, "e2e", "serve.mjs")], { env: { ...process.env, PORT: String(port) }, stdio: ["ignore", "pipe", "inherit"] });
await new Promise((ok) => server.stdout.once("data", ok));

const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
try {
  const page = await browser.newPage({ viewport: { width: 1360, height: 860 }, deviceScaleFactor: 1.5, locale: "vi-VN" });
  page.on("dialog", (d) => void d.accept());
  const shot = async (name, locator) => {
    await page.waitForTimeout(300);
    await (locator ?? page).screenshot({ path: join(out, `${name}.jpg`), type: "jpeg", quality: 78 });
    console.log(name);
  };
  const crumb = (name) => page.getByRole("navigation", { name: "Đường dẫn" }).getByRole("link", { name }).click();

  await page.goto(`http://127.0.0.1:${port}/`);
  await page.getByRole("button", { name: "Mở dự án mẫu" }).click();
  await page.getByRole("link", { name: /Đoạn 1/ }).click();
  await page.getByRole("link", { name: "Mở bảng quy đổi" }).click();
  await shot("quy-doi-truc-xe");
  await crumb("Đoạn 1");
  await page.getByRole("link", { name: /PA1/ }).click();
  await shot("phuong-an");
  // Dự án mẫu chưa khai báo vật liệu móng dưới: chọn trước để đơn giá mẫu gán đủ công tác và có tổng.
  await page.getByTestId("subbase-0").getByRole("combobox").selectOption({ label: "Vật liệu hạt" });
  await page.getByRole("button", { name: "Dùng đơn giá mẫu" }).click();
  await page.getByTestId("cost-panel").scrollIntoViewIfNeeded();
  await shot("chi-phi", page.getByTestId("cost-panel"));
  await crumb("Đoạn 1");
  await page.getByRole("link", { name: "Tối ưu" }).click();
  await page.getByTestId("search-space").getByLabel("Vật liệu").selectOption({ label: "Vật liệu hạt" });
  // Đơn giá mẫu chỉ có BTXM f_r = 5 MPa.
  await page.getByLabel(/^5,5 \(E_c/).uncheck();
  await page.getByRole("button", { name: "Chạy tối ưu" }).click();
  await page.getByTestId("top-plans").waitFor();
  await shot("toi-uu", page.getByTestId("optimize-results"));
  await page.getByRole("button", { name: "Lưu thành phương án" }).first().click();
  await crumb("Đoạn 1");
  await shot("doan-tuyen");
  await page.getByRole("link", { name: "So sánh" }).click();
  await shot("so-sanh");
  await crumb("Đoạn 1");
  await page.getByRole("link", { name: /PA1/ }).click();
  await page.getByRole("link", { name: "Xuất hồ sơ" }).click();
  await shot("xuat-ho-so");
  await crumb(/Dự án mẫu/);
  await page.getByRole("link", { name: /Đoạn 2/ }).click();
  await page.getByRole("link", { name: "Mở bảng đo võng" }).click();
  await shot("do-vong");
} finally {
  await browser.close();
  server.kill();
}
