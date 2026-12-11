import { CalcError, compareClose } from "@kiemtoan/pave-common";
import { describe, expect, it } from "vitest";
import {
  baseLoadStress,
  coefficient,
  concreteModulusFromTable,
  curlingFactor,
  curlingStressFactor,
  equivalentSubgrade,
  fatigueFactor,
  flexuralRigidity,
  interlayerStiffness,
  limitState,
  loadStress83,
  loadStress84,
  loadTccs39Data,
  maxThermalStress,
  rBetaOf,
  relativeStiffnessRadius,
  thermalExpansion,
  thermalFatigueFactor,
  trafficClassOf,
  twoLayerRadius,
  zetaOf
} from "../../src/index.js";

/*
 * Unit test từng công thức. Giá trị kỳ vọng tính tay (độ chính xác đầy đủ) trên số liệu Ví dụ B.1 / B.2,
 * đối chiếu ô tương ứng của bảng tính (spreadsheetCrossCheck trong G1, G2b).
 */
const data = loadTccs39Data();
const close = (actual: number, expected: number, rel = 1e-9): void => {
  expect(compareClose(actual, expected, { rel }).ok, `${actual} ≠ ${expected}`).toBe(true);
};

describe("materials", () => {
  it("Bảng 11: tra đúng cột, nội suy tuyến tính giữa cột (U-02)", () => {
    expect(concreteModulusFromTable(data, 4.5)).toEqual({ Ec: 29000, interpolated: false });
    expect(concreteModulusFromTable(data, 1.0)).toEqual({ Ec: 10000, interpolated: false });
    expect(concreteModulusFromTable(data, 5.5)).toEqual({ Ec: 33000, interpolated: false });
    expect(concreteModulusFromTable(data, 0.1 + 0.2 + 4.2)).toEqual({ Ec: 29000, interpolated: false }); // 4,5 có sai số dấu phẩy động
    const mid = concreteModulusFromTable(data, 4.75);
    close(mid.Ec, 30000);
    expect(mid.interpolated).toBe(true);
  });

  it("Bảng 11: f_r ngoài khoảng ném OUT_OF_RANGE (không chặn như bảng tính)", () => {
    for (const fr of [0.9, 5.6]) {
      expect(() => concreteModulusFromTable(data, fr)).toThrow(CalcError);
      try {
        concreteModulusFromTable(data, fr);
      } catch (e) {
        expect(e instanceof CalcError && e.code).toBe("OUT_OF_RANGE");
      }
    }
  });

  it("Bảng 10: α_c theo cốt liệu", () => {
    expect(thermalExpansion(data, "granite")).toBe(1e-5);
    expect(thermalExpansion(data, "gravel")).toBe(1.1e-5);
  });

  it("Bảng 1: ranh giới theo quy ước bảng tính (U-01)", () => {
    expect(trafficClassOf(data, 28000)).toBe("light");
    expect(trafficClassOf(data, 29999.99)).toBe("light");
    expect(trafficClassOf(data, 30000)).toBe("medium");
    expect(trafficClassOf(data, 1e6)).toBe("medium");
    expect(trafficClassOf(data, 1e6 + 1)).toBe("heavy");
    expect(trafficClassOf(data, 2e7)).toBe("heavy");
    expect(trafficClassOf(data, 2e7 + 1)).toBe("very-heavy");
    expect(trafficClassOf(data, 1e10)).toBe("very-heavy");
    expect(trafficClassOf(data, 1e10 + 1)).toBe("extreme");
    expect(() => trafficClassOf(data, 0)).toThrow(CalcError);
  });
});

describe("foundation – BT (12)–(15)", () => {
  it("một lớp CPĐD (B.1): h_x = 0,2; E_x = 300; α = 0,86 + 0,26·ln 0,2; E_t", () => {
    const f = equivalentSubgrade([{ h: 0.2, E: 300 }], 40);
    expect(f.noLayers).toBe(false);
    if (f.noLayers) return;
    close(f.hx, 0.2);
    close(f.Ex, 300);
    close(f.alpha, 0.86 + 0.26 * Math.log(0.2));
    close(f.Et, 97.37330634149009);
  });

  it("hai lớp (G3c): E_x = Σh²E / Σh²", () => {
    const f = equivalentSubgrade([{ h: 0.2, E: 300 }, { h: 0.15, E: 260 }], 40);
    if (f.noLayers) throw new Error("phải có lớp");
    close(f.hx, 0.35);
    close(f.Ex, 285.6);
    close(f.Et, 126.8295125058315);
  });

  it("h_x = 0 → E_t = E_0 (nhận định)", () => {
    expect(equivalentSubgrade([], 45)).toEqual({ noLayers: true, hx: 0, Et: 45 });
  });

  it("đầu vào không dương ném INVALID_INPUT", () => {
    expect(() => equivalentSubgrade([{ h: 0, E: 300 }], 40)).toThrow(CalcError);
    expect(() => equivalentSubgrade([], 0)).toThrow(CalcError);
  });
});

describe("model83 – BT (10), (11), (16)", () => {
  it("D_c = E_c·h_c³/[12(1−μ_c²)]", () => {
    close(flexuralRigidity(29000, 0.23, 0.15), 30.080392156862747);
  });
  it("r = 1,21·(D_c/E_t)^(1/3)", () => {
    close(relativeStiffnessRadius(30.080392156862747, 97.37330634149009), 0.8179621905160905);
  });
  it("σ_ps và σ_pm (P = 100, 150 kN)", () => {
    close(loadStress83(0.8179621905160905, 0.23, 100), 1.8313650560241295);
    close(loadStress83(0.8179621905160905, 0.23, 150), 2.681024030998148);
  });
  it("k_f = N_e^λ", () => {
    close(fatigueFactor(28000, 0.057), 1.7926190519272593);
    close(fatigueFactor(6349626.909776813, 0.065), 2.7680799747789693);
  });
});

describe("model84 – BT (25), (27), (28)", () => {
  // Ví dụ B.2 qua bảng tính (G2b)
  const Dc = 46.44978687127025;
  const Db = 0.902777777777778;
  const rg = 0.947155105080631;
  it("D_b, r_g", () => {
    close(flexuralRigidity(1300, 0.2, 0.2), Db);
    close(twoLayerRadius(Dc, Db, 98.72708251957174), rg);
  });
  it("σ_ps, σ_pm", () => {
    close(loadStress84(Dc, Db, rg, 0.26, 100), 1.5407608833880244);
    close(loadStress84(Dc, Db, rg, 0.26, 180), 2.677265236913993);
  });
  it("k_n, r_β, ζ", () => {
    const kn = interlayerStiffness(0.26, 31000, 0.2, 1300);
    close(kn, 3081.9822575711223);
    const rb = rBetaOf(Dc, Db, kn);
    close(rb, 0.1301960284306468);
    close(zetaOf(kn, rg, rb, Dc), 0.13874276120298926);
  });
  it("σ_bps (G3b, móng BT nghèo)", () => {
    close(baseLoadStress(36.534015345268536, 10.63125, 1.0168599287179885, 0.18, 100), 0.7526164770526791);
  });
});

describe("thermal – BT (21)–(24), (28)", () => {
  it("C_L theo BT (23) với t = L/(3r)", () => {
    const t = 4.5 / (3 * 0.8179621905160905);
    close(curlingFactor(t), 0.7581253024933614);
  });
  it("C_L theo BT (28) có 1/(1+ζ)", () => {
    close(curlingFactor(4.8 / (3 * 0.947155105080631), 0.13874276120298926), 0.6988342514436493);
  });
  it("B_L, σ_tmax", () => {
    const BL = curlingStressFactor(0.23, 0.7581253024933614);
    close(BL, 0.44718396614483547);
    close(maxThermalStress(1e-5, 0.23, 29000, 86, BL), 1.2825683333000029);
  });
  it("k_t lấy lớn hơn của hai bộ hệ số (Điều 8.3.7, errata E-B1-kt)", () => {
    const sets = coefficient(data, "ktRegression").sets;
    const r = thermalFatigueFactor(1.2825683333000029, 4.5, sets);
    close(r.kt, 0.35841702795317193);
    expect(r.clamped).toBe(false);
    const [first, second] = r.perSet;
    expect(first).toBeDefined();
    expect(second).toBeDefined();
    close(first ?? Number.NaN, 0.3572, 1e-3); // số in của B.1 (chỉ bộ thứ nhất)
    expect(r.kt).toBe(Math.max(first ?? 0, second ?? 0));
  });
  it("σ_tmax ≤ 0 → k_t = 0 (U-03)", () => {
    const sets = coefficient(data, "ktRegression").sets;
    expect(thermalFatigueFactor(-0.02, 5, sets)).toEqual({ kt: 0, perSet: [null, null], clamped: true });
    expect(thermalFatigueFactor(0, 5, sets).kt).toBe(0);
  });
  it("BT (24) âm → chặn 0 (U-03)", () => {
    const r = thermalFatigueFactor(0.6453, 5, coefficient(data, "ktRegression").sets);
    expect(r.kt).toBe(0);
    expect(r.clamped).toBe(true);
    expect(r.perSet.every((x) => x !== null && x < 0)).toBe(true);
  });
  it("thiếu bộ hệ số ném MISSING_DATA", () => {
    expect(() => thermalFatigueFactor(1, 5, [])).toThrow(CalcError);
  });
});

describe("checks – BT (6)–(8)", () => {
  it("γ_r·Σσ so với cường độ, tỷ lệ sử dụng", () => {
    const s = limitState(1.04, [3.282939890462687, 0.45969433016824024], 4.5);
    close(s.stress, 3.892339589456164);
    close(s.ratio, 0.8649643532124809);
    expect(s.verdict).toBe("pass");
    expect(limitState(1.1, [5], 5).verdict).toBe("fail");
    expect(limitState(1, [5], 5).verdict).toBe("pass");
    expect(limitState(1, [5 * (1 + 1e-12)], 5).verdict).toBe("pass"); // sai số máy khi tỷ lệ sát 1
    expect(limitState(1, [5 * (1 + 1e-6)], 5).verdict).toBe("fail");
  });
});
