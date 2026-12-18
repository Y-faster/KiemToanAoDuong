import { CalcError } from "@kiemtoan/pave-common";
import { describe, expect, it } from "vitest";
import { checkRigidPavement, designJoints, pavementInputSchema, rigidQuantities, sweepThickness, type PavementInput } from "../../src/index.js";
import { readGoldenFile } from "../helpers/golden.js";

const g3 = pavementInputSchema.parse(readGoldenFile("G3-sheet-current.json").input);
const g1 = pavementInputSchema.parse(readGoldenFile("G1-B1.json").input);

function codeOf(fn: () => unknown): string | undefined {
  try {
    fn();
  } catch (e) {
    return e instanceof CalcError ? e.code : "not-CalcError";
  }
  return undefined;
}

describe("checkRigidPavement – nhánh và biên", () => {
  it("móng hạt → mô hình 8.3, Db/kn/rBeta/zeta = 0, không ĐK3", () => {
    const v = checkRigidPavement(g1).values;
    expect(v.model).toBe("8.3");
    expect([v.Db, v.kn, v.rBeta, v.zeta]).toEqual([0, 0, 0, 0]);
    expect(v.dk3).toBe("not-required");
    expect(v.kfBase).toBeNull();
  });

  it("móng gia cố xi măng → mô hình 8.4", () => {
    expect(checkRigidPavement(g3).values.model).toBe("8.4");
  });

  it("móng nhựa (asphalt) đi nhánh 8.4, không ĐK3", () => {
    const input: PavementInput = { ...g3, base: { type: "asphalt", hb: 0.1, Eb: 1500, muB: 0.35, asphaltInterlayer: false } };
    const v = checkRigidPavement(input).values;
    expect(v.model).toBe("8.4");
    expect(v.dk3).toBe("not-required");
    expect(checkRigidPavement(input).warnings.find((w) => w.code === "ASPHALT-BASE-KN")?.engineeringJudgment).toBe(false);
  });

  // U-12 (kỹ sư chốt 14/12/2026): móng BTN luôn tính k_n theo BT (28), không dùng 3000 MPa/m.
  it("móng BTN: k_n = ½·(h_c/E_c + h_b/E_b)⁻¹, thông tin E_b ở 10–15 °C (Điều 9.2)", () => {
    const input: PavementInput = { ...g3, base: { type: "asphalt", hb: 0.1, Eb: 1800, muB: 0.25, asphaltInterlayer: false } };
    const res = checkRigidPavement(input);
    expect(res.values.kn).toBeCloseTo(0.5 / (0.24 / 31000 + 0.1 / 1800), 9);
    expect(res.trace.find((t) => t.symbol === "k_n")?.clause).toBe("BT (28)");
    const info = res.warnings.find((w) => w.code === "ASPHALT-BASE-KN");
    expect(info?.message).toContain("10–15 °C");
    expect(info?.clause).toContain("9.2");
  });

  it("móng BTN khai báo thêm lớp BTN cách ly → INVALID_INPUT (U-12)", () => {
    const bad: PavementInput = { ...g3, base: { type: "asphalt", hb: 0.1, Eb: 1800, muB: 0.25, asphaltInterlayer: false } };
    // Kiểu tĩnh đã chặn `true`; dữ liệu từ UI/JSON chưa qua kiểu tĩnh thì lõi vẫn phải chặn.
    Object.assign(bad.base, { asphaltInterlayer: true });
    expect(pavementInputSchema.safeParse(bad).success).toBe(false);
    expect(codeOf(() => checkRigidPavement(bad))).toBe("INVALID_INPUT");
    expect(codeOf(() => designJoints(bad))).toBe("INVALID_INPUT");
    expect(codeOf(() => rigidQuantities(bad))).toBe("INVALID_INPUT");
  });

  it("8.4 không có lớp dưới móng (h_x = 0) → E_t = E_0, có cảnh báo nhận định", () => {
    const res = checkRigidPavement({ ...g3, subbaseLayers: [] });
    expect(res.values.Et).toBe(g3.E0);
    expect(res.values.Ex).toBeNull();
    expect(res.warnings.find((w) => w.code === "HX-ZERO")?.engineeringJudgment).toBe(true);
  });

  it("E_c thí nghiệm thay Bảng 11 và ghi là kỹ sư chọn", () => {
    const res = checkRigidPavement({ ...g3, slab: { ...g3.slab, EcTest: 30500 } });
    expect(res.values.Ec).toBe(30500);
    expect(res.trace.find((t) => t.symbol === "E_c")?.basis).toBe("engineer-choice");
  });

  it("f_r nội suy Bảng 11 → cảnh báo U-02", () => {
    const res = checkRigidPavement({ ...g3, slab: { ...g3.slab, fr: 4.8 } });
    expect(res.warnings.some((w) => w.code === "U-02")).toBe(true);
  });

  it("σ_tmax < 0 (h_c = 0,35 m) → k_t = 0, cảnh báo U-03 và U-10, ĐK2 lấy max(σ_tmax, 0) (U-10 kỹ sư chốt)", () => {
    const res = checkRigidPavement({ ...g3, slab: { ...g3.slab, hc: 0.35 } });
    const v = res.values;
    expect(v.sigmaTmax).toBeLessThan(0);
    expect(v.kt).toBe(0);
    expect(v.dk2Stress).toBeCloseTo(g3.gammaR * v.sigmaPmax, 12);
    expect(res.trace.find((t) => t.symbol === "ĐK2")?.basis).toBe("engineering-judgment");
    expect(res.warnings.map((w) => w.code)).toEqual(expect.arrayContaining(["U-03", "U-10"]));
    expect(res.trace.find((t) => t.symbol === "k_t")?.basis).toBe("engineering-judgment");
  });

  it("N_e đúng ranh giới → cảnh báo U-01; không trùng thì không", () => {
    expect(checkRigidPavement({ ...g3, Ne: 1e6 }).warnings.some((w) => w.code === "U-01")).toBe(true);
    expect(checkRigidPavement(g3).warnings.some((w) => w.code === "U-01")).toBe(false);
  });

  it("đầu vào sai schema → INVALID_INPUT; f_r ngoài Bảng 11 → OUT_OF_RANGE", () => {
    expect(codeOf(() => checkRigidPavement({ ...g3, gammaR: -1 }))).toBe("INVALID_INPUT");
    expect(codeOf(() => checkRigidPavement({ ...g3, slab: { ...g3.slab, fr: 6 } }))).toBe("OUT_OF_RANGE");
  });

  it("ĐK không đạt thì strengthOk = fail", () => {
    expect(checkRigidPavement({ ...g3, slab: { ...g3.slab, hc: 0.2 } }).values.strengthOk).toBe("fail");
  });

  it("bảng truy vết không đổi ngoài ý muốn (snapshot G3)", () => {
    const res = checkRigidPavement(g3);
    expect(res.trace.every((t) => t.clause.length > 0 && t.formula.length > 0)).toBe(true);
    expect(res.trace.map((t) => [t.symbol, t.unit, t.formula, t.clause, t.basis])).toMatchSnapshot();
  });
});

describe("sweepThickness", () => {
  it("h_c,min là h_c nhỏ nhất mà mọi h_c lớn hơn đều đạt", () => {
    const s = sweepThickness(g3, [0.26, 0.22, 0.24, 0.23]);
    expect(s.rows.map((r) => r.hc)).toEqual([0.22, 0.23, 0.24, 0.26]);
    expect(s.hcMin).toBe(0.24);
  });
  it("không dòng nào đạt → null; danh sách rỗng → INVALID_INPUT", () => {
    const s = sweepThickness(g3, [0.18, 0.19]);
    expect(s.hcMin).toBeNull();
    expect(s.hDesignFromMin).toBeNull();
    expect(codeOf(() => sweepThickness(g3, []))).toBe("INVALID_INPUT");
  });
});
