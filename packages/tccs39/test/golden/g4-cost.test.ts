import { compareClose, computeCost, parsePriceBook, type QuantityLine } from "@kiemtoan/pave-common";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { checkRigidPavement, pavementInputSchema, rigidQuantities, type PavementInput } from "../../src/index.js";
import { GOLDEN_DIR } from "../helpers/golden.js";

/**
 * G4 (sheet Kich Ban Tai Trung Binh, revision 155): tỷ lệ sử dụng từng phương án (0,1%) và chi phí trực tiếp /m²
 * (≤ 1 đ) theo cách tính của bảng tính – BTXM và ván khuôn tính trên h_tk = h_c + 6 mm (tùy chọn "design-thickness",
 * không phải mặc định của app). Không sửa golden để test qua – xem CLAUDE.md.
 */
const priceEntry = z.looseObject({ unitPrice: z.number(), unit: z.string() });
const row = z.looseObject({
  id: z.string(),
  fr: z.number(),
  hc: z.number(),
  hb: z.number(),
  hsb: z.number(),
  costPerM2: z.number(),
  sheetVerdict: z.string(),
  result: z.enum(["pass", "fail"]),
  row: z.number()
});
const g4 = z
  .looseObject({
    input: z.unknown(),
    subbaseLayerWhenPresent: z.object({ E: z.number(), material: z.enum(["granular", "cement-treated"]) }),
    rows: z.array(row).length(8),
    prices: z.object({
      concreteQuote: z.looseObject({
        referencePrice: z.number(),
        gradeStep: z.number(),
        vatRate: z.number(),
        wasteFactor: z.number(),
        labourPlant: z.number()
      }),
      concreteByFr: z
        .array(z.looseObject({ fr: z.number(), grade: z.string(), unitPrice: z.number(), gradeStepsAboveReference: z.number().int() }))
        .length(3),
      formwork: priceEntry,
      baseCementTreated: priceEntry,
      tackCoat: priceEntry,
      subbaseGranular: priceEntry,
      fixedItems: priceEntry
    }),
    expected: z.object({
      cheapestPlan: z.looseObject({ value: z.string() }),
      cheapestPlanWithinRatio087: z.looseObject({ value: z.string() }),
      cheapestPlanWithinRatio090: z.looseObject({ value: z.string() })
    }),
    tolerance: z.object({ rel: z.number() })
  })
  .parse(JSON.parse(readFileSync(join(GOLDEN_DIR, "G4-scenario-medium-load.json"), "utf8")));

/** Khóa đại lượng của dòng golden khớp tên trong RigidValues của lõi. */
const VALUE_KEYS = ["Ec", "Et", "Dc", "Db", "r", "kn", "rBeta", "zeta", "sigmaPs", "sigmaPr", "sigmaPmax", "CL", "BL", "sigmaTmax", "kt", "sigmaTr", "dk1Ratio", "dk2Ratio"];
/** Sheet gộp cắt khe và thép khe (thanh truyền lực) trong hạng mục cố định 90.939 đ/m². */
const NOT_PRICED_IN_SHEET = ["transverse-joint-cut", "longitudinal-joint-cut", "dowel-bars"];
const ON_DATE = "2026-12-12";

const baseInput = pavementInputSchema.parse(g4.input);

function planInput(r: z.infer<typeof row>): PavementInput {
  return pavementInputSchema.parse({
    ...baseInput,
    slab: { ...baseInput.slab, hc: r.hc, fr: r.fr },
    base: { ...baseInput.base, hb: r.hb },
    subbaseLayers: r.hsb > 0 ? [{ h: r.hsb, ...g4.subbaseLayerWhenPresent }] : []
  });
}

const concreteId = (fr: number): string => `btxm-fr-${fr}`;
const { prices } = g4;
/** Sổ đơn giá dựng từ khối đơn giá của sheet: tất cả là giả định, chỉ để kiểm phép tính. */
const book = parsePriceBook({
  id: "g4-sheet",
  title: "Đơn giá trong sheet Kich Ban Tai Trung Binh (chỉ để kiểm phép tính)",
  region: "dự án mẫu",
  currency: "VND",
  items: [
    ...prices.concreteByFr.map((c) => ({ id: concreteId(c.fr), name: `BTXM mặt đường ${c.grade}`, unit: "m3", unitPrice: c.unitPrice, priceType: "composite-work", assumption: true })),
    { id: "formwork", name: "Ván khuôn mặt đường", unit: "m2", unitPrice: prices.formwork.unitPrice, priceType: "composite-work", assumption: true },
    { id: "ctb", name: "Móng CPĐD gia cố xi măng", unit: "m3", unitPrice: prices.baseCementTreated.unitPrice, priceType: "composite-work", assumption: true },
    { id: "tack", name: "Màng / tưới dính bám", unit: "m2", unitPrice: prices.tackCoat.unitPrice, priceType: "composite-work", assumption: true },
    { id: "cpdd", name: "Móng dưới CPĐD", unit: "m3", unitPrice: prices.subbaseGranular.unitPrice, priceType: "composite-work", assumption: true },
    { id: "fixed", name: "Hạng mục cố định", unit: "m2", unitPrice: prices.fixedItems.unitPrice, priceType: "composite-work", assumption: true },
    // Sheet gộp xoa mặt và bảo dưỡng trong hạng mục cố định 90.939 đ/m² (nhập như dòng người dùng) – không tính lại ở dòng riêng.
    { id: "in-fixed", name: "Đã gộp trong hạng mục cố định của sheet", unit: "m2", unitPrice: 0, priceType: "composite-work", assumption: true }
  ]
});

function quantity(lines: readonly QuantityLine[], work: string): number {
  const line = lines.find((l) => l.work === work);
  if (line === undefined) throw new Error(`thiếu dòng khối lượng ${work}`);
  return line.quantity;
}

/** Hạng mục cố định của sheet (lu nền, vải địa, xoa mặt, khe, thép khe, bảo dưỡng) nhập như dòng người dùng (U-15, phương án C). */
const SHEET_FIXED_ITEMS: QuantityLine = { work: "user:sheet-fixed-items", description: "Hạng mục cố định của sheet", unit: "m2", quantity: 1, formula: "1 m²" };

/**
 * Chi phí /m² theo cách tính của sheet: khối lượng của lõi trên h_tk, chiều dài mép ván khuôn 1 m/m² (sheet lấy khối lượng
 * ván khuôn = h_tk), hạng mục cố định nhập như dòng người dùng; bỏ cắt khe và thép thanh truyền lực (sheet gộp trong hạng
 * mục cố định).
 */
function sheetStyleLines(input: PavementInput, formEdgeLengthPerM2: number | undefined = 1): QuantityLine[] {
  return rigidQuantities(input, { basis: "design-thickness", formEdgeLengthPerM2, userLines: [SHEET_FIXED_ITEMS] }).filter(
    (l) => !NOT_PRICED_IN_SHEET.includes(l.work)
  );
}

function sheetStyleCost(input: PavementInput, formEdgeLengthPerM2: number | undefined = 1): number {
  const map = {
    "slab-concrete": concreteId(input.slab.fr),
    formwork: "formwork",
    "surface-finish": "in-fixed",
    curing: "in-fixed",
    "tack-coat": "tack",
    "base:cement-treated": "ctb",
    "subbase:1": "cpdd",
    "user:sheet-fixed-items": "fixed"
  };
  return computeCost(sheetStyleLines(input, formEdgeLengthPerM2), book, map, ON_DATE).total;
}

const plans = g4.rows.map((r) => {
  const input = planInput(r);
  const values = checkRigidPavement(input).values;
  return { golden: r, input, values, cost: sheetStyleCost(input) };
});

describe("G4-scenario-medium-load (P2)", () => {
  describe.each(plans.map((p) => [p.golden.id, p] as const))("%s", (_id, p) => {
    const golden: Record<string, unknown> = p.golden;
    const actual: Record<string, unknown> = p.values;

    it.each(VALUE_KEYS)("%s", (key) => {
      const expected = z.number().parse(golden[key]);
      const got = z.number().parse(actual[key]);
      // k_t = 0 và σ_tr = 0 khi σ_tmax nhỏ (U-03): compareClose dùng sai số tuyệt đối 1e-12 quanh 0.
      expect(compareClose(got, expected, { rel: g4.tolerance.rel }).ok, `${key}: lõi ${got}, golden ${expected}`).toBe(true);
    });

    it("kết luận cường độ", () => {
      expect(p.values.strengthOk).toBe(p.golden.result);
      expect(p.golden.sheetVerdict).toBe(p.golden.result === "pass" ? "ĐẠT" : "KHÔNG ĐẠT");
    });

    it("khối lượng theo h_tk khớp sheet", () => {
      const lines = sheetStyleLines(p.input);
      expect(compareClose(quantity(lines, "slab-concrete"), p.golden.hc + 0.006, { rel: 1e-12 }).ok).toBe(true);
      expect(compareClose(quantity(lines, "formwork"), p.golden.hc + 0.006, { rel: 1e-12 }).ok).toBe(true);
      expect(quantity(lines, "tack-coat")).toBe(1);
      expect(compareClose(quantity(lines, "base:cement-treated"), p.golden.hb, { rel: 1e-12 }).ok).toBe(true);
      if (p.golden.hsb > 0) expect(compareClose(quantity(lines, "subbase:1"), p.golden.hsb, { rel: 1e-12 }).ok).toBe(true);
      else expect(lines.some((l) => l.work.startsWith("subbase:"))).toBe(false);
    });

    it("chi phí /m² lệch sheet ≤ 1 đ", () => {
      expect(Math.abs(p.cost - p.golden.costPerM2), `lõi ${p.cost}, sheet ${p.golden.costPerM2}`).toBeLessThanOrEqual(1);
    });
  });

  it("đơn giá BTXM suy đúng từ báo giá theo quy tắc cấp mác", () => {
    const q = prices.concreteQuote;
    for (const c of prices.concreteByFr) {
      const quoted = q.referencePrice + c.gradeStepsAboveReference * q.gradeStep;
      const derived = Math.round((quoted / (1 + q.vatRate)) * q.wasteFactor + q.labourPlant);
      expect(derived, `${c.grade}`).toBe(c.unitPrice);
    }
  });

  it("mặc định của app vẫn tính BTXM trên h_c", () => {
    const first = plans[0];
    if (first === undefined) throw new Error("thiếu phương án");
    expect(quantity(rigidQuantities(first.input), "slab-concrete")).toBe(first.golden.hc);
  });

  /** Tiêu chí P4 ("tìm lại được phương án rẻ nhất của golden G4"): đánh giá từ lõi, không đọc cột chi phí của sheet. */
  type Plan = (typeof plans)[number];
  const cheapest = (maxRatio: number, costOf: (p: Plan) => number = (p) => p.cost): string | undefined =>
    plans
      .filter((p) => p.values.strengthOk === "pass" && Math.max(p.values.dk1Ratio, p.values.dk2Ratio) <= maxRatio)
      .reduce<Plan | undefined>((best, p) => (best === undefined || costOf(p) < costOf(best) ? p : best), undefined)?.golden.id;

  it("phương án rẻ nhất", () => {
    expect(cheapest(1)).toBe(g4.expected.cheapestPlan.value);
  });

  it("phương án rẻ nhất khi giới hạn tỷ lệ sử dụng ≤ 0,87", () => {
    expect(cheapest(0.87)).toBe(g4.expected.cheapestPlanWithinRatio087.value);
  });

  it("phương án rẻ nhất khi giới hạn tỷ lệ sử dụng ≤ 0,90", () => {
    expect(cheapest(0.9)).toBe(g4.expected.cheapestPlanWithinRatio090.value);
  });

  // U-15 (phương án C): ván khuôn theo chiều dài mép khuôn hình học (mặc định của lõi) hoặc bằng 0 (ván khuôn trượt)
  // không làm đổi phương án rẻ nhất ở cả ba giới hạn tỷ lệ – kiểm độ nhạy, không phải số của sheet.
  it.each([
    ["mặc định của lõi", undefined],
    ["ván khuôn trượt (0)", 0]
  ] as const)("phương án rẻ nhất không đổi khi ván khuôn theo %s", (_label, edge) => {
    const costs = new Map(plans.map((p) => [p.golden.id, sheetStyleCost(p.input, edge)]));
    const costOf = (p: Plan): number => costs.get(p.golden.id) ?? Number.POSITIVE_INFINITY;
    expect(cheapest(1, costOf)).toBe(g4.expected.cheapestPlan.value);
    expect(cheapest(0.9, costOf)).toBe(g4.expected.cheapestPlanWithinRatio090.value);
    expect(cheapest(0.87, costOf)).toBe(g4.expected.cheapestPlanWithinRatio087.value);
  });
});
