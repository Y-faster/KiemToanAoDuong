import { CalcError, compareClose, type CalcWarning, type TraceEntry } from "@kiemtoan/pave-common";
import { z } from "zod";
import { coefficient, loadTccs39Data, type Tccs39Data } from "./data.js";
import { hasInterlayer, pavementInputSchema, type PavementInput } from "./input.js";
import { trafficClassOf, type TrafficClass } from "./materials.js";
import { Recorder } from "./trace.js";

/*
 * Kiểm tra cấu tạo và phạm vi áp dụng (Điều 4, 5, 8.2; Bảng 2, 3, 9, A.2), bám Mục VII bảng tính
 * (Kiem Toan Ao Duong Cung D107:D124). Mỗi kiểm tra trả trạng thái có tên; chuỗi hiển thị do UI dựng.
 */

/** Trạng thái một kiểm tra cấu tạo. warning = ngoài khoảng tham khảo/sơ bộ, không chặn (U-07). */
export type CheckStatus = "pass" | "fail" | "warning" | "not-required" | "not-evaluated";
type BaseType = Exclude<PavementInput["base"]["type"], "old-asphalt">;

/** Số liệu giao thông cần cho kiểm tra cấu tạo (từ module traffic hoặc nhập). */
export const constructiveTrafficSchema = z.strictObject({
  /** Thời hạn phục vụ t (năm). */
  designLife: z.number().positive(),
  /** Hệ số phân bố ngang η đã dùng tính N_e. */
  eta: z.number().positive().max(1),
  /** Trục đơn nặng nhất của phổ trục đang dùng (kN) – `TrafficValues.maxAxleLoad`. */
  maxAxleLoad: z.number().positive()
});
export type ConstructiveTraffic = z.infer<typeof constructiveTrafficSchema>;

export interface Range {
  min: number;
  max: number;
}

/** Khóa trùng `expectedConstructive` trong golden. Chiều dày theo m (Bảng 2 ghi cm, quy đổi khi tra). */
export type ConstructiveValues = {
  trafficClass: TrafficClass;
  gammaRRange: Range;
  gammaRCheck: CheckStatus;
  frMin: number;
  frCheck: CheckStatus;
  baseRequired: BaseType[];
  baseCheck: CheckStatus;
  /** f_br tối thiểu của móng BT nghèo, BTĐL theo Bảng 3 (MPa); null = Bảng 3 không quy định cho quy mô, loại móng này. */
  fbrMin: number | null;
  fbrCheck: CheckStatus;
  subbaseCheck: CheckStatus;
  /** Chiều dày từng lớp móng dưới theo Điều 5.2.6 (U-08) – chỉ xét lớp có khai báo `material`. */
  subbaseThicknessCheck: CheckStatus;
  shoulderCheck: CheckStatus;
  /** Bảng 2 (m); null = tiêu chuẩn không quy định; max null = "≥ min". */
  hcReference: { min: number; max: number | null } | null;
  /** h_c so với trị số nhỏ của Bảng 2 (tham khảo, Điều 5.1.4): mỏng hơn → warning; không tính vào warningCount của bảng tính. */
  hcReferenceCheck: CheckStatus;
  designLifeCheck: CheckStatus;
  etaCheck: CheckStatus;
  PmCheck: CheckStatus;
  interlayerCheck: CheckStatus;
  hbCheck: CheckStatus;
  LCheck: CheckStatus;
  BCheck: CheckStatus;
  LBCheck: CheckStatus;
  /** Số kiểm tra không đạt / cảnh báo (bảng tính D124 đếm như vậy). */
  failCount: number;
  warningCount: number;
  constructiveOk: "pass" | "fail";
};

export interface ConstructiveResult {
  values: ConstructiveValues;
  trace: TraceEntry[];
  warnings: CalcWarning[];
}

const CHECK_KEYS = [
  "gammaRCheck",
  "frCheck",
  "baseCheck",
  "fbrCheck",
  "subbaseCheck",
  "subbaseThicknessCheck",
  "shoulderCheck",
  "designLifeCheck",
  "etaCheck",
  "PmCheck",
  "interlayerCheck",
  "hbCheck",
  "LCheck",
  "BCheck",
  "LBCheck"
] as const;

const EDGE = { rel: 1e-9 };
/** min ≤ x ≤ max, coi x đúng bằng biên là trong khoảng (so sánh số thực bằng compareClose). */
export function inRange(x: number, min: number, max: number): boolean {
  return (x >= min || compareClose(x, min, EDGE).ok) && (x <= max || compareClose(x, max, EDGE).ok);
}
const atLeast = (x: number, min: number): boolean => x >= min || compareClose(x, min, EDGE).ok;

/**
 * Kiểm tra cấu tạo của một phương án (Mục VII bảng tính, thêm kiểm tra chiều dày móng dưới U-08).
 * Không thay thế kiểm toán cường độ: kết cấu chỉ được chấp nhận khi đạt cả hai.
 */
export function checkConstructive(
  input: PavementInput,
  traffic: ConstructiveTraffic,
  data: Tccs39Data = loadTccs39Data()
): ConstructiveResult {
  const parsed = pavementInputSchema.safeParse(input);
  if (!parsed.success) throw new CalcError("INVALID_INPUT", "Đầu vào không đúng schema", { issues: parsed.error.issues });
  const tr = constructiveTrafficSchema.safeParse(traffic);
  if (!tr.success) throw new CalcError("INVALID_INPUT", "Số liệu giao thông cho kiểm tra cấu tạo sai schema", { issues: tr.error.issues });
  const inp = parsed.data;
  const ctx = tr.data;
  const rec = new Recorder();
  const { roadClass, base } = inp;
  const trafficClass = rec.record("quy mô", trafficClassOf(data, inp.Ne), "-", "theo N_e", "Bảng 1");

  // γ_r và thời hạn phục vụ – Bảng 9.
  const rel = data.reliability.records.find((r) => r.roadClasses.includes(roadClass));
  if (rel === undefined) throw new CalcError("MISSING_DATA", "Bảng 9 thiếu cấp đường", { roadClass, clause: "Bảng 9" });
  const gammaRRange = { min: rel.gammaR.min, max: rel.gammaR.max };
  const gammaRCheck = rec.record("CK γ_r", pf(inRange(inp.gammaR, gammaRRange.min, gammaRRange.max)), "-", `${gammaRRange.min} ≤ γ_r ≤ ${gammaRRange.max}`, "Điều 8.2.4, Bảng 9");
  const designLifeCheck = rec.record("CK t", pf(atLeast(ctx.designLife, rel.designLifeYears.min)), "-", `t ≥ ${rel.designLifeYears.min} năm`, "Bảng 9");

  // f_r tối thiểu – Điều 8.2.3 (thứ tự trường hợp theo data, giống bảng tính D109).
  // U-14 (kỹ sư chốt 12/12/2026): "có xe nặng với trục đơn > 100 kN" xét trục đơn nặng nhất của cả P_m và phổ trục,
  // tức max(P_m, trục nặng nhất phổ trục). Khác bảng tính D109 (chỉ xét P_m) khi P_m nhập thấp hơn phổ trục.
  const heaviestSingleAxle = Math.max(inp.Pm, ctx.maxAxleLoad);
  const frMin = rec.record("f_r,min", frMinOf(data, roadClass, trafficClass, heaviestSingleAxle), "MPa", "theo cấp đường, quy mô, max(P_m, trục nặng nhất phổ trục)", "Điều 8.2.3");
  const frMinBySheet = frMinOf(data, roadClass, trafficClass, inp.Pm);
  if (!compareClose(frMinBySheet, frMin, EDGE).ok) {
    rec.warn({
      code: "U-14",
      message: `f_r,min = ${frMin} MPa vì phổ trục có trục ${ctx.maxAxleLoad} kN > P_m (Điều 8.2.3, kỹ sư chốt 12/12/2026); bảng tính D109 chỉ xét P_m nên cho ${frMinBySheet} MPa.`,
      clause: "Điều 8.2.3",
      engineeringJudgment: true
    });
  }
  const frCheck = rec.record("CK f_r", pf(atLeast(inp.slab.fr, frMin)), "-", "f_r ≥ f_r,min", "Điều 8.2.3");

  // Loại móng trên – Bảng 3, Điều 5.2.1. U-13 (kỹ sư chốt 12/12/2026): Bảng 3 là loại "nên dùng"; loại xếp hạng
  // cao hơn vẫn đạt (gắn cờ nhận định). Điều 5.2.1 chỉ cấm CPĐD cho quy mô từ trung bình trở lên (CPĐD hạng thấp nhất).
  const baseRule = data.baseRequirements.records.find((r) => r.trafficClasses.includes(trafficClass));
  if (baseRule === undefined) throw new CalcError("MISSING_DATA", "Bảng 3 thiếu quy mô", { trafficClass, clause: "Bảng 3" });
  const baseRequired = [...baseRule.allowedBaseTypes];
  const rank = data.baseRequirements.baseTypeRank.value;
  // KB3: Bảng 3, Điều 5.2 quy định móng làm mới, không nói về mặt đường nhựa cũ; không kết luận, kỹ sư xác nhận.
  const old = base.type === "old-asphalt";
  const listed = base.type !== "old-asphalt" && baseRequired.includes(base.type);
  const better = base.type !== "old-asphalt" && !listed && rank[base.type] >= Math.max(...baseRequired.map((b) => rank[b]));
  if (old) {
    rec.warn({ code: "OLD-BASE", message: "Bảng 3 và Điều 5.2 quy định móng làm mới, không có yêu cầu cho mặt đường nhựa cũ dùng làm móng: loại móng, chiều dày móng, móng dưới không được kết luận, kỹ sư xác nhận theo kết quả khảo sát.", clause: "Bảng 3, Điều 5.2, 8.3.4", engineeringJudgment: true });
  }
  const baseCheck = rec.record("CK móng trên", old ? "not-evaluated" : pf(listed || better), "-", `móng ${base.type}; Bảng 3 cho quy mô ${trafficClass}: ${baseRequired.join(", ")}`, "Bảng 3, Điều 5.2.1", better ? "engineering-judgment" : "standard");
  if (better) {
    rec.warn({ code: "U-13", message: `Móng trên ${base.type} không có trong Bảng 3 cho quy mô ${trafficClass} nhưng được xếp loại tốt hơn loại yêu cầu nên coi là đạt (nhận định của bảng tính D112, kỹ sư chốt 12/12/2026).`, clause: "Bảng 3", engineeringJudgment: true });
  }

  // f_br tối thiểu của móng BT nghèo, BTĐL – Bảng 3, Điều 8.2.3 (U-16, kỹ sư chốt 27/12/2026: thiếu là không đạt).
  const lean = base.type === "lean-concrete" ? base : null;
  const fbrMin = lean === null ? null : (baseRule.requirements.fbrMinMPa ?? null);
  const fbrCheck = rec.record(
    "CK f_br",
    lean !== null && fbrMin !== null ? pf(atLeast(lean.fbr, fbrMin)) : "not-required",
    "-",
    fbrMin === null ? "chỉ xét móng bê tông nghèo, BT đầm lăn với quy mô rất nặng, cực nặng" : `f_br ≥ ${fbrMin} MPa`,
    "Bảng 3, Điều 8.2.3"
  );

  // Móng dưới – Điều 5.2.5, 5.2.6.
  const sb = data.baseRequirements.subbase;
  const subbaseRequired = sb.requiredForTrafficClasses.includes(trafficClass);
  const subbaseCheck = rec.record("CK móng dưới", old ? "not-evaluated" : subbaseRequired ? pf(inp.subbaseLayers.length > 0) : "not-required", "-", "quy mô nặng trở lên phải có móng dưới", sb.source);
  const subbaseThicknessCheck = rec.record("CK h móng dưới", subbaseThickness(data, inp.subbaseLayers), "-", "CPĐD 180–240 mm; CPĐD gia cố XM 150–200 mm", "Điều 5.2.6");
  if (inp.subbaseLayers.some((l) => l.material === undefined)) {
    rec.warn({ code: "U-08", message: "Lớp móng dưới chưa khai báo vật liệu nên chưa kiểm tra chiều dày theo Điều 5.2.6 (bảng tính cũng chưa kiểm tra).", clause: "Điều 5.2.6" });
  }

  // Lề gia cố – Điều 5.4.1, 8.3.1.
  const sh = coefficient(data, "shoulderSameStructure");
  const shoulderRequired = sh.roadClasses.includes(roadClass) || sh.trafficClasses.includes(trafficClass);
  const shoulderCheck = rec.record("CK lề", shoulderRequired ? pf(inp.shoulder === sh.requiredKr) : "not-required", "-", "lề cùng kết cấu phần xe chạy (k_r = 0,87)", sh.source);

  // Chiều dày tấm tham khảo – Bảng 2 (cm → m).
  const hcReference = slabReference(data, roadClass, trafficClass);
  rec.record("h_c tham khảo", hcReference === null ? "không quy định" : `${hcReference.min}–${hcReference.max ?? "∞"} m`, "m", "tra Bảng 2", "Bảng 2, Điều 5.1.4");
  const hcReferenceCheck: CheckStatus = hcReference === null ? "not-required" : pw(atLeast(inp.slab.hc, hcReference.min));
  if (hcReference !== null && hcReferenceCheck === "warning") {
    rec.warn({ code: "HC-TABLE2", message: `h_c = ${inp.slab.hc} m mỏng hơn trị số tham khảo nhỏ nhất ${hcReference.min} m của Bảng 2 cho cấp đường và quy mô này. Bảng 2 chỉ để tham khảo, h_c chính thức theo kiểm toán (Điều 5.1.4).`, clause: "Bảng 2, Điều 5.1.4" });
  }

  // η – Bảng A.2 (ngoài khoảng: cảnh báo, U-07).
  const etaCheck = rec.record("CK η", etaStatus(data, roadClass, inp.carriagewayWidth, ctx.eta), "-", "η trong khoảng Bảng A.2", "Bảng A.2", "engineering-judgment");
  if (etaCheck === "not-evaluated") {
    rec.warn({ code: "ETA-WIDTH", message: "Thiếu bề rộng phần xe chạy nên chưa kiểm tra η theo Bảng A.2.", clause: "Bảng A.2" });
  }

  // P_m – Điều 8.2.7, A.5.
  const PmCheck = rec.record("CK P_m", pf(atLeast(inp.Pm, ctx.maxAxleLoad)), "-", `P_m ≥ trục nặng nhất của phổ trục (${ctx.maxAxleLoad} kN)`, "Điều 8.2.7, A.5");

  // Lớp BTN cách ly trên móng BT nghèo / BTĐL – Điều 5.2.4 (loại móng nào phải có lớp này lấy từ data).
  const il = data.baseRequirements.baseSurfaceLayers.find((r) => r.baseType === base.type && r.work === "asphalt-interlayer");
  const ilMin = il?.options[0]?.minThicknessM;
  if (il !== undefined && ilMin === undefined) throw new CalcError("MISSING_DATA", "Điều 5.2.4: lớp BTN cách ly thiếu chiều dày tối thiểu", { baseType: base.type });
  const ilMinMm = (ilMin ?? 0) * 1000;
  const interlayerCheck = rec.record(
    "CK BTN cách ly",
    il !== undefined ? pf(hasInterlayer(base)) : "not-required",
    "-",
    il === undefined ? `móng ${base.type}: Điều 5.2.4 không bắt buộc lớp BTN cách ly` : `lớp BTN cách ly ≥ ${ilMinMm} mm`,
    il?.source ?? "Điều 5.2.4"
  );

  // Chiều dày móng trên – Điều 5.2.2 (sơ bộ → cảnh báo).
  const hbRange = data.baseRequirements.baseThicknessRangesM.find((r) => r.baseType === base.type);
  let hbCheck: CheckStatus;
  if (base.type === "old-asphalt") {
    hbCheck = rec.record("CK h_b", "not-evaluated", "-", "mặt đường nhựa cũ: Điều 5.2.2 không quy định", "Điều 5.2.2");
  } else {
    if (hbRange === undefined) throw new CalcError("MISSING_DATA", "Điều 5.2.2 thiếu loại móng", { baseType: base.type });
    hbCheck = rec.record("CK h_b", pw(inRange(base.hb, hbRange.min, hbRange.max)), "-", `${hbRange.min} ≤ h_b ≤ ${hbRange.max} m`, hbRange.source);
  }

  // Kích thước tấm – Điều 5.1.1 (cảnh báo).
  const len = coefficient(data, "slabLength");
  const south = coefficient(data, "Tg").cases.south;
  const isSouth = atLeast(inp.Tg, south);
  const Lmax = isSouth ? len.southMax : len.max;
  const LCheck = rec.record("CK L", pw(inRange(inp.L, len.min, Lmax)), "-", `${len.min} ≤ L ≤ ${Lmax} m${isSouth ? " (T_g miền Nam)" : ""}`, len.source, isSouth ? "engineering-judgment" : "standard");
  const wid = coefficient(data, "slabWidth");
  const BCheck = rec.record("CK B", pw(inRange(inp.B, wid.min, wid.max)), "-", `${wid.min} ≤ B ≤ ${wid.max} m`, wid.source);
  const ratioMax = coefficient(data, "slabLengthWidthRatioMax").value;
  const LBCheck = rec.record("CK L/B", pw(inRange(inp.L / inp.B, 0, ratioMax)), "-", `L/B = ${inp.L / inp.B} ≤ ${ratioMax}`, "Điều 5.1.1");

  const checks: Record<(typeof CHECK_KEYS)[number], CheckStatus> = {
    gammaRCheck,
    frCheck,
    baseCheck,
    fbrCheck,
    subbaseCheck,
    subbaseThicknessCheck,
    shoulderCheck,
    designLifeCheck,
    etaCheck,
    PmCheck,
    interlayerCheck,
    hbCheck,
    LCheck,
    BCheck,
    LBCheck
  };
  const statuses = CHECK_KEYS.map((k) => checks[k]);
  const failCount = statuses.filter((s) => s === "fail").length;
  const warningCount = statuses.filter((s) => s === "warning").length;
  const constructiveOk = rec.record("KL cấu tạo", failCount === 0 ? "pass" : "fail", "-", `${failCount} không đạt, ${warningCount} cảnh báo`, "Mục VII bảng tính");

  return {
    values: {
      trafficClass,
      gammaRRange,
      frMin,
      baseRequired,
      fbrMin,
      hcReference,
      hcReferenceCheck,
      ...checks,
      failCount,
      warningCount,
      constructiveOk
    },
    trace: rec.trace,
    warnings: rec.warnings
  };
}

const pf = (ok: boolean): CheckStatus => (ok ? "pass" : "fail");
const pw = (ok: boolean): CheckStatus => (ok ? "pass" : "warning");

/**
 * f_r,min – Điều 8.2.3: lấy trường hợp đầu tiên thỏa theo thứ tự trong data.
 * `heaviestSingleAxle` (kN): trục đơn nặng nhất dùng xét "không có trục đơn > 100 kN" (bảng tính dùng P_m).
 */
export function frMinOf(data: Tccs39Data, roadClass: PavementInput["roadClass"], trafficClass: TrafficClass, heaviestSingleAxle: number): number {
  for (const c of coefficient(data, "frMin").cases) {
    if ("otherwise" in c) return c.value;
    if ("singleAxleMaxKN" in c) {
      if (c.trafficClasses.includes(trafficClass) && heaviestSingleAxle <= c.singleAxleMaxKN) return c.value;
    } else if (c.roadClasses.includes(roadClass) || c.trafficClasses.includes(trafficClass)) {
      return c.value;
    }
  }
  throw new CalcError("MISSING_DATA", "Điều 8.2.3: không có trường hợp f_r,min phù hợp", { roadClass, trafficClass, heaviestSingleAxle });
}

function slabReference(data: Tccs39Data, roadClass: PavementInput["roadClass"], trafficClass: TrafficClass): ConstructiveValues["hcReference"] {
  const row = data.slabThicknessReference.records.find((r) => r.roadClasses.includes(roadClass));
  const cell = row?.[trafficClass] ?? null;
  return cell === null ? null : { min: cell.min / 100, max: cell.max === null ? null : cell.max / 100 };
}

function etaStatus(data: Tccs39Data, roadClass: PavementInput["roadClass"], width: number | undefined, eta: number): CheckStatus {
  const rows = data.lateralDistribution.records.filter((r) => !r.tollPlaza && r.roadClasses.includes(roadClass));
  const row = rows.find((r) => {
    const w = r.carriagewayWidthM;
    if (w === null) return true;
    if (width === undefined) return false;
    return (w.gt === null || width > w.gt) && (w.lte === null || width <= w.lte);
  });
  if (row === undefined) return "not-evaluated";
  return pw(inRange(eta, row.eta.min, row.eta.max));
}

function subbaseThickness(data: Tccs39Data, layers: PavementInput["subbaseLayers"]): CheckStatus {
  const declared = layers.filter((l) => l.material !== undefined);
  if (layers.length === 0) return "not-required";
  if (declared.length === 0) return "not-evaluated";
  const ranges = data.baseRequirements.subbase.thicknessRangesM;
  const ok = declared.every((l) => {
    const r = ranges.find((x) => x.material === l.material);
    return r !== undefined && inRange(l.h, r.min, r.max);
  });
  return pw(ok);
}
