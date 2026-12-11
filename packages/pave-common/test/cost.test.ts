import { describe, expect, it } from "vitest";
import { CalcError, computeCost, parsePriceBook, priceStatus, type PriceBook, type PriceItem, type QuantityLine } from "../src/index.js";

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

// Số liệu thử, không phải đơn giá thật.
const concrete: PriceItem = {
  id: "btxm",
  name: "BTXM mặt đường",
  unit: "m3",
  unitPrice: 2_000_000,
  priceType: "composite-work",
  source: { kind: "estimate-g8", issuer: "Dự toán G8 thử nghiệm", issuedOn: "2026-12-01" },
  effectiveFrom: "2026-12-01",
  effectiveTo: "2026-12-31",
  normCode: "AF.15416",
  assumption: false
};
const base: PriceItem = { id: "ctb", name: "CPĐD gia cố XM", unit: "m3", unitPrice: 800_000, priceType: "composite-work", assumption: true };
const material: PriceItem = {
  id: "cement",
  name: "Xi măng PCB40",
  unit: "t",
  unitPrice: 1_500_000,
  priceType: "published-material",
  source: { kind: "department-of-construction", issuer: "Sở Xây dựng TP.HCM", period: "Tháng 11/2026" },
  effectiveFrom: "2026-11-01",
  assumption: false
};
const book: PriceBook = parsePriceBook({ id: "thu", title: "Sổ thử", region: "TP.HCM", currency: "VND", items: [concrete, base, material] });
const quantities: QuantityLine[] = [
  { work: "slab-concrete", description: "BTXM", unit: "m3", quantity: 0.246, formula: "1 × 0,246" },
  { work: "base:cement-treated", description: "CTB", unit: "m3", quantity: 0.18, formula: "1 × 0,18" }
];
const map = { "slab-concrete": "btxm", "base:cement-treated": "ctb" };

describe("sổ đơn giá", () => {
  it("đơn giá không giả định phải có nguồn và ngày hiệu lực", () => {
    expect(codeOf(() => parsePriceBook({ ...book, items: [without(concrete, "source")] }))).toBe("INVALID_INPUT");
    expect(codeOf(() => parsePriceBook({ ...book, items: [without(concrete, "effectiveFrom")] }))).toBe("INVALID_INPUT");
    expect(codeOf(() => parsePriceBook({ ...book, items: [{ ...concrete, effectiveTo: "2026-11-01" }] }))).toBe("INVALID_INPUT");
  });

  it("đơn giá không giả định phải có kỳ công bố hoặc ngày báo giá", () => {
    const noPeriod: PriceItem = { ...material, source: { kind: "department-of-construction", issuer: "Sở Xây dựng TP.HCM" } };
    expect(codeOf(() => parsePriceBook({ ...book, items: [noPeriod] }))).toBe("INVALID_INPUT");
  });

  it("trùng mã đơn giá → lỗi", () => {
    expect(codeOf(() => parsePriceBook({ ...book, items: [concrete, concrete] }))).toBe("INVALID_INPUT");
  });

  it("trạng thái theo ngày: hiệu lực, quá kỳ, chưa hiệu lực, giả định", () => {
    expect(priceStatus(concrete, "2026-12-15")).toBe("valid");
    expect(priceStatus(concrete, "2027-01-01")).toBe("expired");
    expect(priceStatus(concrete, "2026-11-30")).toBe("not-yet-effective");
    expect(priceStatus(base, "2026-12-15")).toBe("assumption");
    expect(priceStatus(concrete, "2026-12-01")).toBe("valid");
    expect(priceStatus(concrete, "2026-12-31")).toBe("valid");
  });
});

describe("computeCost", () => {
  it("Σ khối lượng × đơn giá; có giá giả định thì kết quả là sơ bộ", () => {
    const res = computeCost(quantities, book, map, "2026-12-15");
    expect(res.total).toBeCloseTo(0.246 * 2_000_000 + 0.18 * 800_000, 6);
    expect(res.lines[0]?.normCode).toBe("AF.15416");
    expect(res.provisional).toBe(true);
    expect(res.warnings.map((w) => w.code)).toEqual(["PRICE-ASSUMPTION"]);
  });

  it("toàn bộ đơn giá hiệu lực → không sơ bộ", () => {
    const first = quantities[0];
    if (first === undefined) throw new Error("thiếu khối lượng");
    const res = computeCost([first], book, map, "2026-12-15");
    expect(res.provisional).toBe(false);
    expect(computeCost([first], book, map, "2027-02-01").warnings.map((w) => w.code)).toEqual(["PRICE-EXPIRED"]);
  });

  it("thiếu ánh xạ, thiếu mã, sai đơn vị, sai loại giá → CalcError", () => {
    expect(codeOf(() => computeCost(quantities, book, { "slab-concrete": "btxm" }, "2026-12-15"))).toBe("MISSING_DATA");
    expect(codeOf(() => computeCost(quantities, book, { ...map, "slab-concrete": "khong-co" }, "2026-12-15"))).toBe("MISSING_DATA");
    expect(codeOf(() => computeCost(quantities, book, { ...map, "slab-concrete": "cement" }, "2026-12-15"))).toBe("INVALID_INPUT");
    expect(codeOf(() => computeCost(quantities, book, map, "15/12/2026"))).toBe("INVALID_INPUT");
    const negative: QuantityLine[] = [{ work: "slab-concrete", description: "BTXM", unit: "m3", quantity: -1, formula: "-1" }];
    expect(codeOf(() => computeCost(negative, book, map, "2026-12-15"))).toBe("INVALID_INPUT");
    const wrongUnit: QuantityLine[] = [{ work: "slab-concrete", description: "BTXM", unit: "m2", quantity: 1, formula: "1" }];
    expect(codeOf(() => computeCost(wrongUnit, book, map, "2026-12-15"))).toBe("INVALID_INPUT");
  });
});
