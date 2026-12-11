import { compareClose } from "@kiemtoan/pave-common";
import { describe, expect, it } from "vitest";
import { aggregateSchema, loadTccs39Data, pavementInputSchema } from "../src/index.js";
import { listGoldenFiles, readGoldenFile } from "./helpers/golden.js";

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

  // G3m là ma trận nhiều case (khóa `cases`), kiểm riêng bên dưới.
  const pavementCases = files.filter((f) => /^G[123]/.test(f) && readGoldenFile(f).input !== undefined);
  it.each(pavementCases)("%s: đầu vào khớp pavementInputSchema", (f) => {
    const parsed = pavementInputSchema.safeParse(readGoldenFile(f).input);
    expect(parsed.success, JSON.stringify(parsed.error?.issues)).toBe(true);
  });

  it("G3m: đầu vào từng case khớp pavementInputSchema", () => {
    const g = readGoldenFile("G3m-constructive-matrix.json");
    const cases = Object.values(g.cases ?? {});
    expect(cases.length).toBeGreaterThanOrEqual(8);
    for (const c of cases) {
      const parsed = pavementInputSchema.safeParse(c.input);
      expect(parsed.success, JSON.stringify(parsed.error?.issues)).toBe(true);
    }
  });

  it("mọi giá trị cốt liệu của hợp đồng đầu vào đều tra được trong Bảng 10", () => {
    const keys = new Set<string>(loadTccs39Data().thermalExpansion.records.map((r) => r.aggregate));
    for (const a of aggregateSchema.options) expect(keys.has(a), a).toBe(true);
  });

  it.each(["G1-B1.json", "G2-B2.json"])("%s: số in trong ví dụ khớp bảng tính trong dung sai", (f) => {
    const g = readGoldenFile(f);
    const cross = g.spreadsheetCrossCheck;
    expect(cross).toBeDefined();
    let compared = 0;
    for (const [key, entry] of Object.entries(g.expected ?? {})) {
      const sheet = cross?.values[key];
      if (typeof entry.value !== "number" || typeof sheet !== "number") continue;
      const rel = entry.tolerance?.rel ?? g.tolerance.rel;
      const res = compareClose(sheet, entry.value, { rel });
      expect(res.ok, `${key}: ví dụ ${entry.value}, bảng tính ${sheet}, lệch ${(res.relError * 100).toFixed(3)}%`).toBe(true);
      compared++;
    }
    expect(compared).toBeGreaterThanOrEqual(15);
  });
});
