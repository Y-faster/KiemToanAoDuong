import { CalcError, compareClose } from "@kiemtoan/pave-common";
import { describe, expect, it } from "vitest";
import {
  axleFactor,
  checkConstructive,
  checkRigidPavement,
  deflectionModulus,
  deflectionSections,
  designJoints,
  outlierCritical,
  outlierStatistic,
  pavementInputSchema,
  rigidQuantities,
  sampleStd,
  suggestSections,
  sweepThickness,
  temperatureChartLine,
  temperatureFactor,
  type DeflectionInput,
  type PavementInput
} from "../../src/index.js";
import { readGoldenFile } from "../helpers/golden.js";

const g1 = pavementInputSchema.parse(readGoldenFile("G1-B1.json").input);
/** Ví dụ của Phụ lục E, TCVN 8867:2025. */
const annexE = [0.28, 0.38, 0.58, 0.65, 0.73, 0.79, 0.8, 0.94, 0.95, 1.05, 1.15, 1.23, 1.28, 1.29, 1.52, 1.57, 1.59, 1.63, 2.31, 2.63];

const survey = (values: readonly number[], patch: Partial<DeflectionInput> = {}, step = 50): DeflectionInput => ({
  roadClass: "III",
  measurement: { method: "benkelman" },
  surface: "dense",
  temperature: { mode: "none" },
  season: { mode: "none" },
  surfaceCondition: "không nứt",
  milledAfterMeasurement: false,
  points: values.map((deflection, i) => ({ chainage: i * step, deflection, excluded: false })),
  boundaries: [],
  ...patch
});
const fwd = (values: readonly number[], patch: Partial<DeflectionInput> = {}): DeflectionInput => survey(values, { measurement: { method: "fwd", loadKN: 50, plateRadius: 0.15 }, ...patch });
const alternate = (n: number, mean: number, d: number): number[] => Array.from({ length: n }, (_, i) => mean + (i % 2 === 0 ? d : -d));
const close = (a: number, b: number, rel = 1e-9): boolean => compareClose(a, b, { rel }).ok;
const codes = (input: DeflectionInput): string[] => deflectionSections(input).warnings.map((w) => w.code);
function errorOf(fn: () => unknown): string | undefined {
  try {
    fn();
  } catch (e) {
    return e instanceof CalcError ? e.code : "not-CalcError";
  }
  return undefined;
}

describe("E_t từ độ võng – BT (17), (18), (19)", () => {
  it("W̄ = 60, S_w = 15: W_0 = 75,6; FWD 246,3 MPa, Benkelman 152,9 MPa", () => {
    expect(close(deflectionModulus("fwd", 75.6), 18621 / 75.6)).toBe(true);
    expect(deflectionModulus("fwd", 75.6)).toBeCloseTo(246.31, 2);
    expect(deflectionModulus("benkelman", 75.6)).toBeCloseTo(152.86, 1);
    expect(errorOf(() => deflectionModulus("fwd", 0))).toBe("INVALID_INPUT");
  });

  it("S_w dùng n − 1", () => {
    expect(sampleStd([1, 3])).toBeCloseTo(Math.SQRT2, 12);
    expect(errorOf(() => sampleStd([1]))).toBe("INVALID_INPUT");
  });
});

describe("hiệu chỉnh từng điểm – TCVN 8867 CT (1)–(4), (D-2), Bảng D.2", () => {
  it("K_q của trục 100 kN, vệt bánh đường kính 33 cm: 0,977 (Bảng 1 tự làm tròn nên không đúng bằng 1)", () => {
    expect(axleFactor(100, (33 / 1.13) ** 2)).toBeCloseTo(0.977, 3);
  });

  it("K_t = K(T)/K(30) từ toán đồ: bằng 1 ở 30 °C, lớn hơn 1 khi mặt đường nguội hơn, hai đoạn thẳng gặp nhau ở 20 °C", () => {
    const d1 = temperatureChartLine(0.1, "granular");
    expect(d1).toEqual({ cold: 1.293, hot: 0.645 });
    expect(temperatureFactor(30, d1)).toBe(1);
    const K30 = 1 - (0.355 * 10) / 28.8889;
    expect(temperatureFactor(20, d1)).toBeCloseTo(1 / K30, 12);
    expect(temperatureFactor(10, d1)).toBeCloseTo((1 + (0.293 * 10) / 21.1111) / K30, 12);
    // Đọc thẳng trên hình, lớp nhựa 10 cm: K(10) = 1,145; K(40) = 0,753; sai số đọc dưới 0,008.
    expect(Math.abs(temperatureFactor(10, d1) * K30 - 1.145)).toBeLessThan(0.008);
    expect(Math.abs(temperatureFactor(40, d1) * K30 - 0.753)).toBeLessThan(0.008);
    // Ví dụ mục D.2.3: tiêu chuẩn đọc 0,77/0,887 = 0,868; theo đường vẽ thấp hơn khoảng 1%.
    expect(Math.abs(temperatureFactor(40, d1) / (0.77 / 0.887) - 1)).toBeLessThan(0.012);
    expect(errorOf(() => temperatureFactor(-5, d1))).toBe("OUT_OF_RANGE");
    expect(errorOf(() => temperatureFactor(60, d1))).toBe("OUT_OF_RANGE");
  });

  it("chiều dày giữa hai đường nội suy tuyến tính; ngoài 5–30 cm không có đường", () => {
    const mid = temperatureChartLine(0.15, "cemented");
    expect(mid.cold).toBeCloseTo((1.143 + 1.176) / 2, 12);
    expect(mid.hot).toBeCloseTo((0.646 + 0.497) / 2, 12);
    expect(temperatureChartLine(0.3, "granular")).toEqual({ cold: 1.371, hot: 0.4 });
    for (const h of [0.04, 0.31]) expect(errorOf(() => temperatureChartLine(h, "granular"))).toBe("OUT_OF_RANGE");
  });

  it("toán đồ chỉ cho cần Benkelman, lớp nhựa ≤ 30 cm, đủ nhiệt độ; mỏng hơn 5 cm lấy K_t = 1", () => {
    const formula = (h: number, upperBase: "granular" | "cemented" = "granular"): DeflectionInput["temperature"] => ({ mode: "formula", asphaltThickness: h, upperBase });
    const v = [50, 60, 55];
    expect(errorOf(() => deflectionSections(survey(v, { temperature: formula(0.32) })))).toBe("OUT_OF_RANGE");
    expect(errorOf(() => deflectionSections(survey(v, { temperature: formula(0.1) })))).toBe("INVALID_INPUT");
    expect(errorOf(() => deflectionSections(fwd(v, { temperature: formula(0.07) })))).toBe("INVALID_INPUT");
    const thin = deflectionSections(survey(v, { temperature: formula(0.04) }));
    expect(thin.points.map((p) => p.corrected)).toEqual(v);
    expect(thin.warnings.map((w) => w.code)).toContain("KT-THIN");
    const cold = (base: "granular" | "cemented", T = 18) => {
      const s = survey(v, { temperature: formula(0.1, base) });
      return codes({ ...s, points: s.points.map((p) => ({ ...p, temperature: T })) });
    };
    expect(cold("cemented")).toContain("KT-COLD");
    expect(cold("granular")).toContain("KT-COLD");
    expect(cold("granular", 20)).not.toContain("KT-COLD");
  });

  it("Bảng D.2 theo miền, tình trạng, tháng; không dùng cho FWD", () => {
    const season: DeflectionInput["season"] = { mode: "table", region: "north", surface: "cracked", months: "oct-jan" };
    expect(deflectionSections(survey([50, 60], { season })).points[0]?.corrected).toBeCloseTo(50 * 1.47, 9);
    expect(errorOf(() => deflectionSections(fwd([50, 60], { season })))).toBe("INVALID_INPUT");
  });

  it("hệ số nhập tay nhân thẳng; để trống thì 1,0 kèm cảnh báo", () => {
    const r = deflectionSections(survey([50, 60], { temperature: { mode: "manual", factor: 1.1, source: "toán đồ" }, season: { mode: "manual", factor: 1.2, source: "quan trắc" } }));
    expect(r.points[0]?.corrected).toBeCloseTo(66, 9);
    expect(codes(survey([50, 60]))).toEqual(expect.arrayContaining(["AXLE-ASSUMED", "KM-ASSUMED", "KT-ASSUMED"]));
  });

  it("FWD: quy tuyến tính về 50 kN kèm cảnh báo, bản ép khác 150 mm không dùng được", () => {
    const r = deflectionSections(fwd([40, 60], { measurement: { method: "fwd", loadKN: 40, plateRadius: 0.15 } }));
    expect(r.points[0]?.corrected).toBeCloseTo(50, 9);
    expect(r.warnings.map((w) => w.code)).toContain("FWD-LOAD");
    expect(codes(fwd([40, 60]))).not.toContain("FWD-LOAD");
    expect(errorOf(() => deflectionSections(fwd([40, 60], { measurement: { method: "fwd", loadKN: 50, plateRadius: 0.225 } })))).toBe("OUT_OF_RANGE");
  });

  it("xe đo lệch quá 5% và mặt đường nóng hơn 40 °C thì cảnh báo", () => {
    expect(codes(survey([50, 60], { measurement: { method: "benkelman", axle: { loadKN: 110, contactAreaCm2: 860 } } }))).toContain("AXLE-TOLERANCE");
    expect(codes(survey([50, 60], { measurement: { method: "benkelman", axle: { loadKN: 100, contactAreaCm2: 700 } } }))).toContain("AXLE-TOLERANCE");
    expect(codes(survey([50, 60], { measurement: { method: "benkelman", axle: { loadKN: 100, contactAreaCm2: 853 } } }))).not.toContain("AXLE-TOLERANCE");
    const hot = survey([50, 60]);
    expect(codes({ ...hot, points: hot.points.map((p) => ({ ...p, temperature: 42 })) })).toContain("HOT-SURFACE");
  });
});

describe("số liệu không dùng được", () => {
  it("cào bóc sau khi đo, trùng lý trình, lực theo điểm khi đo cần, chưa ghi hư hỏng", () => {
    const s = survey([50, 60, 55]);
    expect(errorOf(() => deflectionSections({ ...s, milledAfterMeasurement: true }))).toBe("INVALID_INPUT");
    expect(errorOf(() => deflectionSections({ ...s, points: s.points.map((p) => ({ ...p, chainage: 0 })) }))).toBe("INVALID_INPUT");
    expect(errorOf(() => deflectionSections({ ...s, points: s.points.map((p) => ({ ...p, loadKN: 50 })) }))).toBe("INVALID_INPUT");
    expect(errorOf(() => deflectionSections({ ...s, surfaceCondition: " " }))).toBe("INVALID_INPUT");
  });

  it("ranh giới ngoài tuyến hoặc đoạn còn dưới 2 điểm", () => {
    expect(errorOf(() => deflectionSections(survey([50, 60, 55], { boundaries: [500] })))).toBe("INVALID_INPUT");
    expect(errorOf(() => deflectionSections(survey([50, 60, 55], { boundaries: [25] })))).toBe("INVALID_INPUT");
  });
});

describe("sai số thô – Phụ lục E", () => {
  it("mọi số đo bằng nhau sau hiệu chỉnh: không gợi ý loại, không xác nhận điểm đã loại", () => {
    const season = { mode: "manual" as const, factor: 1.14, source: "giả định" };
    for (const v of [50, 47.3, 33.3]) {
      const r = deflectionSections(survey(Array.from({ length: 7 }, () => v), { season }));
      expect(r.points.some((p) => p.suspect)).toBe(false);
      const input = survey(Array.from({ length: 7 }, () => v), { season });
      const removed = deflectionSections({ ...input, points: input.points.map((p, i) => ({ ...p, excluded: i === 0 })) });
      expect(removed.sections[0]?.outlier?.verdict).toBe("not-justified");
    }
  });

  it("tái lập ví dụ của tiêu chuẩn: 0,435 (k = 2) và 0,274 (k = 4), đều nhỏ hơn C", () => {
    expect(outlierStatistic(annexE, 2, 0)).toBeCloseTo(0.435, 3);
    expect(outlierStatistic(annexE, 2, 2)).toBeCloseTo(0.274, 3);
    expect(outlierCritical(20, 2)).toBe(0.484);
    expect(outlierCritical(20, 4)).toBe(0.299);
  });

  it("n ngoài bảng lấy dòng nhỏ hơn gần nhất; không có dòng hoặc cột thì null", () => {
    expect(outlierCritical(24, 1)).toBe(outlierCritical(20, 1));
    expect(outlierCritical(80, 1)).toBe(outlierCritical(50, 1));
    expect(outlierCritical(2, 1)).toBeNull();
    expect(outlierCritical(10, 6)).toBeNull();
  });

  it("gợi ý hai điểm lớn nhất của ví dụ nhưng không tự loại; kỹ sư loại cả bốn điểm thì đủ căn cứ", () => {
    const values = annexE.map((x) => x * 100);
    const s = survey(values);
    const before = deflectionSections(s);
    expect(before.points.filter((p) => p.suspect).map((p) => p.measured)).toEqual([231, 263]);
    expect(before.sections[0]?.nUsed).toBe(20);
    const drop = new Set([0, 1, 18, 19]);
    const after = deflectionSections({ ...s, points: s.points.map((p, i) => ({ ...p, excluded: drop.has(i) })) });
    expect(after.sections[0]?.outlier?.verdict).toBe("justified");
    expect(after.sections[0]?.nUsed).toBe(16);
  });

  it("loại điểm không cực trị hoặc không đủ khác biệt: vẫn tính nhưng cảnh báo thiếu căn cứ", () => {
    const s = survey(annexE.map((x) => x * 100));
    const drop = (k: number) => ({ ...s, points: s.points.map((p, i) => ({ ...p, excluded: i === k })) });
    expect(codes(drop(10))).toContain("EXCLUDED-UNJUSTIFIED");
    expect(codes(drop(0))).toContain("EXCLUDED-UNJUSTIFIED");
  });

  it("các điểm bằng nhau: không chia cho 0", () => {
    expect(errorOf(() => outlierStatistic([5, 5, 5], 1, 0))).toBe("INVALID_INPUT");
    expect(deflectionSections(survey([50, 50, 50])).sections[0]?.std).toBe(0);
  });
});

describe("chia đoạn đồng nhất – Phụ lục F", () => {
  it("hai đoạn chênh lớn: một ranh giới giữa hai điểm đo", () => {
    expect(suggestSections(survey([...alternate(20, 40, 2), ...alternate(20, 80, 2)])).boundaries).toEqual([975]);
  });

  it("chênh dưới 10% (BTN chặt) thì gộp; lớp mặt cấp thấp gộp đến 15%", () => {
    const values = [...alternate(20, 50, 0.5), ...alternate(20, 56, 0.5)];
    expect(suggestSections(survey(values)).boundaries).toHaveLength(1);
    expect(suggestSections(survey(values, { surface: "other" })).boundaries).toEqual([]);
    expect(suggestSections(survey([...alternate(20, 50, 0.5), ...alternate(20, 52, 0.5)])).boundaries).toEqual([]);
  });

  it("đoạn yếu ngắn hơn 500 m bị nhập nhưng được nhắc xem xét tách riêng", () => {
    const s = suggestSections(survey([...alternate(20, 40, 2), ...alternate(4, 90, 2), ...alternate(20, 40, 2)]));
    expect(s.boundaries).not.toContain(975);
    expect(s.weakSpots).toHaveLength(1);
    expect(s.weakSpots[0]).toMatchObject({ from: 975, to: 1175 });
  });

  it("tuyến đều hoặc hết điểm", () => {
    expect(suggestSections(survey([50, 50, 50])).boundaries).toEqual([]);
    const s = survey([50, 60]);
    expect(errorOf(() => suggestSections({ ...s, points: s.points.map((p) => ({ ...p, excluded: true })) }))).toBe("INVALID_INPUT");
  });

  it("cảnh báo đoạn ngắn, ít điểm; K tham khảo chỉ khi lớn hơn 1,04", () => {
    expect(codes(survey([50, 60, 55]))).toEqual(expect.arrayContaining(["SECTION-SHORT", "FEW-POINTS", "OLD-SURFACE-CONDITION"]));
    expect(deflectionSections(survey([50, 60], { roadClass: "I" })).sections[0]?.reference?.K).toBe(2);
    expect(deflectionSections(survey([50, 60], { roadClass: "V" })).sections[0]?.reference).toBeNull();
  });
});

describe("kiểm toán tấm trên mặt đường nhựa cũ (KB3)", () => {
  it("cảnh báo chỉ có ở đoạn không quyết định vẫn được nêu, kèm tên đoạn", () => {
    const r = checkRigidPavement({ ...g1, L: 3.5, Pm: 150, slab: { ...g1.slab, hc: 0.26 }, E0: null, subbaseLayers: [], base: { type: "old-asphalt", sections: [{ name: "Đoạn 1", Et: 60 }, { name: "Đoạn 2", Et: 700 }] } });
    expect(r.values.governingSection).toBe("Đoạn 2");
    expect(r.warnings.find((w) => w.code === "U-10")?.message).toMatch(/^Đoạn 1: /);
    expect(new Set(r.warnings.map((w) => w.code)).size).toBe(r.warnings.length);
  });

  const over = (...Ets: number[]): PavementInput => ({ ...g1, base: { type: "old-asphalt", sections: Ets.map((Et, i) => ({ name: `Đoạn ${i + 1}`, Et })) }, subbaseLayers: [], E0: null });

  it("cùng E_t thì trùng kết quả mô hình 8.3 của móng hạt", () => {
    const a = checkRigidPavement(g1).values;
    const b = checkRigidPavement(over(a.Et)).values;
    expect([b.model, b.r, b.sigmaPr, b.sigmaTr, b.dk1Ratio, b.dk2Ratio]).toEqual(["8.3", a.r, a.sigmaPr, a.sigmaTr, a.dk1Ratio, a.dk2Ratio]);
    expect([b.hx, b.Ex, b.alpha]).toEqual([0, null, null]);
    expect(a.sections).toBeNull();
  });

  it("đoạn bất lợi nhất lấy theo tỷ lệ sử dụng, có thể là đoạn E_t lớn (ứng suất nhiệt)", () => {
    const v = checkRigidPavement(over(120, 600)).values;
    const worst = [...(v.sections ?? [])].sort((x, y) => Math.max(y.dk1Ratio, y.dk2Ratio) - Math.max(x.dk1Ratio, x.dk2Ratio))[0];
    expect(v.governingSection).toBe(worst?.name);
    expect(v.sections).toHaveLength(2);
  });

  it("một đoạn không đạt thì cả kết cấu không đạt; quét h_c xét mọi đoạn", () => {
    const base = over(30, 300);
    const thin = { ...base, slab: { ...base.slab, hc: 0.18 } };
    expect(checkRigidPavement(thin).values.strengthOk).toBe("fail");
    const both = sweepThickness(base, [0.2, 0.22, 0.24, 0.26, 0.28]);
    const each = [30, 300].map((Et) => sweepThickness(over(Et), [0.2, 0.22, 0.24, 0.26, 0.28]));
    both.rows.forEach((r, i) => expect(r.maxRatio).toBe(Math.max(...each.map((s) => s.rows[i]?.maxRatio ?? Number.NaN))));
  });

  it("schema: không khai báo thêm móng, không nhập E_0; loại móng khác vẫn bắt buộc E_0", () => {
    expect(pavementInputSchema.safeParse(over(200)).success).toBe(true);
    expect(pavementInputSchema.safeParse({ ...over(200), E0: 40 }).success).toBe(false);
    expect(pavementInputSchema.safeParse({ ...over(200), subbaseLayers: [{ h: 0.15, E: 250 }] }).success).toBe(false);
    expect(pavementInputSchema.safeParse({ ...g1, E0: null }).success).toBe(false);
  });

  it("cấu tạo móng không kết luận, kỹ sư xác nhận; khối lượng không có móng; cắt khe dọc 1/3·h do kỹ sư chọn, trong khoảng Hình 6(b)", () => {
    const c = checkConstructive({ ...over(200), Ne: 5e6 }, { designLife: 20, eta: 0.35, maxAxleLoad: 100 });
    expect([c.values.baseCheck, c.values.subbaseCheck, c.values.hbCheck, c.values.interlayerCheck]).toEqual(["not-evaluated", "not-evaluated", "not-evaluated", "not-required"]);
    expect(c.warnings.map((w) => w.code)).toContain("OLD-BASE");
    expect(rigidQuantities(over(200)).some((q) => /^(base|subbase|separation|tack)/.test(q.work))).toBe(false);
    const joints = designJoints(over(200));
    const { ratio } = joints.values.longitudinalCutDepth;
    expect(ratio).toBeCloseTo(1 / 3, 12);
    expect(ratio).toBeLessThanOrEqual(2 / 5);
    const cut = joints.trace.find((t) => t.symbol === "cắt khe dọc");
    expect([cut?.formula, cut?.clause, cut?.basis]).toEqual(["1/3·h trên mặt đường nhựa cũ, kỹ sư chọn", "Hình 6(b), kỹ sư chọn", "engineering-judgment"]);
    expect(joints.warnings.map((w) => w.code)).toContain("OLD-LONG-CUT");
    expect(joints.warnings.map((w) => w.code)).not.toContain("U-06");
  });
});
