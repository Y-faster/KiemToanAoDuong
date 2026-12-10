import { compareClose } from "@kiemtoan/pave-common";
import { describe, expect, it } from "vitest";
import { listGoldenFiles, pavementInputSchema, readGoldenFile } from "../src/index.js";

/**
 * Kiểm tra bản thân bộ golden (không kiểm tra lõi): đúng schema, đầu vào khớp hợp đồng,
 * và số in trong Ví dụ B.1/B.2 khớp bảng tính trong dung sai – bắt lỗi chép số từ PDF.
 */
describe("test/golden – tính toàn vẹn của bộ golden", () => {
  const files = listGoldenFiles();

  it("có đủ nhóm G1, G2, G3, G5, G6 (G4 chờ nguồn)", () => {
    const groups = new Set<string>(files.map((f) => readGoldenFile(f).group));
    for (const g of ["G1", "G2", "G3", "G5", "G6"]) expect(groups.has(g)).toBe(true);
  });

  it.each(files)("%s: đúng schema golden", (f) => {
    expect(() => readGoldenFile(f)).not.toThrow();
  });

  const pavementCases = files.filter((f) => /^G[123]/.test(f));
  it.each(pavementCases)("%s: đầu vào khớp pavementInputSchema", (f) => {
    const g = readGoldenFile(f);
    const parsed = pavementInputSchema.safeParse(g.input);
    expect(parsed.success, JSON.stringify(parsed.error?.issues)).toBe(true);
  });

  it.each(["G1-B1.json", "G2-B2.json"])("%s: số in trong ví dụ khớp bảng tính trong dung sai", (f) => {
    const g = readGoldenFile(f);
    const cross = g.spreadsheetCrossCheck;
    expect(cross).toBeDefined();
    let compared = 0;
    for (const [key, entry] of Object.entries(g.expected ?? {})) {
      const sheet = cross?.values[key];
      if (typeof entry.value !== "number" || typeof sheet !== "number") continue;
      const res = compareClose(sheet, entry.value, { rel: g.tolerance.rel });
      expect(res.ok, `${key}: ví dụ ${entry.value}, bảng tính ${sheet}, lệch ${(res.relError * 100).toFixed(3)}%`).toBe(true);
      compared++;
    }
    expect(compared).toBeGreaterThanOrEqual(15);
  });
});
