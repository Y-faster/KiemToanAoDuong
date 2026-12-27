import { describe, expect, it } from "vitest";
import { buildInput } from "../lib/build-input";
import { buildPriceItem, evaluateCost } from "../lib/cost";
import { draftFromInput, newPricing, type AlternativeDraft, type Pricing } from "../lib/model";
import { REFERENCE_PRICES, applyReferencePrices } from "../lib/reference-prices";
import { g3Input, g3Traffic } from "./g3";

const DATE = "2026-12-27";
const plain = draftFromInput(g3Input, g3Traffic, "PA", "a");
const g3: AlternativeDraft = { ...plain, subbaseLayers: plain.subbaseLayers.map((l) => ({ ...l, material: "granular" as const })) };
function evaluate(pricing: Pricing, alt: AlternativeDraft) {
  const build = buildInput(alt);
  const ev = evaluateCost(pricing, alt, build);
  if (!build.ok || ev.state !== "ok") throw new Error(JSON.stringify(ev));
  return { ev, input: build.input };
}
function fill(alt: AlternativeDraft, base: Pricing = newPricing("")) {
  const { ev, input } = evaluate(base, alt);
  return applyReferencePrices(base, ev.rows, input, DATE);
}
const missing = (book: Pricing, alt: AlternativeDraft) =>
  evaluate(book, alt)
    .ev.rows.filter((r) => r.problem !== null)
    .map((r) => r.line.work);

describe("bộ đơn giá mẫu", () => {
  it("mọi đơn giá hợp lệ, là giả định, có nguồn và mã định mức", () => {
    for (const d of fill(g3).items) {
      const b = buildPriceItem(d);
      if (!b.ok) throw new Error(`${d.name}: ${b.problems.join("; ")}`);
      expect(b.item.assumption).toBe(true);
      expect(b.item.source?.issuedOn).toBe(REFERENCE_PRICES.issuedOn);
      const included = REFERENCE_PRICES.items.find((r) => r.id === d.id)?.includedIn;
      if (included !== undefined) expect(b.item).toMatchObject({ unitPrice: 0, note: expect.stringContaining(included) });
      else expect(b.item.normCode).toMatch(/^A[DFL]\.\d{5}$/);
    }
  });

  it("quy đổi đơn vị định mức; khối lượng dự toán mẫu ra đúng chi phí trực tiếp đã lập", () => {
    const price = new Map(fill(g3).items.map((i) => [i.id, i.unitPrice ?? Number.NaN]));
    // 958.840 đ của dự toán lập đầu, trừ 117.269 đ bảo dưỡng AL.19110 tính trùng. Khối lượng trong dự toán mẫu (đã đổi sang m³, m², kg, m); G8 làm tròn từng dòng đến đồng.
    const sample: Record<string, number> = {
      "ref-slab-concrete-m400": 0.24,
      "ref-base-cement-treated-5": 0.18,
      "ref-subbase-granular": 0.15,
      "ref-tack-coat": 1,
      "ref-formwork": 0.1,
      "ref-dowel-bars": 2,
      "ref-transverse-joint-cut": 0.222,
      "ref-longitudinal-joint-cut": 0.25
    };
    const total = Object.entries(sample).reduce((s, [id, q]) => s + q * (price.get(id) ?? Number.NaN), 0);
    expect(Math.abs(total - 841_571)).toBeLessThan(5);
  });

  it("đúng vật liệu dự toán mẫu thì đủ đơn giá, tổng ghi sơ bộ", () => {
    const book = fill(g3);
    expect(missing(book, g3)).toEqual([]);
    const { ev } = evaluate(book, g3);
    expect(ev.result?.provisional).toBe(true);
    for (const work of ["surface-finish", "curing"]) expect(ev.result?.lines.find((l) => l.work === work)?.amount).toBe(0);
    // Lệch dự toán mẫu dưới 0,1% do G8 làm tròn khối lượng ván khuôn, thép, khe.
    expect(Math.abs((ev.result?.total ?? 0) / 841_571 - 1)).toBeLessThan(0.001);
  });

  it("vật liệu khác dự toán mẫu thì không gán", () => {
    expect(missing(fill(plain), plain)).toEqual(["subbase:1"]);
    const fr45 = { ...g3, slab: { ...g3.slab, fr: 4.5 } };
    // Chưa có mã BTXM thì cũng không coi tạo nhám, bảo dưỡng là đã gồm.
    expect(missing(fill(fr45), fr45)).toEqual(["slab-concrete", "surface-finish", "curing"]);
    const other = { ...fill(g3), map: { [evaluate(newPricing(DATE), g3).ev.rows[0]?.key.key ?? ""]: "ref-base-cement-treated-5" } };
    expect(missing(fill(g3, other), g3)).toEqual(["surface-finish", "curing"]);
    const weak = { ...g3, subbaseLayers: g3.subbaseLayers.map((l) => ({ ...l, E: 150 })) };
    expect(missing(fill(weak), weak)).toEqual(["subbase:1"]);
    const stiff = { ...g3, base: { ...g3.base, Eb: 1500 } };
    expect(missing(fill(stiff), stiff)).toContain("base:cement-treated");
  });

  it("không đè dữ liệu người dùng; bấm lần hai không đổi gì", () => {
    const book = fill(g3);
    expect(fill(g3, book)).toEqual(book);
    const mine: Pricing = {
      ...book,
      region: "Tây Ninh",
      costDate: "2026-12-01",
      items: book.items.map((i) => (i.id === "ref-curing" ? { ...i, unitPrice: 9000 } : i)),
      map: { ...book.map, formwork: "ref-tack-coat" }
    };
    expect(fill(g3, mine)).toEqual(mine);
  });
});
