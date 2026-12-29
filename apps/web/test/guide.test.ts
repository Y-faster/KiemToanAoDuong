import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const web = join(import.meta.dirname, "..");
const guide = readFileSync(join(web, "app/huong-dan/page.tsx"), "utf8");

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true, recursive: true })
    .filter((e) => e.isFile() && /\.tsx?$/.test(e.name))
    .map((e) => readFileSync(join(e.parentPath, e.name), "utf8"));
}

describe("hướng dẫn sử dụng khớp giao diện", () => {
  it("mọi tên nút, tên ô trong ngoặc kép đều có trên màn hình", () => {
    const ui = [...sources(join(web, "components")), ...sources(join(web, "lib")), ...sources(join(web, "../../packages/ui/src"))].join("\n");
    const quoted = [...guide.matchAll(/“([^”]+)”/g)].map((m) => m[1] ?? "");
    expect(quoted.length).toBeGreaterThan(20);
    expect([...new Set(quoted)].filter((q) => !ui.includes(q))).toEqual([]);
  });

  it("ảnh trong bài đúng bằng ảnh đã chụp", () => {
    const used = [...guide.matchAll(/<Figure name="([^"]+)"/g)].map((m) => `${m[1] ?? ""}.jpg`).sort();
    expect(readdirSync(join(web, "public/huong-dan/anh")).sort()).toEqual(used);
  });

  it("không lộ mã việc nội bộ", () => {
    expect(guide.replace(/\/\*[\s\S]*?\*\//g, "")).not.toMatch(/\bU-\d\d\b|\bKB\d\b|golden/);
  });
});
