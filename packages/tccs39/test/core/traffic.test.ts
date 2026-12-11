import { CalcError, compareClose } from "@kiemtoan/pave-common";
import fc from "fast-check";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { axleEquivalence, computeNe, cumulativeAxles, trafficInputSchema, type TrafficInput } from "../../src/index.js";
import { GOLDEN_DIR } from "../helpers/golden.js";

const g6 = z
  .looseObject({ cases: z.looseObject({ "vehicle-mix": z.looseObject({ input: z.unknown() }), "axle-spectrum": z.looseObject({ input: z.unknown() }) }) })
  .parse(JSON.parse(readFileSync(join(GOLDEN_DIR, "G6-ne.json"), "utf8")));
const mix = trafficInputSchema.parse(g6.cases["vehicle-mix"].input);
const spectrum = trafficInputSchema.parse(g6.cases["axle-spectrum"].input);

/** Bản sao bỏ một trường (để thử thiếu trường tùy chọn). */
function without<T extends object>(o: T, key: keyof T): T {
  const copy = structuredClone(o);
  Reflect.deleteProperty(copy, key);
  return copy;
}

function codeOf(fn: () => unknown): string | undefined {
  try {
    fn();
  } catch (e) {
    return e instanceof CalcError ? e.code : "not-CalcError";
  }
  return undefined;
}

describe("traffic – BT (A.1)–(A.3)", () => {
  it("k = (P/P_s)^16: trục 100 kN quy đổi bằng 1, trục 120 kN ≈ 18,49", () => {
    expect(axleEquivalence(100, 100, 16)).toBe(1);
    expect(compareClose(axleEquivalence(120, 100, 16), 18.4884258895, { rel: 1e-9 }).ok).toBe(true);
  });

  it("g_r = 0 lấy giới hạn N_s1·365·t·η, liên tục với g_r rất nhỏ", () => {
    const limit = cumulativeAxles(100, 0, 20, 0.5);
    expect(limit).toBe(100 * 365 * 20 * 0.5);
    expect(compareClose(cumulativeAxles(100, 1e-9, 20, 0.5), limit, { rel: 1e-6 }).ok).toBe(true);
  });

  it("cách axle-spectrum bắt buộc n/3000 (U-11), không mặc định 1", () => {
    expect(codeOf(() => computeNe(without(spectrum, "nPer3000")))).toBe("INVALID_INPUT");
  });

  it("cách vehicle-mix bỏ qua n/3000 nhập, dùng Σq·n suy ra và cảnh báo U-09", () => {
    const res = computeNe({ ...mix, nPer3000: 2.5 });
    expect(res.values.nPer3000Used).toBe(res.values.meanAxlesPerVehicle);
    expect(res.warnings.some((w) => w.code === "U-09" && w.engineeringJudgment === true)).toBe(true);
  });

  it("thiếu phổ trục hoặc thành phần xe theo cách đã chọn → INVALID_INPUT", () => {
    expect(codeOf(() => computeNe({ ...spectrum, axleSpectrum: [] }))).toBe("INVALID_INPUT");
    expect(codeOf(() => computeNe(without(mix, "vehicleMix")))).toBe("INVALID_INPUT");
  });

  it("Σp ≠ 100 % hoặc Σq ≠ 100 % → cảnh báo, vẫn tính như bảng tính", () => {
    const first = spectrum.axleSpectrum?.[0];
    if (first === undefined) throw new Error("thiếu phổ trục");
    const badP: TrafficInput = { ...spectrum, axleSpectrum: [{ ...first, p: 0.5 }, ...(spectrum.axleSpectrum ?? []).slice(1)] };
    expect(computeNe(badP).warnings.map((w) => w.code)).toContain("SUM-P");
    const badQ: TrafficInput = { ...mix, vehicleMix: (mix.vehicleMix ?? []).slice(1) };
    expect(computeNe(badQ).warnings.map((w) => w.code)).toContain("SUM-Q");
  });

  it("k_ch ngoài 0,5–0,6 → cảnh báo KCH-RANGE", () => {
    expect(computeNe({ ...mix, kch: 0.7 }).warnings.map((w) => w.code)).toContain("KCH-RANGE");
    expect(computeNe(mix).warnings.map((w) => w.code)).not.toContain("KCH-RANGE");
  });

  it("trục nặng nhất theo phổ trục đang dùng (để kiểm tra P_m)", () => {
    expect(computeNe(mix).values.maxAxleLoad).toBe(140);
    expect(computeNe(spectrum).values.maxAxleLoad).toBe(150);
  });

  it("trace ghi N_s1, N_e với điều khoản", () => {
    const symbols = computeNe(spectrum).trace.map((t) => `${t.symbol}|${t.clause}`);
    expect(symbols).toContain("N_s1|BT (A.2)");
    expect(symbols).toContain("N_e|BT (A.3)");
  });

  it("tính chất: N_e tăng tuyến tính theo ADTT và không giảm theo t", () => {
    fc.assert(
      fc.property(fc.double({ min: 1, max: 5000, noNaN: true }), fc.integer({ min: 1, max: 40 }), (adtt, t) => {
        const a = computeNe({ ...spectrum, ADTT: adtt, designLife: t }).values.Ne;
        const b = computeNe({ ...spectrum, ADTT: 2 * adtt, designLife: t }).values.Ne;
        const c = computeNe({ ...spectrum, ADTT: adtt, designLife: t + 1 }).values.Ne;
        return compareClose(b, 2 * a, { rel: 1e-12 }).ok && c >= a;
      })
    );
  });
});
