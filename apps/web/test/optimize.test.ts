import { stressTest } from "@kiemtoan/optimizer";
import { checkConstructive, pavementInputSchema, loadTccs39Data } from "@kiemtoan/tccs39";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { buildInput } from "../lib/build-input";
import { createMissingPrices, evaluateCost } from "../lib/cost";
import { evaluateAlternative, overallVerdict } from "../lib/evaluate";
import { draftFromInput, newAlternative, newPricing, type AlternativeDraft, type Pricing } from "../lib/model";
import { applyPlan, buildGrid, frLevels, optimize, planName, pmSteps, stressCheck, stressScenarios, subbaseRange, suggestSpace, type OptimizeResult, type Plan, type SearchSpace, type StressCase } from "../lib/optimize";
import { g3Input, g3Traffic } from "./g3";
import { readGolden } from "./golden";

const DATE = "2026-12-24";
const data = loadTccs39Data();
const price = z.looseObject({ unitPrice: z.number() });
const plan = z.looseObject({ id: z.string(), fr: z.number(), hc: z.number(), hb: z.number(), hsb: z.number(), costPerM2: z.number() });
const named = z.looseObject({ value: z.string() });
const g4 = z
  .looseObject({
    input: z.unknown(),
    rows: z.array(plan),
    prices: z.looseObject({
      concreteByFr: z.array(z.looseObject({ fr: z.number(), unitPrice: z.number() })),
      formwork: price,
      baseCementTreated: price,
      tackCoat: price,
      subbaseGranular: price,
      fixedItems: price
    }),
    expected: z.looseObject({ cheapestPlan: named, cheapestPlanWithinRatio087: named, cheapestPlanWithinRatio090: named })
  })
  .parse(readGolden("G4-scenario-medium-load.json"));

/** Phương án gốc G4; t, η, trục đơn nặng nhất không có trong golden (sheet không kiểm), chỉ để chạy được kiểm tra cấu tạo. */
const base: AlternativeDraft = {
  ...draftFromInput(pavementInputSchema.parse(g4.input), { designLife: 20, eta: 0.35, maxAxleLoad: 140 }, "PA-KT", "a"),
  cost: { basis: "design-thickness", formEdgeLengthPerM2: 1, pourLengthPerDay: null, userLines: [{ id: "fixed", description: "Hạng mục cố định", unit: "m2", quantity: 1 }] }
};
const traffic = { designLife: 20, eta: 0.35, maxAxleLoad: 140 };
const space: SearchSpace = {
  fr: [4.5, 5, 5.5],
  hc: { from: 0.22, to: 0.35, step: 0.01 },
  hb: { from: 0.15, to: 0.25, step: 0.02 },
  subbase: { vary: true, allowNone: true, range: { from: 0.18, to: 0.24, step: 0.02 }, E: 260, material: "granular" },
  allowOutsideRange: false,
  singleLiftOnly: false,
  maxRatio: null,
  stressPm: null
};
const p = g4.prices;
const UNIT: Record<string, number | undefined> = {
  formwork: p.formwork.unitPrice,
  "tack-coat": p.tackCoat.unitPrice,
  "base:cement-treated": p.baseCementTreated.unitPrice,
  "subbase:1": p.subbaseGranular.unitPrice,
  "user:fixed": p.fixedItems.unitPrice
};
function pricing(s: SearchSpace, alt: AlternativeDraft = base): Pricing {
  let book = newPricing(DATE);
  for (const fr of s.fr) {
    const d = applyPlan(alt, s, { fr, hc: 0.24, hb: 0.15, hsb: 0.18 });
    const ev = evaluateCost(book, d, buildInput(d));
    if (ev.state !== "ok") throw new Error(JSON.stringify(ev));
    const before = new Set(book.items.map((i) => i.id));
    book = createMissingPrices(book, ev.rows, DATE);
    const works = new Map(ev.rows.map((r) => [book.map[r.key.key], r.line.work]));
    const concrete = p.concreteByFr.find((c) => c.fr === fr)?.unitPrice ?? 0;
    book = {
      ...book,
      items: book.items.map((i) => {
        if (before.has(i.id)) return i;
        const work = works.get(i.id) ?? "";
        return { ...i, assumption: true, unitPrice: work === "slab-concrete" ? concrete : (UNIT[work] ?? 0) };
      })
    };
  }
  return book;
}
const book = pricing(space);
const solve = (s: SearchSpace, b: Pricing = book, alt: AlternativeDraft = base): OptimizeResult => {
  const r = optimize({ base: alt, space: s, pricing: b });
  if (!r.ok) throw new Error(r.problems.join("; "));
  return r.result;
};

describe("tối ưu qua đường giao diện (G4)", () => {
  const sheetSpace: SearchSpace = { ...space, hc: { from: 0.22, to: 0.25, step: 0.01 }, hb: { from: 0.15, to: 0.15, step: 0.01 }, subbase: { ...space.subbase, range: { from: 0.15, to: 0.15, step: 0.01 } } };
  it.each([
    [null, g4.expected.cheapestPlan.value],
    [0.9, g4.expected.cheapestPlanWithinRatio090.value]
  ])("lưới trong dải của sheet, ngưỡng %s → phương án rẻ nhất của sheet, chi phí lệch ≤ 1 đ", (maxRatio, id) => {
    const r = solve({ ...sheetSpace, maxRatio });
    const best = r.rows[r.top[0]?.index ?? -1];
    const sheet = g4.rows.find((x) => x.id === id);
    if (sheet === undefined) throw new Error("golden thiếu phương án");
    expect(best?.plan).toEqual({ fr: sheet.fr, hc: sheet.hc, hb: sheet.hb, hsb: sheet.hsb });
    expect(Math.abs((best?.assessment?.cost ?? Number.NaN) - sheet.costPerM2)).toBeLessThanOrEqual(1);
  });

  it("lưới đầy đủ 3 × 18 × 6 × 5 dưới 2 giây", { timeout: 20_000 }, () => {
    const s: SearchSpace = { ...space, hc: { from: 0.18, to: 0.35, step: 0.01 } };
    // Lấy lần nhanh nhất trong tối đa ba lần: tiêu chí là tốc độ của bộ tối ưu, không phải mức bận của máy chạy test song song.
    let r = solve(s);
    let ms = Number.POSITIVE_INFINITY;
    for (let i = 0; i < 3 && ms >= 2000; i++) {
      const t = performance.now();
      r = solve(s);
      ms = performance.now() - t;
    }
    expect(r.rows).toHaveLength(1620);
    expect(r.counts.unpriced + r.counts.error).toBe(0);
    expect(ms, `${ms} ms`).toBeLessThan(2000);
  });

  it("kết quả của một phương án trùng màn hình phương án; bảng xếp theo chi phí", () => {
    const r = solve(space);
    const costs = r.top.map((t) => r.rows[t.index]?.assessment?.cost ?? Number.NaN);
    expect(costs).toHaveLength(10);
    expect(costs).toEqual([...costs].sort((a, b) => a - b));
    const row = r.rows[r.top[3]?.index ?? -1];
    if (row === undefined) throw new Error("thiếu phương án");
    const d = applyPlan(base, space, row.plan);
    const ev = evaluateAlternative(d);
    expect(overallVerdict(ev)).toBe("pass");
    const c = evaluateCost(book, d, ev.build);
    expect(c.state === "ok" ? c.result?.total : null).toBe(row.assessment?.cost);
  });

  it("thiếu đơn giá của một mức f_r: không xếp hạng mức đó, nêu đúng công tác, không dùng giá mức khác", () => {
    const partial = pricing({ ...space, fr: [5] });
    const r = solve(space, partial);
    expect(r.top.every((t) => r.rows[t.index]?.plan.fr === 5)).toBe(true);
    expect(r.counts.unpriced).toBeGreaterThan(0);
    expect(r.unpriced.map((x) => x.key.key).sort()).toEqual(["slab-concrete|fr=4.5|granite", "slab-concrete|fr=5.5|granite"]);
    const noDate = solve(space, { ...book, costDate: "" });
    expect(noDate.top).toEqual([]);
    expect(noDate.costIssues.join()).toContain("ngày tính");
  });
});

describe("kiểm tra bền vững", () => {
  it("N_e lấy cận trên quy mô Bảng 1, P_m theo số người dùng nhập", () => {
    const [ne, pm] = stressScenarios(data, 180);
    const input = pavementInputSchema.parse(g4.input);
    const c: StressCase = { input, traffic, classNe: input.Ne };
    expect(ne?.apply(c)).toMatchObject({ ok: true, candidate: { input: { Ne: 1_000_000, Pm: 150 }, classNe: input.Ne } });
    expect(pm?.apply(c)).toMatchObject({ ok: true, candidate: { input: { Ne: input.Ne, Pm: 180 }, classNe: input.Ne } });
    expect(ne?.apply({ ...c, classNe: 2e10 }).ok).toBe(false);
  });
  it("xét lại cấu tạo: quy mô Nhẹ, P_m vượt 100 kN thì f_r 4,0 không còn đạt Điều 8.2.3 dù cường độ đạt", () => {
    const g4Input = pavementInputSchema.parse(g4.input);
    // Đường cấp IV quy mô Nhẹ, móng CPĐD, tấm đủ dày để cường độ không khống chế.
    const input = pavementInputSchema.parse({ ...g4Input, roadClass: "IV", gammaR: 1.05, Ne: 20_000, Pm: 100, slab: { ...g4Input.slab, fr: 4, hc: 0.3 }, base: { type: "granular", hb: 0.18, Eb: 300 }, subbaseLayers: [] });
    const c: StressCase = { input, traffic: { ...traffic, maxAxleLoad: 100 }, classNe: input.Ne };
    expect(checkConstructive(input, c.traffic).values.constructiveOk).toBe("pass");
    const r = stressTest(c, stressScenarios(data, 120), stressCheck);
    const [ne, pm] = r.outcomes.map((o) => o.outcome);
    // N_e lên 3·10⁴ vẫn xét theo quy mô Nhẹ: móng CPĐD không bị loại vì quy ước ranh giới U-01.
    expect(ne).toMatchObject({ state: "ok", pass: true });
    expect(pm).toMatchObject({ state: "ok", pass: false, reason: "cấu tạo: f_r nhỏ hơn f_r,min 4,5 MPa" });
    expect(pm?.state === "ok" ? pm.ratio : 2).toBeLessThan(1);
    expect(r.verdict).toBe("sensitive");
  });
  it("chưa nhập P_m tăng một bậc thì không gắn nhãn bền vững", () => {
    expect(solve(space).top.some((t) => t.stress.verdict === "robust")).toBe(false);
    const strong = solve({ ...space, maxRatio: 0.7, stressPm: 160 });
    expect(strong.top.some((t) => t.stress.verdict === "robust")).toBe(true);
  });
  it("gợi ý bậc P_m chỉ lấy trị số lớn hơn P_m đang dùng", () => {
    expect(pmSteps(data, 180).every((x) => x > 180)).toBe(true);
    expect(pmSteps(data, null)).toEqual([]);
  });
});

describe("lựa chọn của kỹ sư (chốt 25/12/2026)", () => {
  const wide: SearchSpace = { ...space, hb: { from: 0.1, to: 0.2, step: 0.01 } };
  const best = (s: SearchSpace) => {
    const r = solve(s);
    const row = r.rows[r.top[0]?.index ?? -1];
    if (row === undefined) throw new Error("không có phương án");
    return { r, row };
  };
  it("chiều dày móng ngoài khoảng Điều 5.2.2 mặc định bị loại; bật cho phép thì được xếp hạng kèm cảnh báo", () => {
    const { r, row } = best(wide);
    expect(row.plan).toEqual({ fr: 5, hc: 0.22, hb: 0.15, hsb: 0 });
    expect(r.exclusions.outsideRange).toBeGreaterThan(0);
    expect(r.counts.excluded).toBe(r.exclusions.outsideRange);
    expect(r.rows.every((x) => x.status !== "accepted" || (x.plan.hb >= 0.15 && x.assessment?.outsideRange === false))).toBe(true);
    const open = best({ ...wide, allowOutsideRange: true });
    expect(open.row.plan.hb).toBe(0.1);
    expect(open.row.assessment).toMatchObject({ outsideRange: true, constructiveWarnings: 1 });
    expect(open.r.counts.excluded).toBe(0);
  });
  it("chiều dày móng dưới ngoài khoảng Điều 5.2.6 cũng bị loại; thiếu vật liệu thì không chạy", () => {
    const thin: SearchSpace = { ...space, subbase: { ...space.subbase, allowNone: false, range: { from: 0.1, to: 0.2, step: 0.02 } } };
    expect(best(thin).row.plan.hsb).toBeGreaterThanOrEqual(0.18);
    const g = buildGrid(base, { ...thin, subbase: { ...thin.subbase, material: null } });
    expect(g.ok ? "" : g.problems.join()).toContain("chọn vật liệu");
  });
  it("lớp móng dưới giữ nguyên: ngoài khoảng thì loại, chưa khai báo vật liệu thì không chạy (không lọt bộ lọc)", () => {
    const keep: SearchSpace = { ...space, subbase: { ...space.subbase, vary: false } };
    const withLayers = (...layers: Array<{ h: number; material: "granular" | null }>): AlternativeDraft => ({ ...base, subbaseLayers: layers.map((l, i) => ({ id: `L${i}`, E: 260, ...l })) });
    const declared = solve(keep, book, withLayers({ h: 0.1, material: "granular" }));
    expect(declared.counts.accepted + declared.counts.unpriced).toBe(0);
    expect(declared.counts.excluded).toBeGreaterThan(0);
    const missing = (s: SearchSpace, alt: AlternativeDraft) => {
      const g = buildGrid(alt, s);
      return g.ok ? "" : g.problems.join();
    };
    expect(missing(keep, withLayers({ h: 0.1, material: null }))).toContain("Lớp móng dưới thứ 1");
    // Cho phép ngoài khoảng nhưng lọc số lớp thi công: vẫn cần vật liệu, kể cả lớp thứ hai.
    const one: SearchSpace = { ...space, allowOutsideRange: true, singleLiftOnly: true };
    expect(missing(one, withLayers({ h: 0.2, material: "granular" }, { h: 0.5, material: null }))).toContain("Lớp móng dưới thứ 2");
    expect(missing({ ...one, singleLiftOnly: false }, withLayers({ h: 0.2, material: "granular" }, { h: 0.5, material: null }))).toBe("");
  });
  it("khoảng móng dưới theo vật liệu (Điều 5.2.6)", () => {
    expect(subbaseRange(data, "granular")).toEqual({ from: 0.18, to: 0.24, step: 0.02 });
    expect(subbaseRange(data, "cement-treated")).toEqual({ from: 0.15, to: 0.2, step: 0.01 });
  });
  it("số lớp thi công: CPĐD gia cố xi măng trên 18 cm là hai lớp; chọn chỉ một lớp thì loại", () => {
    const s: SearchSpace = { ...space, hb: { from: 0.18, to: 0.19, step: 0.01 } };
    const all = solve(s);
    const lifts = (hb: number, hsb: number) => all.rows.find((x) => x.plan.hb === hb && x.plan.hsb === hsb)?.assessment;
    expect(lifts(0.18, 0.2)).toMatchObject({ baseLifts: 1, subbaseLifts: [1] });
    expect(lifts(0.19, 0.22)).toMatchObject({ baseLifts: 2, subbaseLifts: [2] });
    expect(all.counts.excluded).toBe(0);
    const one = solve({ ...s, singleLiftOnly: true });
    expect(one.exclusions.multiLift).toBe(one.counts.excluded);
    expect(one.rows.filter((x) => x.status === "accepted").every((x) => x.plan.hb === 0.18 && x.plan.hsb <= 0.2)).toBe(true);
  });
  it("móng BT nghèo quy mô rất nặng, f_br dưới Bảng 3: không phương án nào đạt, nêu mức tối thiểu; đủ f_br thì không nêu", () => {
    const run = (fbr: number) => {
      const alt: AlternativeDraft = {
        ...draftFromInput(pavementInputSchema.parse({ ...g3Input, Ne: 3e7, base: { type: "lean-concrete", hb: 0.2, Eb: 21000, muB: 0.2, fbr, asphaltInterlayer: true } }), traffic, "PA", "a")
      };
      return solve({ ...space, fr: [5], hc: { from: 0.3, to: 0.35, step: 0.05 }, hb: { from: 0.2, to: 0.2, step: 0.01 }, subbase: { ...space.subbase, allowNone: false } }, newPricing(DATE), alt);
    };
    const short = run(2.4);
    expect(short.fbrShortOf).toBe(2.5);
    expect(short.counts.infeasible).toBe(short.rows.length);
    const enough = run(2.5);
    expect(enough.fbrShortOf).toBeNull();
    expect(enough.counts.infeasible).toBeLessThan(enough.rows.length);
  });

  it("h_c dưới Bảng 2 chỉ được nhắc, không loại", () => {
    const { row } = best({ ...space, hc: { from: 0.18, to: 0.25, step: 0.01 } });
    expect(row.plan.hc).toBe(0.21);
    expect(row.assessment?.hcBelowReference).toBe(true);
  });
});

describe("khoảng tìm", () => {
  const g3 = draftFromInput(g3Input, g3Traffic, "PA", "a");
  it("gợi ý từ bảng tra theo quy mô và loại móng", () => {
    const s = suggestSpace(data, g3);
    // G3 quy mô Nặng: f_r,min = 5,0 MPa (Điều 8.2.3) nên không gợi ý mức thấp hơn.
    expect(s.fr).toEqual([5, 5.5]);
    expect(suggestSpace(data, base).fr).toEqual([4.5, 5, 5.5]);
    expect(s.hc).toEqual({ from: 0.24, to: 0.35, step: 0.01 });
    expect(s.hb).toEqual({ from: 0.15, to: 0.25, step: 0.01 });
    expect(s).toMatchObject({ allowOutsideRange: false, singleLiftOnly: false });
    expect(s.subbase).toMatchObject({ vary: true, allowNone: false, range: { from: 0.18, to: 0.24, step: 0.02 }, E: 260 });
    expect(s.maxRatio).toBeNull();
    expect(suggestSpace(data, base).subbase).toMatchObject({ vary: false, allowNone: true });
  });
  it("phương án trống không làm sập; báo thiếu gì", () => {
    const blank = newAlternative("x", "x");
    expect(frLevels(data, blank)).toHaveLength(10);
    const g = buildGrid(blank, suggestSpace(data, blank));
    expect(g.ok).toBe(false);
  });
  it("E_c thí nghiệm chỉ đúng cho f_r của mẫu: chặn các mức f_r khác", () => {
    const tested = { ...base, slab: { ...base.slab, EcTest: 32000 } };
    expect(suggestSpace(data, tested).fr).toEqual([5]);
    const g = buildGrid(tested, space);
    expect(g.ok ? "" : g.problems.join()).toContain("E_c thí nghiệm");
  });
  it("E_c thí nghiệm với f_r không trùng cột Bảng 11: vẫn chạy được với đúng f_r đó", () => {
    const tested = { ...g3, slab: { ...g3.slab, fr: 5.2, EcTest: 32000 } };
    const suggested = suggestSpace(data, tested);
    const s: SearchSpace = { ...suggested, subbase: { ...suggested.subbase, material: "granular" } };
    expect(s.fr).toEqual([5.2]);
    const r = solve(s, newPricing(DATE), tested);
    expect(r.counts.error).toBe(0);
    expect(r.counts.unpriced).toBeGreaterThan(0);
  });
  it("mô đun móng dưới sai bị chặn trước khi chạy, kể cả khi lưới có phương án bỏ lớp", () => {
    expect(buildGrid(base, { ...space, subbase: { ...space.subbase, E: -5 } }).ok).toBe(false);
  });
  it("thiếu số liệu kiểm tra cấu tạo, lưới quá lớn, P_m bền vững nhỏ hơn P_m: báo lý do", () => {
    const text = (alt: AlternativeDraft, s: SearchSpace) => {
      const g = buildGrid(alt, s);
      return g.ok ? "" : g.problems.join();
    };
    expect(text({ ...base, eta: null }, space)).toContain("kiểm tra cấu tạo");
    expect(text(base, { ...space, hc: { from: 0.2, to: 0.4, step: 0.0005 } })).toContain("tối đa");
    expect(text(base, { ...space, stressPm: 120 })).toContain("P_m");
    expect(text(base, { ...space, fr: [] })).toContain("f_r");
    expect(text(base, { ...space, hb: { from: 0.2, to: 0.1, step: 0.01 } })).toContain("h_b");
  });
  it("chỉ thay lớp móng dưới thứ nhất, lớp sau giữ nguyên; không duyệt thì giữ như gốc", () => {
    const l2 = { id: "L2", h: 0.2, E: 150, material: null };
    const two = { ...g3, subbaseLayers: [...g3.subbaseLayers, l2] };
    const at = (hsb: number, vary = true) => applyPlan(two, { subbase: { ...space.subbase, vary } }, { fr: 5, hc: 0.25, hb: 0.18, hsb }).subbaseLayers;
    expect(at(0)).toEqual([l2]);
    expect(at(0.2)).toEqual([{ id: "L1", h: 0.2, E: 260, material: "granular" }, l2]);
    expect(at(0.15, false)).toEqual(two.subbaseLayers);
  });
  it("tên phương án", () => {
    const p: Plan = { fr: 5, hc: 0.22, hb: 0.15, hsb: 0 };
    expect(planName(p, [])).toBe("f_r 5 · 22/15 cm");
    expect(planName({ ...p, hsb: 0.18 }, [0.2])).toBe("f_r 5 · 22/15/18/20 cm");
    // Bỏ lớp thứ nhất thì lớp giữ nguyên bên dưới vẫn phải có trong tên.
    expect(planName(p, [0.2])).toBe("f_r 5 · 22/15/20 cm");
  });
});
