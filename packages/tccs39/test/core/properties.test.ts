import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  checkRigidPavement,
  coefficient,
  equivalentSubgrade,
  fatigueFactor,
  loadTccs39Data,
  pavementInputSchema,
  thermalFatigueFactor
} from "../../src/index.js";
import { readGoldenFile } from "../helpers/golden.js";

/** Property test (docs/plan.md, Các lớp kiểm thử khác): bắt lỗi dấu và đơn vị mà golden có thể bỏ sót. */
const data = loadTccs39Data();
const g3 = pavementInputSchema.parse(readGoldenFile("G3-sheet-current.json").input);
const g3c = pavementInputSchema.parse(readGoldenFile("G3c-granular-two-layers.json").input);
const hcArb = fc.double({ min: 0.18, max: 0.4, noNaN: true });

describe("tính chất", () => {
  it("tăng h_c thì σ_pr không tăng (8.3 và 8.4)", () => {
    fc.assert(
      fc.property(hcArb, hcArb, fc.constantFrom(g3, g3c), (a, b, base) => {
        const [lo, hi] = a <= b ? [a, b] : [b, a];
        const s = (hc: number): number => checkRigidPavement({ ...base, slab: { ...base.slab, hc } }).values.sigmaPr;
        expect(s(hi)).toBeLessThanOrEqual(s(lo) * (1 + 1e-12));
      })
    );
  });

  it("tăng E_0 thì E_t không giảm (h_x trong khoảng thực tế ≤ 1 m)", () => {
    fc.assert(
      fc.property(
        fc.array(fc.record({ h: fc.double({ min: 0.05, max: 0.33, noNaN: true }), E: fc.double({ min: 50, max: 600, noNaN: true }) }), { minLength: 0, maxLength: 3 }),
        fc.double({ min: 10, max: 150, noNaN: true }),
        fc.double({ min: 10, max: 150, noNaN: true }),
        (layers, a, b) => {
          const [lo, hi] = a <= b ? [a, b] : [b, a];
          expect(equivalentSubgrade(layers, hi).Et).toBeGreaterThanOrEqual(equivalentSubgrade(layers, lo).Et * (1 - 1e-12));
        }
      )
    );
  });

  it("k_t luôn ≥ 0", () => {
    const sets = coefficient(data, "ktRegression").sets;
    fc.assert(
      fc.property(fc.double({ min: -5, max: 10, noNaN: true }), fc.double({ min: 1, max: 5.5, noNaN: true }), (s, fr) => {
        expect(thermalFatigueFactor(s, fr, sets).kt).toBeGreaterThanOrEqual(0);
      })
    );
  });

  it("tăng N_e thì k_f không giảm", () => {
    const lambda = coefficient(data, "lambda").cases;
    fc.assert(
      fc.property(fc.double({ min: 1, max: 1e11, noNaN: true }), fc.double({ min: 1, max: 1e11, noNaN: true }), (a, b) => {
        const [lo, hi] = a <= b ? [a, b] : [b, a];
        expect(fatigueFactor(hi, lambda.slab)).toBeGreaterThanOrEqual(fatigueFactor(lo, lambda.slab));
        expect(fatigueFactor(hi, lambda["lean-concrete-base"])).toBeGreaterThanOrEqual(fatigueFactor(lo, lambda["lean-concrete-base"]));
      })
    );
  });

  it("ĐK đạt khi và chỉ khi tỷ lệ sử dụng ≤ 1", () => {
    fc.assert(
      fc.property(hcArb, (hc) => {
        const v = checkRigidPavement({ ...g3, slab: { ...g3.slab, hc } }).values;
        expect(v.dk1 === "pass").toBe(v.dk1Ratio <= 1);
        expect(v.dk2 === "pass").toBe(v.dk2Ratio <= 1);
      })
    );
  });
});
