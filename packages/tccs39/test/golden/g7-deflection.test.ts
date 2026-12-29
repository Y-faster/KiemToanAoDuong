import { compareClose } from "@kiemtoan/pave-common";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { checkRigidPavement, deflectionInputSchema, deflectionSections, pavementInputSchema, suggestSections } from "../../src/index.js";
import { readGoldenFile } from "../helpers/golden.js";

/**
 * G7 – KB3 (Điều 8.3.4). Số liệu đo giả định; `independent` do agent thẩm tra tính từ PDF tiêu chuẩn, không xem lõi
 * (tools/golden-extract/independent_g7.py). Tiêu chí nghiệm thu: lệch ≤ 0,1%.
 */
const golden = readGoldenFile("G7-deflection.json");
const rel = golden.tolerance.rel;
const num = z.number();
const caseSchema = z.looseObject({
  input: z.strictObject({ doVong: deflectionInputSchema, tam: z.looseObject({}) }),
  independent: z.looseObject({
    points: z.array(z.strictObject({ chainage: num, Kt: num, corrected: num })),
    Zx: z.array(z.strictObject({ chainage: num, Z: num })),
    sections: z.array(z.record(z.string(), z.union([num, z.string(), z.null()]))),
    governing: num
  })
});

function same(actual: unknown, expected: unknown, label: string): void {
  if (typeof expected !== "number") {
    expect(actual, label).toBe(expected);
    return;
  }
  expect(compareClose(Number(actual), expected, { rel, abs: 1e-9 }).ok, `${label}: lõi ${String(actual)}, độc lập ${expected}`).toBe(true);
}

describe.each(Object.entries(golden.cases ?? {}))("G7 %s", (_, raw) => {
  const { input, independent } = caseSchema.parse(raw);
  const result = deflectionSections(input.doVong);

  it("độ võng hiệu chỉnh từng điểm (K_q, K_m, K_t, quy đổi lực)", () => {
    expect(result.points).toHaveLength(independent.points.length);
    result.points.forEach((p, i) => {
      same(p.corrected, independent.points[i]?.corrected, `W tại ${p.chainage}`);
      same(p.Kt, independent.points[i]?.Kt, `K_t tại ${p.chainage}`);
    });
  });

  it("hiệu số cộng dồn Z_x và ranh giới gợi ý trùng ranh giới đã chốt", () => {
    const s = suggestSections(input.doVong);
    // K_t tra toán đồ: hai bên dùng hai lần đọc hình độc lập nên Z_x (hiệu của hai tổng lớn) lệch đến 0,15% trị lớn nhất, giới hạn 0,2%; hệ số nhập tay thì phải trùng.
    const limit = input.doVong.temperature.mode === "formula" ? 0.002 * Math.max(...independent.Zx.map((p) => Math.abs(p.Z))) : 1e-6;
    s.cumulative.forEach((p, i) => expect(Math.abs(p.Z - (independent.Zx[i]?.Z ?? Number.NaN)), `Z tại ${p.chainage}`).toBeLessThan(limit));
    expect(s.boundaries).toEqual(input.doVong.boundaries);
  });

  it("W̄, S_w, W_0, E_t từng đoạn, kết quả tham khảo và loại sai số thô", () => {
    expect(result.sections).toHaveLength(independent.sections.length);
    result.sections.forEach((s, i) => {
      const e = independent.sections[i] ?? {};
      const actual: Record<string, unknown> = { from: s.from, to: s.to, n: s.n, nUsed: s.nUsed, mean: s.mean, std: s.std, W0: s.W0, Et: s.Et, refK: s.reference?.K, refW0: s.reference?.W0, refEt: s.reference?.Et, outlierL: s.outlier?.L ?? null, outlierC: s.outlier?.C ?? null };
      for (const [k, v] of Object.entries(actual)) same(v, e[k], `${s.name} ${k}`);
    });
  });

  it("kiểm toán tấm trên từng đoạn (mô hình 8.3) và đoạn bất lợi nhất", () => {
    const sections = result.sections.map((s) => ({ name: s.name, Et: s.Et }));
    const build = (list: typeof sections) => checkRigidPavement(pavementInputSchema.parse({ ...input.tam, base: { type: "old-asphalt", sections: list }, subbaseLayers: [], E0: null }));
    const keys = ["Ec", "alphaC", "Dc", "r", "kf", "kr", "kc", "sigmaPs", "sigmaPr", "sigmaPm", "sigmaPmax", "t", "CL", "BL", "sigmaTmax", "kt", "sigmaTr", "dk1Stress", "dk1Ratio", "dk2Stress", "dk2Ratio", "dk1", "dk2"];
    sections.forEach((s, i) => {
      const values: Record<string, unknown> = build([s]).values;
      for (const k of keys) same(values[k], independent.sections[i]?.[k], `${s.name} ${k}`);
    });
    expect(build(sections).values.governingSection).toBe(sections[independent.governing]?.name);
  });
});
