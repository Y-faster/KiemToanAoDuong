import { CalcError, type QuantityLine } from "@kiemtoan/pave-common";
import { describe, expect, it } from "vitest";
import {
  checkConstructive,
  coefficient,
  designJoints,
  designThickness,
  frMinOf,
  loadTccs39Data,
  pavementInputSchema,
  rigidQuantities,
  type PavementInput
} from "../../src/index.js";
import { inRange } from "../../src/constructive.js";
import { readGoldenFile } from "../helpers/golden.js";

const g3 = pavementInputSchema.parse(readGoldenFile("G3-sheet-current.json").input);
const ctx = { designLife: 20, eta: 0.35, maxAxleLoad: 140 };
const data = loadTccs39Data();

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

describe("constructive – Mục VII bảng tính", () => {
  it("f_r,min theo Điều 8.2.3 (thứ tự trường hợp)", () => {
    expect(frMinOf(data, "I", "medium", 180)).toBe(5);
    expect(frMinOf(data, "IV", "heavy", 180)).toBe(5);
    expect(frMinOf(data, "IV", "light", 100)).toBe(4);
    expect(frMinOf(data, "IV", "light", 101)).toBe(4.5);
    expect(frMinOf(data, "III", "medium", 90)).toBe(4.5);
  });

  it("U-14 (kỹ sư chốt 12/12/2026): quy mô Nhẹ, P_m ≤ 100 kN nhưng phổ trục có trục > 100 kN → f_r,min theo phổ trục, cảnh báo khác bảng tính", () => {
    const light: PavementInput = { ...g3, roadClass: "IV", Ne: 20000, Pm: 100 };
    const res = checkConstructive(light, ctx);
    expect(res.values.frMin).toBe(4.5);
    expect(res.warnings.find((w) => w.code === "U-14")?.engineeringJudgment).toBe(true);
    const noHeavy = checkConstructive(light, { ...ctx, maxAxleLoad: 95 });
    expect(noHeavy.values.frMin).toBe(4);
    expect(noHeavy.warnings.map((w) => w.code)).not.toContain("U-14");
    const pmAbove = checkConstructive({ ...light, Pm: 150 }, ctx);
    expect(pmAbove.values.frMin).toBe(4.5);
    expect(pmAbove.warnings.map((w) => w.code)).not.toContain("U-14");
  });

  it("inRange coi giá trị đúng bằng biên là trong khoảng", () => {
    expect(inRange(1.13, 1.08, 1.13)).toBe(true);
    expect(inRange(0.1 + 0.2, 0, 0.3)).toBe(true);
    expect(inRange(1.14, 1.08, 1.13)).toBe(false);
  });

  it("móng BT nghèo cho quy mô Nặng: đạt nhờ xếp hạng, cảnh báo nhận định U-13", () => {
    const input: PavementInput = { ...g3, base: { type: "lean-concrete", hb: 0.18, Eb: 21000, muB: 0.2, fbr: 2.5, asphaltInterlayer: true } };
    const res = checkConstructive(input, ctx);
    expect(res.values.baseCheck).toBe("pass");
    expect(res.warnings.find((w) => w.code === "U-13")?.engineeringJudgment).toBe(true);
    expect(checkConstructive(g3, ctx).warnings.map((w) => w.code)).not.toContain("U-13");
  });

  it("chiều dày móng dưới theo Điều 5.2.6 khi khai báo vật liệu (U-08)", () => {
    const withMat = (h: number, material: "granular" | "cement-treated"): PavementInput => ({ ...g3, subbaseLayers: [{ h, E: 260, material }] });
    expect(checkConstructive(withMat(0.2, "granular"), ctx).values.subbaseThicknessCheck).toBe("pass");
    expect(checkConstructive(withMat(0.15, "granular"), ctx).values.subbaseThicknessCheck).toBe("warning");
    expect(checkConstructive(withMat(0.15, "cement-treated"), ctx).values.subbaseThicknessCheck).toBe("pass");
    const res = checkConstructive(g3, ctx);
    expect(res.values.subbaseThicknessCheck).toBe("not-evaluated");
    expect(res.warnings.map((w) => w.code)).toContain("U-08");
    expect(checkConstructive({ ...g3, subbaseLayers: [] }, ctx).values.subbaseThicknessCheck).toBe("not-required");
  });

  it("cảnh báo móng dưới được đếm vào kết luận", () => {
    const v = checkConstructive({ ...g3, subbaseLayers: [{ h: 0.3, E: 260, material: "granular" }] }, ctx).values;
    expect(v.warningCount).toBe(1);
    expect(v.constructiveOk).toBe("pass");
  });

  it("cấp III thiếu bề rộng phần xe chạy → η chưa kiểm tra", () => {
    const res = checkConstructive(without(g3, "carriagewayWidth"), ctx);
    expect(res.values.etaCheck).toBe("not-evaluated");
    expect(res.warnings.map((w) => w.code)).toContain("ETA-WIDTH");
  });

  it("đầu vào sai schema → INVALID_INPUT", () => {
    expect(codeOf(() => checkConstructive({ ...g3, L: -1 }, ctx))).toBe("INVALID_INPUT");
    expect(codeOf(() => checkConstructive(g3, { ...ctx, eta: 0 }))).toBe("INVALID_INPUT");
  });

  // U-16 (kỹ sư chốt 27/12/2026): Bảng 3 yêu cầu f_br ≥ 2,5 MPa cho móng BT nghèo khi quy mô rất nặng, cực nặng.
  it("f_br tối thiểu của móng BT nghèo: chỉ xét quy mô rất nặng, cực nặng; thiếu là không đạt", () => {
    const run = (Ne: number, fbr: number) =>
      checkConstructive({ ...g3, Ne, base: { type: "lean-concrete", hb: 0.18, Eb: 21000, muB: 0.2, fbr, asphaltInterlayer: true } }, { designLife: 20, eta: 0.35, maxAxleLoad: 140 }).values;
    for (const Ne of [3e7, 2e10]) {
      expect(run(Ne, 2.5)).toMatchObject({ fbrMin: 2.5, fbrCheck: "pass" });
      expect(run(Ne, 2.49)).toMatchObject({ fbrMin: 2.5, fbrCheck: "fail", constructiveOk: "fail" });
      expect(run(Ne, 2.49).failCount).toBe(run(Ne, 2.5).failCount + 1);
    }
    expect(run(5e6, 2)).toMatchObject({ fbrMin: null, fbrCheck: "not-required" });
    expect(checkConstructive(g3, { designLife: 20, eta: 0.35, maxAxleLoad: 140 }).values.fbrCheck).toBe("not-required");
  });

  it("mức f_br tối thiểu ở Bảng 3 và ở gợi ý nhập (coefficients.json) là một trị số", () => {
    const mins = data.baseRequirements.records.flatMap((r) => r.requirements.fbrMinMPa ?? []);
    expect(mins.length).toBeGreaterThan(0);
    for (const m of mins) expect(m).toBe(coefficient(data, "fbrMin").value);
  });
});

describe("joints – Mục VIII bảng tính", () => {
  it("h_tk = h_c + 6 mm", () => {
    expect(designThickness(0.24)).toBeCloseTo(0.246, 12);
  });

  it("quy mô Trung bình có bố trí thanh truyền lực → cắt khe co 1/4–1/3 h", () => {
    const medium: PavementInput = { ...g3, Ne: 500000, joints: { tieBars: true, dowels: true } };
    const v = designJoints(medium).values;
    expect(v.dowelRequired).toBe("not-required");
    expect(v.contractionCutDepth.withDowel).toBe(true);
    expect(designJoints({ ...medium, joints: { tieBars: true, dowels: false } }).values.contractionCutDepth.withDowel).toBe(false);
  });

  it("ngoài Bảng 5, 6 → cảnh báo nhận định", () => {
    const thin = designJoints({ ...g3, slab: { ...g3.slab, hc: 0.18 } });
    expect(thin.warnings.map((w) => w.code)).toEqual(expect.arrayContaining(["U-04-BELOW", "U-05-GAP"]));
    const gap = designJoints({ ...g3, slab: { ...g3.slab, hc: 0.25 } });
    expect(gap.values.tieBar.diameterMm).toBe(16);
    expect(gap.warnings.map((w) => w.code)).toContain("U-05-GAP");
    const wide = designJoints({ ...g3, B: 4.6 });
    expect(wide.values.tieBar.spacingRowDistanceM).toBe(4.5);
    expect(wide.warnings.map((w) => w.code)).toContain("U-05-WIDTH");
  });

  // U-04, U-05, U-06 (kỹ sư chốt 14/12/2026): không đổi số, cảnh báo ghi đã chốt, vẫn gắn cờ engineeringJudgment.
  it("U-04, U-05, U-06: cảnh báo ghi kỹ sư chốt 14/12/2026, giữ cờ nhận định", () => {
    const res = designJoints(g3);
    for (const code of ["U-04", "U-05", "U-06"]) {
      const w = res.warnings.find((x) => x.code === code);
      expect(w?.engineeringJudgment, code).toBe(true);
      expect(w?.message, code).toContain("kỹ sư chốt 14/12/2026");
    }
    const below = designJoints({ ...g3, slab: { ...g3.slab, hc: 0.18 } }).warnings.find((w) => w.code === "U-04-BELOW");
    expect(below?.message).toContain("ngoài bảng");
  });

  it("U-06: có lớp BTN cách ly vẫn xét khe dọc theo loại móng trên", () => {
    if (g3.base.type !== "cement-treated") throw new Error("G3 phải có móng gia cố xi măng");
    const plain = designJoints(g3).values.longitudinalCutDepth;
    const withInterlayer = designJoints({ ...g3, base: { ...g3.base, asphaltInterlayer: true } }).values.longitudinalCutDepth;
    expect(withInterlayer).toEqual(plain);
    expect(plain.ratio).toBe(0.4);
  });

  it("khe dãn 12–15 lần L; mở rộng móng trên Điều 5.2.8", () => {
    const v = designJoints(g3).values;
    expect(v.expansionJoint.minSpacingM).toEqual({ min: 54, max: 67.5 });
    expect(v.baseWidening).toEqual({ simple: 0.3, slipForm: 0.65 });
  });

  it("khe ngừng thi công (Điều 6.2.2, Hình 7): có thanh truyền lực, cắt (1/5–1/4)·h kể cả khi khe co có thanh", () => {
    const v = designJoints(g3).values;
    // G3 h_tk = 246 mm; khe co có thanh (quy mô nặng) cắt (1/4–1/3)·h, khe ngừng vẫn (1/5–1/4)·h theo Hình 7.
    expect(v.contractionCutDepth.withDowel).toBe(true);
    expect(v.constructionJoint.dowelRequired).toBe("required");
    expect(v.constructionJoint.cutDepth.ratio).toEqual({ min: 0.2, max: 0.25 });
    expect(v.constructionJoint.cutDepth.minMm).toBeCloseTo(246 * 0.2, 9);
    expect(v.constructionJoint.cutDepth.maxMm).toBeCloseTo(246 * 0.25, 9);
    expect(v.constructionJoint.cutWidthMm).toEqual({ min: 3, max: 8 });
    // Quy mô trung bình (khe co không bắt buộc thanh): khe ngừng vẫn phải có thanh.
    expect(designJoints({ ...g3, Ne: 2e5 }).values.constructionJoint.dowelRequired).toBe("required");
  });

  it("khe dãn có thanh truyền lực di động (Điều 6.2.5, Hình 10)", () => {
    expect(designJoints(g3).values.expansionJoint.dowelRequired).toBe("required");
    expect(designJoints({ ...g3, Ne: 2e5 }).values.expansionJoint.dowelRequired).toBe("required");
  });

  it("khe dọc giả chỉ khi vệt rải > 4,5 m (Điều 6.1.2); chưa nhập vệt rải thì chưa đánh giá", () => {
    const status = (inp: PavementInput) => designJoints(inp).values.longitudinalFalseJoint;
    expect(status(g3)).toEqual({ status: "not-evaluated", pavingWidthThresholdM: 4.5 });
    expect(designJoints(g3).warnings.some((w) => w.code === "PAVING-WIDTH")).toBe(true);
    expect(status({ ...g3, pavingWidth: 7 }).status).toBe("required");
    expect(status({ ...g3, pavingWidth: 4.5 }).status).toBe("not-required");
    expect(status({ ...g3, pavingWidth: 4.5 + 1e-12 }).status).toBe("not-required");
    expect(status({ ...g3, pavingWidth: 3.5 }).status).toBe("not-required");
    expect(designJoints({ ...g3, pavingWidth: 7 }).warnings.some((w) => w.code === "PAVING-WIDTH")).toBe(false);
    // Chiều sâu cắt khe dọc giả (golden) không đổi.
    expect(designJoints({ ...g3, pavingWidth: 7 }).values.longitudinalCutDepth).toEqual(designJoints(g3).values.longitudinalCutDepth);
  });

  it("đọc điều kiện từ data: bỏ khe ngừng khỏi requiredWhen.joints thì không còn bắt buộc thanh", () => {
    const noJoints = { ...data, dowels: { ...data.dowels, requiredWhen: { ...data.dowels.requiredWhen, joints: [] } } };
    const v = designJoints(g3, noJoints).values;
    expect(v.constructionJoint.dowelRequired).toBe("not-required");
    expect(v.expansionJoint.dowelRequired).toBe("not-required");
    // Quy mô trung bình, khe co không thanh, khe ngừng không bắt buộc: không có thép thanh truyền lực.
    expect(rigidQuantities({ ...g3, Ne: 2e5 }, {}, noJoints).find((l) => l.work === "dowel-bars")?.quantity).toBe(0);
  });
});

describe("quantities – khối lượng /m²", () => {
  it("BTXM theo h_c (mặc định, kỹ sư chốt) hoặc h_tk; khe co 1/L, khe dọc theo số khe trong W", () => {
    const q = rigidQuantities(g3);
    const byWork = Object.fromEntries(q.map((l) => [l.work, l.quantity]));
    expect(byWork["slab-concrete"]).toBe(0.24);
    expect(byWork["base:cement-treated"]).toBe(0.18);
    expect(byWork["subbase:1"]).toBe(0.15);
    expect(byWork["transverse-joint-cut"]).toBeCloseTo(1 / 4.5, 12);
    // W = 12, B = 3,5 → 4 dải, 3 khe dọc trong phần xe chạy.
    expect(byWork["longitudinal-joint-cut"]).toBeCloseTo(3 / 12, 12);
    expect(byWork["asphalt-interlayer"]).toBeUndefined();
    expect(rigidQuantities(g3, "design-thickness").find((l) => l.work === "slab-concrete")?.quantity).toBeCloseTo(0.246, 12);
  });

  it("có lớp BTN cách ly → thêm 1 m²; móng hạt không có dòng cách ly", () => {
    const lean: PavementInput = { ...g3, base: { type: "lean-concrete", hb: 0.18, Eb: 21000, muB: 0.2, fbr: 2.5, asphaltInterlayer: true } };
    expect(rigidQuantities(lean).find((l) => l.work === "asphalt-interlayer")?.quantity).toBe(1);
    const granular: PavementInput = { ...g3, base: { type: "granular", hb: 0.2, Eb: 300 }, subbaseLayers: [{ h: 0.2, E: 260, material: "granular" }] };
    const q = rigidQuantities(granular);
    expect(q.map((l) => l.work)).not.toContain("asphalt-interlayer");
    expect(q.find((l) => l.work === "subbase:1")?.description).toContain("CPĐD");
    expect(codeOf(() => rigidQuantities({ ...g3, B: 0 }))).toBe("INVALID_INPUT");
  });

  // U-15, phương án C (anh Yan, 13/12/2026).
  it("ván khuôn = h × chiều dài mép khuôn: mặc định (⌈W/B⌉ + 1)/W, thiếu W thì 2/B, người dùng nhập ghi đè", () => {
    const formwork = (lines: readonly { work: string; quantity: number }[]): number | undefined => lines.find((l) => l.work === "formwork")?.quantity;
    // W = 12, B = 3,5 → 4 dải, 5 mép khuôn trên 12 m.
    // Mép dọc (⌈W/B⌉ + 1)/W cộng mép ngang khe ngừng 1/L_đổ (mặc định L_đổ = 100 m, giả định U-15).
    expect(formwork(rigidQuantities(g3))).toBeCloseTo(0.24 * (5 / 12 + 1 / 100), 12);
    expect(formwork(rigidQuantities(g3, { basis: "design-thickness" }))).toBeCloseTo(0.246 * (5 / 12 + 1 / 100), 12);
    // W chia hết cho B: không thêm dải do sai số dấu phẩy động.
    expect(formwork(rigidQuantities({ ...g3, carriagewayWidth: 7 }))).toBeCloseTo(0.24 * (3 / 7 + 1 / 100), 12);
    // 8,4/2,8 = 3,0000000000000004 trong dấu phẩy động: vẫn là 3 dải.
    expect(formwork(rigidQuantities({ ...g3, carriagewayWidth: 8.4, B: 2.8 }))).toBeCloseTo(0.24 * (4 / 8.4 + 1 / 100), 12);
    expect(formwork(rigidQuantities(without(g3, "carriagewayWidth")))).toBeCloseTo(0.24 * (2 / 3.5 + 1 / 100), 12);
    expect(formwork(rigidQuantities(g3, { pourLengthPerDay: 50 }))).toBeCloseTo(0.24 * (5 / 12 + 1 / 50), 12);
    expect(codeOf(() => rigidQuantities(g3, { pourLengthPerDay: 0 }))).toBe("INVALID_INPUT");
    // Người dùng nhập là tổng chiều dài mép khuôn (cả mép ngang): không cộng thêm.
    expect(formwork(rigidQuantities(g3, { formEdgeLengthPerM2: 1 }))).toBe(0.24);
    expect(formwork(rigidQuantities(g3, { formEdgeLengthPerM2: 0 }))).toBe(0);
    expect(codeOf(() => rigidQuantities(g3, { formEdgeLengthPerM2: -1 }))).toBe("INVALID_INPUT");
  });

  it("xoa mặt, bảo dưỡng 1 m²; màng dính bám chỉ trên móng gia cố xi măng không có lớp BTN cách ly", () => {
    const byWork = Object.fromEntries(rigidQuantities(g3).map((l) => [l.work, l.quantity]));
    expect(byWork["surface-finish"]).toBe(1);
    expect(byWork["curing"]).toBe(1);
    expect(byWork["tack-coat"]).toBe(1);
    if (g3.base.type !== "cement-treated") throw new Error("G3 phải có móng gia cố xi măng");
    const withInterlayer: PavementInput = { ...g3, base: { ...g3.base, asphaltInterlayer: true } };
    const works = rigidQuantities(withInterlayer).map((l) => l.work);
    expect(works).toContain("asphalt-interlayer");
    expect(works).not.toContain("tack-coat");
    const granular: PavementInput = { ...g3, base: { type: "granular", hb: 0.2, Eb: 300 }, subbaseLayers: [] };
    expect(rigidQuantities(granular).map((l) => l.work)).not.toContain("tack-coat");
    // Điều 5.2.4 không nêu lớp ngăn cách trên móng BTN; móng BT nghèo phải có lớp BTN cách ly (kiểm ở checkConstructive).
    const asphalt: PavementInput = { ...g3, base: { type: "asphalt", hb: 0.1, Eb: 1800, muB: 0.35, asphaltInterlayer: false } };
    expect(rigidQuantities(asphalt).map((l) => l.work)).not.toContain("tack-coat");
    const lean: PavementInput = { ...g3, base: { type: "lean-concrete", hb: 0.18, Eb: 21000, muB: 0.2, fbr: 2.5, asphaltInterlayer: false } };
    expect(rigidQuantities(lean).map((l) => l.work)).not.toContain("tack-coat");
  });

  // U-15, bốn mục còn lại (13/12/2026).
  it("khe dọc: số khe trong phần xe chạy (⌈W/B⌉ − 1)/W; W ≤ B không có khe dọc; thiếu W giữ 1/B", () => {
    const cut = (inp: PavementInput): number | undefined => rigidQuantities(inp).find((l) => l.work === "longitudinal-joint-cut")?.quantity;
    expect(cut({ ...g3, carriagewayWidth: 7 })).toBeCloseTo(1 / 7, 12);
    expect(cut({ ...g3, carriagewayWidth: 8.4, B: 2.8 })).toBeCloseTo(2 / 8.4, 12);
    expect(cut({ ...g3, carriagewayWidth: 3.5 })).toBe(0);
    expect(cut({ ...g3, carriagewayWidth: 3 })).toBe(0);
    expect(cut(without(g3, "carriagewayWidth"))).toBeCloseTo(1 / 3.5, 12);
  });

  it("lớp phủ mặt móng trên lấy từ data Điều 5.2.4 (mô tả dựng từ số trong data)", () => {
    const tack = rigidQuantities(g3).find((l) => l.work === "tack-coat");
    expect(tack?.description).toBe("Láng nhựa ≥ 10 mm / màng chống thấm ≥ 0,20 L/m² (tưới 2 lần) trên móng trên cấp phối đá dăm gia cố xi măng (Điều 5.2.4)");
    const granular: PavementInput = { ...g3, base: { type: "granular", hb: 0.2, Eb: 300 }, subbaseLayers: [] };
    expect(rigidQuantities(granular).find((l) => l.work === "separation-layer")?.description).toBe(
      "Lớp ngăn cách giấy dầu / vải địa kỹ thuật trên móng trên cấp phối đá dăm (Điều 5.2.4)"
    );
    // Bỏ bản ghi móng gia cố xi măng khỏi data thì không sinh dòng tack-coat.
    const layers = data.baseRequirements.baseSurfaceLayers.filter((r) => r.baseType !== "cement-treated");
    const noTack = { ...data, baseRequirements: { ...data.baseRequirements, baseSurfaceLayers: layers } };
    expect(rigidQuantities(g3, {}, noTack).map((l) => l.work)).not.toContain("tack-coat");
  });

  it("lớp ngăn cách giấy dầu / vải địa trên móng CPĐD (Điều 5.2.4); móng khác không có", () => {
    const granular: PavementInput = { ...g3, base: { type: "granular", hb: 0.2, Eb: 300 }, subbaseLayers: [] };
    const line = rigidQuantities(granular).find((l) => l.work === "separation-layer");
    expect(line?.quantity).toBe(1);
    expect(line?.unit).toBe("m2");
    expect(rigidQuantities(g3).map((l) => l.work)).not.toContain("separation-layer");
    const asphalt: PavementInput = { ...g3, base: { type: "asphalt", hb: 0.1, Eb: 1800, muB: 0.35, asphaltInterlayer: false } };
    expect(rigidQuantities(asphalt).map((l) => l.work)).not.toContain("separation-layer");
  });

  it("thanh truyền lực (kg/m²): khe co khi bắt buộc / chọn bố trí; khe ngừng thi công khi khe co không có thanh", () => {
    const dowel = (inp: PavementInput, opts: Parameters<typeof rigidQuantities>[1] = {}) => rigidQuantities(inp, opts).find((l) => l.work === "dowel-bars");
    // G3 quy mô nặng: bắt buộc (Điều 6.2.3). h_tk 246 mm → dòng 260 mm Bảng 6: Ø32 (cận dưới), dài 450 mm, @ ≤ 300, mép 150–250.
    // B = 3,5 m: (3500 − 2·250)/300 = 10 khoảng → 11 thanh mỗi khe.
    const bar = (Math.PI / 4) * 0.032 ** 2 * 0.45 * 7850;
    const heavy = dowel(g3);
    expect(heavy?.unit).toBe("kg");
    expect(heavy?.quantity).toBeCloseTo((11 * bar) / (3.5 * 4.5), 12);
    // Khe co đã có thanh: khe ngừng đặt tại khe co, không cộng thêm (Điều 6.2.2).
    expect(dowel(g3, { pourLengthPerDay: 50 })?.quantity).toBeCloseTo((11 * bar) / (3.5 * 4.5), 12);

    const medium: PavementInput = { ...g3, Ne: 2e5 };
    expect(designJoints(medium).values.dowelRequired).toBe("not-required");
    // Không bắt buộc: chỉ khe ngừng thi công (1 khe / dải / ngày, mặc định L_đổ = 100 m).
    expect(dowel(medium)?.quantity).toBeCloseTo((11 * bar) / (3.5 * 100), 12);
    expect(dowel(medium, { pourLengthPerDay: 50 })?.quantity).toBeCloseTo((11 * bar) / (3.5 * 50), 12);
    // Kỹ sư chọn bố trí thanh ở khe co.
    expect(dowel({ ...medium, joints: { tieBars: true, dowels: true } })?.quantity).toBeCloseTo((11 * bar) / (3.5 * 4.5), 12);
    // B = 4,5 m: (4500 − 500)/300 = 13,3 → 14 khoảng, 15 thanh.
    expect(dowel({ ...g3, B: 4.5, L: 5 })?.quantity).toBeCloseTo((15 * bar) / (4.5 * 5), 12);
    // B = 2,8 m (dấu phẩy động): (2800 − 500)/300 = 7,67 → 8 khoảng, 9 thanh.
    expect(dowel({ ...g3, B: 2.8, L: 4 })?.quantity).toBeCloseTo((9 * bar) / (2.8 * 4), 12);
    // h_tk 186 mm dưới dòng nhỏ nhất Bảng 6 (200 mm): lấy dòng 200 (U-04, kỹ sư chốt 14/12/2026) – Ø25 × 400 (U-04-BELOW ở designJoints).
    const thin = (Math.PI / 4) * 0.025 ** 2 * 0.4 * 7850;
    expect(dowel({ ...g3, slab: { ...g3.slab, hc: 0.18 } })?.quantity).toBeCloseTo((11 * thin) / (3.5 * 4.5), 12);
    // Công thức ghi rõ L_đổ mặc định là giả định.
    expect(dowel(medium)?.formula).toContain("giả định U-15");
    // Dòng Bảng 6 lấy theo h_tk dù khối lượng BTXM tính theo h_c.
    expect(dowel(g3, { basis: "design-thickness" })?.quantity).toBeCloseTo((11 * bar) / (3.5 * 4.5), 12);
  });

  it("dòng người dùng nhập nối sau dòng của lõi; mã phải bắt đầu bằng user: và không trùng", () => {
    const geotextile: QuantityLine = { work: "user:geotextile", description: "Vải địa kỹ thuật", unit: "m2", quantity: 1, formula: "1 m²" };
    const lines = rigidQuantities(g3, { userLines: [geotextile] });
    expect(lines.at(-1)).toEqual(geotextile);
    expect(codeOf(() => rigidQuantities(g3, { userLines: [{ ...geotextile, work: "geotextile" }] }))).toBe("INVALID_INPUT");
    expect(codeOf(() => rigidQuantities(g3, { userLines: [geotextile, geotextile] }))).toBe("INVALID_INPUT");
  });
});
