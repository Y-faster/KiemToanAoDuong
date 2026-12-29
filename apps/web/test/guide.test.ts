import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import reference from "../data/reference-prices.json";
import { evaluateAlternative } from "../lib/evaluate";
import { sampleProject } from "../lib/sample";
import { evaluateSources, resolveAlternative } from "../lib/traffic";

const web = join(import.meta.dirname, "..");
const guide = readFileSync(join(web, "app/huong-dan/page.tsx"), "utf8");

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true, recursive: true })
    .filter((e) => e.isFile() && /\.tsx?$/.test(e.name))
    .map((e) => readFileSync(join(e.parentPath, e.name), "utf8").replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, ""));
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

  it("mục Làm thử: h_c 0,24 ra 97,9% và 90,7%, h_c 0,22 thì cả hai điều kiện không đạt", () => {
    const segment = sampleProject().segments[0];
    const alt = segment?.alternatives[0];
    if (segment === undefined || alt === undefined) throw new Error("thiếu phương án mẫu");
    const run = (hc: number) => {
      const ev = evaluateAlternative(resolveAlternative({ ...alt, slab: { ...alt.slab, hc } }, evaluateSources(segment)));
      if (ev.strength === null || !ev.strength.ok) throw new Error("không tính được");
      return ev.strength.result.values;
    };
    expect(guide).toContain("ĐK1 97,9% và ĐK2 90,7%");
    const base = run(0.24);
    expect((base.dk1Ratio * 100).toFixed(1)).toBe("97.9");
    expect((base.dk2Ratio * 100).toFixed(1)).toBe("90.7");
    const thin = run(0.22);
    expect(thin.dk1Ratio).toBeGreaterThan(1);
    expect(thin.dk2Ratio).toBeGreaterThan(1);
  });

  it("phạm vi đơn giá mẫu ghi đúng dữ liệu", () => {
    const scope = reference.items.map((i) => i.appliesTo as Record<string, unknown>);
    const of = (work: string) => scope.find((x) => x.work === work);
    expect(guide).toContain(`BTXM f_r = ${String(of("slab-concrete")?.fr)} MPa`);
    expect(guide).toContain(`E_b = ${String(of("base:cement-treated")?.Eb)} MPa`);
    expect(guide).toContain(`vật liệu hạt E = ${String(of("subbase")?.E)} MPa`);
  });

  it("không lộ mã việc nội bộ", () => {
    expect(guide.replace(/\/\*[\s\S]*?\*\//g, "")).not.toMatch(/\bU-\d\d\b|\bKB\d\b|golden/);
  });
});
