import { computeCost, parsePriceBook, type QuantityLine } from "@kiemtoan/pave-common";
import { checkRigidPavement, pavementInputSchema, rigidQuantities } from "@kiemtoan/tccs39";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { gridAxis, gridProduct, search, type Assessment } from "../../src/index.js";

/**
 * Tiêu chí P4: bộ tối ưu tìm lại phương án rẻ nhất của golden G4 (sheet Kich Ban Tai Trung Binh). Đơn giá, h_tk, chiều dài
 * mép khuôn 1 m/m² và hạng mục cố định theo cách tính của sheet, như g4-cost.test.ts của tccs39. Kết quả lấy từ lõi,
 * không đọc cột tỷ lệ hay chi phí của golden.
 */
const price = z.looseObject({ unitPrice: z.number() });
const expectedPlan = z.looseObject({ value: z.string() });
const g4 = z
  .looseObject({
    input: z.unknown(),
    subbaseLayerWhenPresent: z.object({ E: z.number(), material: z.enum(["granular", "cement-treated"]) }),
    rows: z.array(z.looseObject({ id: z.string(), fr: z.number(), hc: z.number(), hb: z.number(), hsb: z.number(), costPerM2: z.number() })).length(8),
    prices: z.looseObject({
      concreteByFr: z.array(z.looseObject({ fr: z.number(), unitPrice: z.number() })),
      formwork: price,
      baseCementTreated: price,
      tackCoat: price,
      subbaseGranular: price,
      fixedItems: price
    }),
    expected: z.looseObject({ cheapestPlan: expectedPlan, cheapestPlanWithinRatio087: expectedPlan, cheapestPlanWithinRatio090: expectedPlan })
  })
  .parse(JSON.parse(readFileSync(join(import.meta.dirname, "..", "..", "..", "tccs39", "test", "golden", "G4-scenario-medium-load.json"), "utf8")));

interface Plan {
  fr: number;
  hc: number;
  hb: number;
  hsb: number;
}

const base = pavementInputSchema.parse(g4.input);
const p = g4.prices;
const unitPrices: Record<string, { unit: "m3" | "m2"; unitPrice: number }> = {
  formwork: { unit: "m2", unitPrice: p.formwork.unitPrice },
  "tack-coat": { unit: "m2", unitPrice: p.tackCoat.unitPrice },
  "base:cement-treated": { unit: "m3", unitPrice: p.baseCementTreated.unitPrice },
  "subbase:1": { unit: "m3", unitPrice: p.subbaseGranular.unitPrice },
  "user:fixed": { unit: "m2", unitPrice: p.fixedItems.unitPrice },
  // Sheet gộp xoa mặt, bảo dưỡng trong hạng mục cố định.
  "surface-finish": { unit: "m2", unitPrice: 0 },
  curing: { unit: "m2", unitPrice: 0 },
  ...Object.fromEntries(p.concreteByFr.map((c) => [`fr-${c.fr}`, { unit: "m3", unitPrice: c.unitPrice }] as const))
};
const book = parsePriceBook({
  id: "g4",
  title: "Đơn giá của sheet (giả định, chỉ kiểm phép tính)",
  region: "dự án mẫu",
  currency: "VND",
  items: Object.entries(unitPrices).map(([id, x]) => ({ id, name: id, ...x, priceType: "composite-work", assumption: true }))
});
const FIXED: QuantityLine = { work: "user:fixed", description: "Hạng mục cố định của sheet", unit: "m2", quantity: 1, formula: "1 m²" };
/** Cắt khe và thép khe nằm trong hạng mục cố định của sheet. */
const IN_FIXED = new Set(["transverse-joint-cut", "longitudinal-joint-cut", "dowel-bars"]);

function evaluate(c: Plan): Assessment {
  const input = pavementInputSchema.parse({
    ...base,
    slab: { ...base.slab, hc: c.hc, fr: c.fr },
    base: { ...base.base, hb: c.hb },
    subbaseLayers: c.hsb > 0 ? [{ h: c.hsb, ...g4.subbaseLayerWhenPresent }] : []
  });
  const v = checkRigidPavement(input).values;
  const lines = rigidQuantities(input, { basis: "design-thickness", formEdgeLengthPerM2: 1, userLines: [FIXED] }).filter((l) => !IN_FIXED.has(l.work));
  const map = Object.fromEntries(lines.map((l) => [l.work, l.work === "slab-concrete" ? `fr-${c.fr}` : l.work]));
  return { feasible: v.strengthOk === "pass", ratio: Math.max(v.dk1Ratio, v.dk2Ratio, v.dk3Ratio ?? 0), cost: computeCost(lines, book, map, "2026-12-12").total };
}

const limits = [
  ["không đặt ngưỡng", undefined, g4.expected.cheapestPlan.value],
  ["tỷ lệ ≤ 0,90", 0.9, g4.expected.cheapestPlanWithinRatio090.value],
  ["tỷ lệ ≤ 0,87", 0.87, g4.expected.cheapestPlanWithinRatio087.value]
] as const;
const options = (maxRatio: number | undefined) => (maxRatio === undefined ? {} : { maxRatio });

describe("G4 – bộ tối ưu (P4)", () => {
  it.each(limits)("tám phương án của sheet, %s → đúng phương án rẻ nhất", (_label, maxRatio, id) => {
    const r = search(g4.rows, evaluate, options(maxRatio));
    const best = r.evaluated[r.ranked[0] ?? -1];
    expect(best?.candidate.id).toBe(id);
    expect(Math.abs((best?.assessment?.cost ?? Number.NaN) - (best?.candidate.costPerM2 ?? Number.NaN))).toBeLessThanOrEqual(1);
  });

  it.each(limits)("lưới đầy đủ, %s → không đắt hơn phương án rẻ nhất của sheet", (_label, maxRatio, id) => {
    const axes = { fr: p.concreteByFr.map((c) => c.fr), hc: gridAxis(0.18, 0.35, 0.01), hb: gridAxis(0.15, 0.25, 0.02), hsb: [0, 0.15, 0.18, 0.21, 0.24] };
    const plans = gridProduct(axes, ["fr", "hc", "hb", "hsb"]).map((m): Plan => ({ fr: m.get("fr") ?? 0, hc: m.get("hc") ?? 0, hb: m.get("hb") ?? 0, hsb: m.get("hsb") ?? 0 }));
    expect(plans).toHaveLength(3 * 18 * 6 * 5);
    const r = search(plans, evaluate, options(maxRatio));
    const best = r.evaluated[r.ranked[0] ?? -1];
    const sheet = g4.rows.find((x) => x.id === id);
    expect(best?.assessment?.cost).toBeLessThanOrEqual((sheet?.costPerM2 ?? 0) + 1);
  });
});
