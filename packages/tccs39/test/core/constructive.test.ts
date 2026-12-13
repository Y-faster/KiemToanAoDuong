import { CalcError, type QuantityLine } from "@kiemtoan/pave-common";
import { describe, expect, it } from "vitest";
import {
  checkConstructive,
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

  it("khe dãn 12–15 lần L; mở rộng móng trên Điều 5.2.8", () => {
    const v = designJoints(g3).values;
    expect(v.expansionJoint.minSpacingM).toEqual({ min: 54, max: 67.5 });
    expect(v.baseWidening).toEqual({ simple: 0.3, slipForm: 0.65 });
  });
});

describe("quantities – khối lượng /m²", () => {
  it("BTXM theo h_c (mặc định, kỹ sư chốt) hoặc h_tk; khe co 1/L, khe dọc 1/B", () => {
    const q = rigidQuantities(g3);
    const byWork = Object.fromEntries(q.map((l) => [l.work, l.quantity]));
    expect(byWork["slab-concrete"]).toBe(0.24);
    expect(byWork["base:cement-treated"]).toBe(0.18);
    expect(byWork["subbase:1"]).toBe(0.15);
    expect(byWork["transverse-joint-cut"]).toBeCloseTo(1 / 4.5, 12);
    expect(byWork["longitudinal-joint-cut"]).toBeCloseTo(1 / 3.5, 12);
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
    expect(formwork(rigidQuantities(g3))).toBeCloseTo((0.24 * 5) / 12, 12);
    expect(formwork(rigidQuantities(g3, { basis: "design-thickness" }))).toBeCloseTo((0.246 * 5) / 12, 12);
    // W chia hết cho B: không thêm dải do sai số dấu phẩy động.
    expect(formwork(rigidQuantities({ ...g3, carriagewayWidth: 7 }))).toBeCloseTo((0.24 * 3) / 7, 12);
    // 8,4/2,8 = 3,0000000000000004 trong dấu phẩy động: vẫn là 3 dải.
    expect(formwork(rigidQuantities({ ...g3, carriagewayWidth: 8.4, B: 2.8 }))).toBeCloseTo((0.24 * 4) / 8.4, 12);
    expect(formwork(rigidQuantities(without(g3, "carriagewayWidth")))).toBeCloseTo((0.24 * 2) / 3.5, 12);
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
    // Phạm vi quyết định U-15 chỉ nêu móng gia cố xi măng; móng BTN và BT nghèo chưa sinh dòng này.
    const asphalt: PavementInput = { ...g3, base: { type: "asphalt", hb: 0.1, Eb: 1800, muB: 0.35, asphaltInterlayer: false } };
    expect(rigidQuantities(asphalt).map((l) => l.work)).not.toContain("tack-coat");
    const lean: PavementInput = { ...g3, base: { type: "lean-concrete", hb: 0.18, Eb: 21000, muB: 0.2, fbr: 2.5, asphaltInterlayer: false } };
    expect(rigidQuantities(lean).map((l) => l.work)).not.toContain("tack-coat");
  });

  it("dòng người dùng nhập nối sau dòng của lõi; mã phải bắt đầu bằng user: và không trùng", () => {
    const geotextile: QuantityLine = { work: "user:geotextile", description: "Vải địa kỹ thuật", unit: "m2", quantity: 1, formula: "1 m²" };
    const lines = rigidQuantities(g3, { userLines: [geotextile] });
    expect(lines.at(-1)).toEqual(geotextile);
    expect(codeOf(() => rigidQuantities(g3, { userLines: [{ ...geotextile, work: "geotextile" }] }))).toBe("INVALID_INPUT");
    expect(codeOf(() => rigidQuantities(g3, { userLines: [geotextile, geotextile] }))).toBe("INVALID_INPUT");
  });
});
