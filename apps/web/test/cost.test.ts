import { pavementInputSchema, type PavementInput } from "@kiemtoan/tccs39";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { buildInput } from "../lib/build-input";
import { assignPrice, buildPriceItem, createMissingPrices, evaluateCost, priceKey, removePrice } from "../lib/cost";
import { cloneAlternative, draftFromInput, localDate, newPriceItem, newPricing, type AlternativeDraft, type Pricing } from "../lib/model";
import { g3Input, g3Traffic } from "./g3";
import { readGolden } from "./golden";

const DATE = "2026-12-24";
const g3 = draftFromInput(g3Input, g3Traffic, "PA", "a");
const cost = (pricing: Pricing, alt: AlternativeDraft = g3) => {
  const ev = evaluateCost(pricing, alt, buildInput(alt));
  if (ev.state !== "ok") throw new Error(JSON.stringify(ev));
  return ev;
};
/** Sổ có đủ dòng cho phương án, đơn giá theo hàm `price`, tất cả giả định. */
function priced(alt: AlternativeDraft, price: (work: string) => number, base: Pricing = newPricing(DATE)): Pricing {
  const book = createMissingPrices(base, cost(base, alt).rows, DATE);
  const byId = new Map(cost(book, alt).rows.map((r) => [r.priceId, r.line.work]));
  return { ...book, items: book.items.map((i) => (byId.has(i.id) ? { ...i, unitPrice: price(byId.get(i.id) ?? ""), assumption: true } : i)) };
}

const price = z.looseObject({ unitPrice: z.number() });
const g4 = z
  .looseObject({
    input: z.unknown(),
    subbaseLayerWhenPresent: z.object({ E: z.number(), material: z.enum(["granular", "cement-treated"]) }),
    rows: z.array(z.looseObject({ id: z.string(), fr: z.number(), hc: z.number(), hb: z.number(), hsb: z.number(), costPerM2: z.number() })),
    prices: z.looseObject({
      concreteByFr: z.array(z.looseObject({ fr: z.number(), unitPrice: z.number() })),
      formwork: price,
      baseCementTreated: price,
      tackCoat: price,
      subbaseGranular: price,
      fixedItems: price
    })
  })
  .parse(readGolden("G4-scenario-medium-load.json"));

describe("chi phí qua đường giao diện", () => {
  // Sheet G4 gộp khe, thép khe, xoa mặt, bảo dưỡng vào hạng mục cố định: các dòng đó nhập giá 0, như g4-cost.test.ts của lõi.
  it.each(g4.rows.map((r) => [r.id, r] as const))("G4 %s: lệch bảng tính ≤ 1 đ", (_id, r) => {
    const base = pavementInputSchema.parse(g4.input);
    const input: PavementInput = pavementInputSchema.parse({
      ...base,
      slab: { ...base.slab, hc: r.hc, fr: r.fr },
      base: { ...base.base, hb: r.hb },
      subbaseLayers: r.hsb > 0 ? [{ h: r.hsb, ...g4.subbaseLayerWhenPresent }] : []
    });
    const alt: AlternativeDraft = {
      ...draftFromInput(input, null, r.id, r.id),
      cost: { basis: "design-thickness", formEdgeLengthPerM2: 1, pourLengthPerDay: null, userLines: [{ id: "fixed", description: "Hạng mục cố định", unit: "m2", quantity: 1 }] }
    };
    const p = g4.prices;
    const prices: Record<string, number | undefined> = {
      "slab-concrete": p.concreteByFr.find((c) => c.fr === r.fr)?.unitPrice,
      formwork: p.formwork.unitPrice,
      "tack-coat": p.tackCoat.unitPrice,
      "base:cement-treated": p.baseCementTreated.unitPrice,
      "subbase:1": p.subbaseGranular.unitPrice,
      "user:fixed": p.fixedItems.unitPrice
    };
    const ev = cost(priced(alt, (work) => prices[work] ?? 0), alt);
    expect(Math.abs((ev.result?.total ?? Number.NaN) - r.costPerM2)).toBeLessThanOrEqual(1);
    expect(ev.result?.provisional).toBe(true);
  });

  it("thiếu một đơn giá: không có tổng, báo số công tác đã có giá", () => {
    const book = priced(g3, () => 1000);
    expect(cost(book).result).not.toBeNull();
    const first = book.items[0];
    if (first === undefined) throw new Error("sổ trống");
    const less = cost(removePrice(book, first.id));
    expect(less.result).toBeNull();
    expect(less.priced).toBe(less.needed - 1);
    expect(less.rows[0]?.problem).toBe("Chưa gán đơn giá");
  });

  it("đổi f_r hoặc vật liệu móng: phải gán lại đơn giá của lớp đó, trả về giá trị cũ thì gán cũ còn", () => {
    const book = priced(g3, () => 1000);
    const other = { ...cloneAlternative(g3, "PA2", "b"), slab: { ...g3.slab, fr: 4.5 } };
    const ev = cost(book, other);
    expect(ev.result).toBeNull();
    expect(ev.rows.filter((r) => r.problem !== null).map((r) => r.line.work)).toEqual(["slab-concrete"]);
    expect(cost(book, { ...other, slab: { ...other.slab, fr: 5 } }).result).not.toBeNull();
    // Chỉ đổi chiều dày: đơn giá giữ nguyên.
    expect(cost(book, { ...g3, slab: { ...g3.slab, hc: 0.26 } }).result).not.toBeNull();
  });

  it("hạng mục thêm: nhân bản dùng chung giá; đổi tên ở bản sao thì phải gán lại, bản gốc không đổi", () => {
    const line = { id: "u", description: "Vải địa kỹ thuật", unit: "m2" as const, quantity: 1 };
    const pa1 = { ...g3, cost: { ...g3.cost, userLines: [line] } };
    const book = priced(pa1, (w) => (w === "user:u" ? 20_000 : 1000));
    const before = cost(book, pa1).result?.total;
    expect(cost(book, cloneAlternative(pa1, "PA2", "b")).result?.total).toBe(before);
    const pa2 = { ...cloneAlternative(pa1, "PA2", "b"), cost: { ...pa1.cost, userLines: [{ ...line, description: "Lưới địa kỹ thuật" }] } };
    expect(cost(book, pa2).result).toBeNull();
    const repriced = priced(pa2, (w) => (w === "user:u" ? 90_000 : 1000), book);
    expect(cost(repriced, pa2).result?.total).toBe((before ?? 0) + 70_000);
    expect(cost(repriced, pa1).result?.total).toBe(before);
  });

  it("hai lớp móng dưới cùng vật liệu dùng chung một đơn giá; khác mô đun thì khác", () => {
    const layer = g3.subbaseLayers[0];
    if (layer === undefined) throw new Error("G3 thiếu móng dưới");
    const same = { ...g3, subbaseLayers: [layer, { ...layer, id: "L2" }] };
    const base = newPricing(DATE);
    const n = createMissingPrices(base, cost(base).rows, DATE).items.length;
    expect(createMissingPrices(base, cost(base, same).rows, DATE).items).toHaveLength(n);
    const diff = { ...g3, subbaseLayers: [layer, { ...layer, id: "L2", E: 200 }] };
    expect(createMissingPrices(base, cost(base, diff).rows, DATE).items).toHaveLength(n + 1);
  });

  it("tạo đơn giá lần hai không sinh dòng trùng; đơn giá trống chưa dùng được", () => {
    const base = newPricing("");
    const once = createMissingPrices(base, cost(base).rows, DATE);
    expect(once.costDate).toBe(DATE);
    expect(createMissingPrices(once, cost(once).rows, DATE)).toEqual(once);
    expect(cost(once).rows[0]?.problem).toContain("Chưa nhập đơn giá");
  });

  it("đơn giá đổi đơn vị sau khi gán: báo ở dòng đó, không có tổng", () => {
    const book = priced(g3, () => 1000);
    const ev = cost({ ...book, items: book.items.map((i, k) => (k === 0 ? { ...i, unit: "m2" as const } : i)) });
    expect(ev.result).toBeNull();
    expect(ev.rows[0]?.problem).toContain("Đơn vị khối lượng m3");
  });

  it("chưa nhập ngày tính hoặc hạng mục thêm chưa đủ: không có tổng", () => {
    const book = priced(g3, () => 1000);
    expect(cost({ ...book, costDate: "" }).result).toBeNull();
    const alt = { ...g3, cost: { ...g3.cost, userLines: [{ id: "u", description: "Lu nền", unit: null, quantity: 1 }] } };
    const ev = cost(book, alt);
    expect(ev.result).toBeNull();
    expect(ev.issues).toHaveLength(1);
  });

  it("phương án thiếu ô bắt buộc: chưa tính chi phí", () => {
    const alt = { ...g3, E0: null };
    expect(evaluateCost(newPricing(DATE), alt, buildInput(alt))).toEqual({ state: "no-input" });
  });

  it("bỏ gán một khóa", () => {
    const k = priceKey({ work: "slab-concrete", description: "BTXM", unit: "m3" }, g3Input).key;
    expect(assignPrice(assignPrice(newPricing(DATE), k, "x"), k, null).map).toEqual({});
  });
});

describe("đơn giá phải kèm nguồn", () => {
  const item = { ...newPriceItem("BTXM", "m3", "p"), unitPrice: 2_000_000 };
  it("không nguồn, không giả định → chưa dùng được", () => {
    const b = buildPriceItem(item);
    expect(b.ok).toBe(false);
    if (!b.ok) expect(b.problems.join()).toContain("phải có nguồn");
  });
  it("đánh dấu giả định thì dùng được", () => expect(buildPriceItem({ ...item, assumption: true }).ok).toBe(true));
  it("đủ nguồn, kỳ, ngày hiệu lực; hết hiệu lực thì tổng là sơ bộ", () => {
    const full = { ...item, sourceKind: "estimate-g8" as const, issuer: "Dự toán mẫu", period: "Quý IV/2026", effectiveFrom: "2026-10-01" };
    expect(buildPriceItem(full).ok).toBe(true);
    expect(buildPriceItem({ ...full, issuer: "" }).ok).toBe(false);
    expect(buildPriceItem({ ...full, effectiveFrom: "" }).ok).toBe(false);
    const book = priced(g3, () => 1000);
    const sourced = (effectiveTo: string) => ({ ...book, items: book.items.map((i) => ({ ...full, id: i.id, unit: i.unit, unitPrice: i.unitPrice, effectiveTo })) });
    expect(cost(sourced("")).result?.provisional).toBe(false);
    expect(cost(sourced("2026-11-30")).result?.provisional).toBe(true);
  });
  it("ngày theo giờ máy", () => expect(localDate(new Date(2026, 0, 5, 23, 30))).toBe("2026-01-05"));
});
