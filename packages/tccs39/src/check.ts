import { CalcError, compareClose, type CalcWarning, type TraceEntry } from "@kiemtoan/pave-common";
import { limitState, type Verdict } from "./checks.js";
import { coefficient, loadTccs39Data, type Tccs39Data } from "./data.js";
import { equivalentSubgrade, type Layer } from "./foundation.js";
import { pavementInputSchema, type PavementInput } from "./input.js";
import { concreteModulusFromTable, thermalExpansion, trafficClassOf, type TrafficClass } from "./materials.js";
import { fatigueFactor, flexuralRigidity, loadStress83, relativeStiffnessRadius } from "./model83.js";
import {
  baseLoadStress,
  interlayerStiffness,
  loadStress84,
  rBetaOf,
  twoLayerRadius,
  zetaOf
} from "./model84.js";
import { curlingFactor, curlingStressFactor, maxThermalStress, thermalFatigueFactor } from "./thermal.js";
import { Recorder } from "./trace.js";

export type Model = "8.3" | "8.4";
export type Dk3Verdict = Verdict | "not-required";

/**
 * Đại lượng trung gian và kết quả. Khóa trùng khóa trong golden (CLAUDE.md).
 * Với mô hình 8.3, Db, kn, rBeta, zeta = 0 như bảng tính (không áp dụng).
 */
export type RigidValues = {
  model: Model;
  trafficClass: TrafficClass;
  Ec: number;
  alphaC: number;
  hx: number;
  Ex: number | null;
  alpha: number | null;
  Et: number;
  Dc: number;
  Db: number;
  r: number;
  kn: number;
  rBeta: number;
  zeta: number;
  kr: number;
  kc: number;
  kf: number;
  sigmaPs: number;
  sigmaPr: number;
  sigmaPm: number;
  sigmaPmax: number;
  t: number;
  CL: number;
  BL: number;
  sigmaTmax: number;
  kt: number;
  sigmaTr: number;
  dk1Stress: number;
  dk1: Verdict;
  dk1Ratio: number;
  dk2Stress: number;
  dk2: Verdict;
  dk2Ratio: number;
  kfBase: number | null;
  sigmaBps: number | null;
  dk3Stress: number | null;
  dk3: Dk3Verdict;
  dk3Ratio: number | null;
  strengthOk: Verdict;
  hDesign: number;
  /**
   * Chỉ khi đặt tấm trên mặt đường nhựa cũ (KB3): kết quả từng đoạn đồng nhất. Các giá trị khác của kết quả là của đoạn
   * bất lợi nhất (tỷ lệ sử dụng lớn nhất), không phải luôn là đoạn có E_t nhỏ nhất: E_t lớn làm tăng ứng suất nhiệt.
   */
  sections: SectionCheck[] | null;
  governingSection: string | null;
};

/** Các đại lượng phụ thuộc E_t của một đoạn đồng nhất. */
export type SectionCheck = { name: string } & Pick<
  RigidValues,
  "Et" | "r" | "sigmaPs" | "sigmaPr" | "sigmaPm" | "sigmaPmax" | "t" | "CL" | "BL" | "sigmaTmax" | "kt" | "sigmaTr" | "dk1Ratio" | "dk1" | "dk2Ratio" | "dk2" | "strengthOk"
>;

export interface PavementResult {
  values: RigidValues;
  trace: TraceEntry[];
  warnings: CalcWarning[];
}

/**
 * Kiểm toán cường độ kết cấu áo đường cứng theo TCCS 39:2022 (KB1 mô hình 8.3, KB2 mô hình 8.4).
 * Ném CalcError khi đầu vào sai schema, thiếu dữ liệu hoặc ngoài khoảng tiêu chuẩn.
 * Cấu tạo và khe nối (Bảng 2, 3, 5, 6; Điều 6) thuộc P2.
 */
export function checkRigidPavement(input: PavementInput, data: Tccs39Data = loadTccs39Data()): PavementResult {
  const parsed = pavementInputSchema.safeParse(input);
  if (!parsed.success) {
    throw new CalcError("INVALID_INPUT", "Đầu vào không đúng schema", { issues: parsed.error.issues });
  }
  const inp = parsed.data;
  if (inp.base.type !== "old-asphalt") return checkSection(inp, data, null);

  // KB3: kiểm toán riêng từng đoạn đồng nhất, lấy đoạn bất lợi nhất làm kết quả chung.
  const results: SectionRun[] = inp.base.sections.map((section) => ({ section, result: checkSection(inp, data, section) }));
  const worst = (r: PavementResult): number => Math.max(r.values.dk1Ratio, r.values.dk2Ratio);
  const governing = results.reduce((a, b) => (worst(b.result) > worst(a.result) ? b : a));
  const sections = results.map(({ section, result: { values: v } }): SectionCheck => ({
    name: section.name,
    Et: v.Et,
    r: v.r,
    sigmaPs: v.sigmaPs,
    sigmaPr: v.sigmaPr,
    sigmaPm: v.sigmaPm,
    sigmaPmax: v.sigmaPmax,
    t: v.t,
    CL: v.CL,
    BL: v.BL,
    sigmaTmax: v.sigmaTmax,
    kt: v.kt,
    sigmaTr: v.sigmaTr,
    dk1Ratio: v.dk1Ratio,
    dk1: v.dk1,
    dk2Ratio: v.dk2Ratio,
    dk2: v.dk2,
    strengthOk: v.strengthOk
  }));
  // Đoạn có tỷ lệ lớn nhất cũng là đoạn quyết định đạt hay không đạt, nên strengthOk của nó là kết luận chung.
  return {
    ...governing.result,
    values: { ...governing.result.values, sections, governingSection: governing.section.name },
    warnings: sectionWarnings(governing, results)
  };
}

interface SectionRun {
  section: { name: string; Et: number };
  result: PavementResult;
}

/** Cảnh báo của đoạn quyết định, thêm cảnh báo chỉ có ở đoạn khác (ví dụ σ_tmax âm ở đoạn yếu) kèm tên đoạn. */
function sectionWarnings(governing: SectionRun, results: readonly SectionRun[]): CalcWarning[] {
  const codes = new Set(governing.result.warnings.map((w) => w.code));
  const others = results.flatMap(({ section, result }) => result.warnings.filter((w) => !codes.has(w.code)).map((w) => ({ ...w, message: `${section.name}: ${w.message}` })));
  return [...governing.result.warnings, ...others];
}

/** Một lần kiểm toán; `measured` là đoạn có E_t từ đo võng (KB3), null khi E_t tính từ các lớp móng và nền. */
function checkSection(inp: PavementInput, data: Tccs39Data, measured: { name: string; Et: number } | null): PavementResult {
  const rec = new Recorder();
  const { slab, base } = inp;
  const hc = slab.hc;

  // --- Giao thông, vật liệu ---------------------------------------------------------------
  const trafficClass = rec.record("quy mô", trafficClassOf(data, inp.Ne), "-", "theo N_e", "Bảng 1");
  if (data.trafficClasses.records.some((c) => c.NeMax !== null && compareClose(inp.Ne, c.NeMax, { rel: 1e-9 }).ok)) {
    rec.warn({
      code: "U-01",
      message: "N_e trùng ranh giới quy mô của Bảng 1; xếp cấp theo quy ước của bảng tính (Nhẹ mở trên, các cấp khác khép trên).",
      clause: "Bảng 1",
      engineeringJudgment: true
    });
  }
  const model: Model = base.type === "granular" || base.type === "old-asphalt" ? "8.3" : "8.4";
  if (base.type === "asphalt") {
    rec.warn({
      code: "ASPHALT-BASE-KN",
      message: "Thông tin: móng trên bằng BTN tính k_n theo BT (28) với E_b nhập; E_b của móng BTN lấy ở 10–15 °C (Điều 9.2). Không dùng k_n = 3000 MPa/m của lớp BTN cách ly (U-12, kỹ sư chốt 14/12/2026).",
      clause: "Điều 8.4.5, 9.2",
      engineeringJudgment: false
    });
  }
  rec.record("mô hình", model, "-", base.type === "old-asphalt" ? "tấm đặt trên mặt đường nhựa cũ: tấm 1 lớp" : model === "8.3" ? "móng hạt: tấm 1 lớp" : "móng có chất liên kết: 2 lớp tách rời", base.type === "old-asphalt" ? "Điều 8.3.4" : "Điều 8.2.1");

  let Ec: number;
  if (slab.EcTest !== null) {
    Ec = rec.record("E_c", slab.EcTest, "MPa", "E_c thí nghiệm", "Điều 9.5", "engineer-choice");
  } else {
    const t11 = concreteModulusFromTable(data, slab.fr);
    Ec = rec.record("E_c", t11.Ec, "MPa", t11.interpolated ? "nội suy tuyến tính Bảng 11" : "tra Bảng 11", "Bảng 11", t11.interpolated ? "engineering-judgment" : "standard");
    if (t11.interpolated) {
      rec.warn({ code: "U-02", message: "E_c nội suy tuyến tính theo f_r giữa các cột Bảng 11 (tiêu chuẩn không quy định nội suy).", clause: "Bảng 11", engineeringJudgment: true });
    }
  }
  const alphaC =
    slab.alphaCOverride !== undefined
      ? rec.record("α_c", slab.alphaCOverride, "1/°C", "ghi đè có nguồn", "Bảng 10", "engineer-choice")
      : rec.record("α_c", thermalExpansion(data, slab.aggregate), "1/°C", `tra theo cốt liệu ${slab.aggregate}`, "Bảng 10");

  const Ps = inp.Ps ?? coefficient(data, "Ps").value;
  rec.record("P_s", Ps, "kN", "trục tiêu chuẩn", "Điều 8.2.6", inp.Ps === undefined ? "standard" : "engineer-choice");
  rec.record("P_m", inp.Pm, "kN", "trục nặng nhất", "Điều 8.2.7", "engineer-choice");

  // --- Nền tương đương --------------------------------------------------------------------
  // 8.3: lớp hạt gồm móng trên hạt + các lớp dưới; 8.4: chỉ các lớp dưới móng trên (Điều 8.4.1).
  const layers: Layer[] =
    base.type === "granular" ? [{ h: base.hb, E: base.Eb }, ...inp.subbaseLayers] : [...inp.subbaseLayers];
  const fnd = measured === null ? equivalentSubgrade(layers, subgradeModulus(inp)) : null;
  if (fnd !== null) rec.record("h_x", fnd.hx, "m", "h_x = Σh_i", "BT (15)");
  let Et: number;
  if (measured !== null) {
    // E_t đo được đã gồm mọi lớp cũ và nền đất: không tính BT (12)–(15).
    Et = rec.record("E_t", measured.Et, "MPa", `${measured.name}: từ độ võng đại diện của mặt đường nhựa cũ`, "Điều 8.3.4, BT (17)–(19)");
  } else if (fnd === null || fnd.noLayers) {
    Et = rec.record("E_t", subgradeModulus(inp), "MPa", "h_x = 0 → E_t = E_0", "BT (12)", "engineering-judgment");
    rec.warn({ code: "HX-ZERO", message: "Không có lớp hạt (h_x = 0): lấy E_t = E_0 vì BT (14) không xác định khi h_x = 0.", clause: "BT (12), (14)", engineeringJudgment: true });
  } else {
    rec.record("E_x", fnd.Ex, "MPa", "E_x = Σh_i²E_i / Σh_i²", "BT (13)");
    rec.record("α", fnd.alpha, "-", "α = 0,86 + 0,26·ln h_x", "BT (14)");
    Et = rec.record("E_t", fnd.Et, "MPa", "E_t = (E_x/E_0)^α·E_0", "BT (12)");
  }

  // --- Ứng suất do tải trọng --------------------------------------------------------------
  const Dc = rec.record("D_c", flexuralRigidity(Ec, hc, slab.muC), "MN.m", "D_c = E_c·h_c³/[12(1−μ_c²)]", "BT (11)");
  const kr = rec.record("k_r", coefficient(data, "kr").cases[inp.shoulder], "-", `lề ${inp.shoulder}`, "Điều 8.3.1");
  const kc = rec.record("k_c", coefficient(data, "kc").cases[inp.roadClass], "-", `cấp đường ${inp.roadClass}`, "Điều 8.3.1");
  const lambda = coefficient(data, "lambda").cases;
  const kf = rec.record("k_f", fatigueFactor(inp.Ne, lambda.slab), "-", `k_f = N_e^${lambda.slab}`, "BT (16)");

  let Db = 0;
  let r: number;
  let sigmaPs: number;
  let sigmaPm: number;
  let kn = 0;
  let rBeta = 0;
  let zeta = 0;
  if (base.type === "granular" || base.type === "old-asphalt") {
    r = rec.record("r", relativeStiffnessRadius(Dc, Et), "m", "r = 1,21·(D_c/E_t)^(1/3)", "BT (11)");
    sigmaPs = rec.record("σ_ps", loadStress83(r, hc, Ps), "MPa", "σ_ps = 1,47·10⁻³·r^0,70·h_c⁻²·P_s^0,94", "BT (11)");
    sigmaPm = rec.record("σ_pm", loadStress83(r, hc, inp.Pm), "MPa", "BT (11) với P_s = P_m", "Điều 8.3.5");
  } else {
    Db = rec.record("D_b", flexuralRigidity(base.Eb, base.hb, base.muB), "MN.m", "D_b = E_b·h_b³/[12(1−μ_b²)]", "BT (25)");
    r = rec.record("r_g", twoLayerRadius(Dc, Db, Et), "m", "r_g = 1,21·[(D_c+D_b)/E_t]^(1/3)", "BT (25)");
    sigmaPs = rec.record("σ_ps", loadStress84(Dc, Db, r, hc, Ps), "MPa", "σ_ps = 1,45·10⁻³/(1+D_b/D_c)·r_g^0,65·h_c⁻²·P_s^0,94", "BT (25)");
    sigmaPm = rec.record("σ_pm", loadStress84(Dc, Db, r, hc, inp.Pm), "MPa", "BT (25) với P_s = P_m", "Điều 8.4.3");
    // U-12 (kỹ sư chốt 14/12/2026): móng BTN luôn tính BT (28); schema không cho móng BTN khai báo thêm lớp BTN cách ly.
    kn = base.asphaltInterlayer
      ? rec.record("k_n", coefficient(data, "knWithAsphaltInterlayer").value, "MPa/m", "có lớp BTN cách ly", "Điều 8.4.5")
      : rec.record("k_n", interlayerStiffness(hc, Ec, base.hb, base.Eb), "MPa/m", "k_n = ½·(h_c/E_c + h_b/E_b)⁻¹", "BT (28)");
    rBeta = rec.record("r_β", rBetaOf(Dc, Db, kn), "m", "r_β = [D_c·D_b/((D_c+D_b)·k_n)]^(1/4)", "BT (28)");
    zeta = rec.record("ζ", zetaOf(kn, r, rBeta, Dc), "-", "ζ = −[(k_n·r_g⁴−D_c)·r_β³]/[(k_n·r_β⁴−D_c)·r_g³]", "BT (28)");
  }
  const sigmaPr = rec.record("σ_pr", kr * kf * kc * sigmaPs, "MPa", "σ_pr = k_r·k_f·k_c·σ_ps", "BT (10)");
  const sigmaPmax = rec.record("σ_pmax", kr * kc * sigmaPm, "MPa", "σ_pmax = k_r·k_c·σ_pm", "BT (20)");

  // --- Ứng suất nhiệt ---------------------------------------------------------------------
  const t = rec.record("t", inp.L / (3 * r), "-", "t = L/(3r)", model === "8.3" ? "BT (23)" : "BT (28)");
  const CL = rec.record("C_L", curlingFactor(t, zeta), "-", model === "8.3" ? "C_L theo BT (23)" : "C_L theo BT (28), có 1/(1+ζ)", model === "8.3" ? "BT (23)" : "BT (28)");
  const BL = rec.record("B_L", curlingStressFactor(hc, CL), "-", "B_L = 1,77·e^(−4,48h_c)·C_L − 0,131·(1−C_L)", "BT (23)");
  const sigmaTmax = rec.record("σ_tmax", maxThermalStress(alphaC, hc, Ec, inp.Tg, BL), "MPa", "σ_tmax = α_c·h_c·E_c·T_g/2·B_L", "BT (22)");
  const ktr = thermalFatigueFactor(sigmaTmax, slab.fr, coefficient(data, "ktRegression").sets);
  const kt = rec.record("k_t", ktr.kt, "-", ktr.clamped ? "k_t = 0 (σ_tmax ≤ 0 hoặc BT (24) âm)" : "BT (24), lấy lớn hơn của hai bộ hệ số", "BT (24), Điều 8.3.7", ktr.clamped ? "engineering-judgment" : "standard");
  if (ktr.clamped) {
    rec.warn({ code: "U-03", message: "k_t đặt bằng 0 vì σ_tmax ≤ 0 hoặc BT (24) cho giá trị âm (quy tắc của bảng tính, tiêu chuẩn không quy định).", clause: "BT (24)", engineeringJudgment: true });
  }
  const sigmaTr = rec.record("σ_tr", kt * sigmaTmax, "MPa", "σ_tr = k_t·σ_tmax", "BT (21)");

  // --- Điều kiện giới hạn -----------------------------------------------------------------
  const dk1 = limitState(inp.gammaR, [sigmaPr, sigmaTr], slab.fr);
  rec.record("ĐK1", dk1.stress, "MPa", "γ_r·(σ_pr + σ_tr) ≤ f_r", "BT (6)");
  // U-10 (kỹ sư chốt 10/12/2026): σ_tmax âm không được làm giảm ĐK2 → dùng max(σ_tmax, 0). Khác bảng tính.
  const sigmaTmaxDk2 = Math.max(sigmaTmax, 0);
  const dk2 = limitState(inp.gammaR, [sigmaPmax, sigmaTmaxDk2], slab.fr);
  rec.record("ĐK2", dk2.stress, "MPa", sigmaTmax < 0 ? "γ_r·(σ_pmax + max(σ_tmax, 0)) ≤ f_r" : "γ_r·(σ_pmax + σ_tmax) ≤ f_r", "BT (7)", sigmaTmax < 0 ? "engineering-judgment" : "standard");
  if (sigmaTmax < 0) {
    rec.warn({ code: "U-10", message: "σ_tmax < 0 (sai số của hồi quy BT 23 khi tấm ngắn so với r); ĐK2 lấy σ_tmax = 0, không để ứng suất nhiệt âm làm giảm ĐK2 (kỹ sư chốt, khác bảng tính).", clause: "BT (7), (22), (23)", engineeringJudgment: true });
  }

  let kfBase: number | null = null;
  let sigmaBps: number | null = null;
  let dk3Stress: number | null = null;
  let dk3Ratio: number | null = null;
  let dk3: Dk3Verdict = "not-required";
  if (base.type === "lean-concrete") {
    kfBase = rec.record("k_f,b", fatigueFactor(inp.Ne, lambda["lean-concrete-base"]), "-", `k_f = N_e^${lambda["lean-concrete-base"]}`, "BT (16)");
    sigmaBps = rec.record("σ_bps", baseLoadStress(Dc, Db, r, base.hb, Ps), "MPa", "σ_bps = 1,41·10⁻³/(1+D_c/D_b)·r_g^0,68·h_b⁻²·P_s^0,94", "BT (27)");
    const s3 = limitState(inp.gammaR, [kfBase * kc * sigmaBps], base.fbr);
    rec.record("ĐK3", s3.stress, "MPa", "γ_r·k_f·k_c·σ_bps ≤ f_br", "BT (26), (8)");
    dk3Stress = s3.stress;
    dk3Ratio = s3.ratio;
    dk3 = s3.verdict;
  }
  const strengthOk: Verdict = dk1.verdict === "pass" && dk2.verdict === "pass" && dk3 !== "fail" ? "pass" : "fail";
  const hDesign = rec.record("h_tk", hc + coefficient(data, "abrasionAllowance").value, "m", "h_c + dự phòng mài mòn", "Điều 4.1.2 (đánh số trong bản in; các điều khác dẫn là 4.2.2)");

  return {
    values: {
      model,
      trafficClass,
      Ec,
      alphaC,
      hx: fnd?.hx ?? 0,
      Ex: fnd === null || fnd.noLayers ? null : fnd.Ex,
      alpha: fnd === null || fnd.noLayers ? null : fnd.alpha,
      Et,
      Dc,
      Db,
      r,
      kn,
      rBeta,
      zeta,
      kr,
      kc,
      kf,
      sigmaPs,
      sigmaPr,
      sigmaPm,
      sigmaPmax,
      t,
      CL,
      BL,
      sigmaTmax,
      kt,
      sigmaTr,
      dk1Stress: dk1.stress,
      dk1: dk1.verdict,
      dk1Ratio: dk1.ratio,
      dk2Stress: dk2.stress,
      dk2: dk2.verdict,
      dk2Ratio: dk2.ratio,
      kfBase,
      sigmaBps,
      dk3Stress,
      dk3,
      dk3Ratio,
      strengthOk,
      hDesign,
      sections: null,
      governingSection: null
    },
    trace: rec.trace,
    warnings: rec.warnings
  };
}

function subgradeModulus(inp: PavementInput): number {
  if (inp.E0 === null) throw new CalcError("INVALID_INPUT", "Thiếu E_0");
  return inp.E0;
}
