import { CalcError, compareClose, type CalcWarning, type TraceEntry } from "@kiemtoan/pave-common";
import { z } from "zod";
import { coefficient, loadTccs39Data, type Tccs39Data } from "./data.js";
import { trafficClassOf, type TrafficClass } from "./materials.js";
import { Recorder } from "./trace.js";

/*
 * Quy đổi N_e theo Phụ lục A TCCS 39:2022 (tham khảo), bám sheet "Quy Doi Truc Xe (Ne)" của bảng tính.
 * Hai cách lấy phổ trục (Điều A.5):
 * - axle-spectrum: phổ trục cân xe (p_i, P_i) và n/3000 – n/3000 BẮT BUỘC nhập, không mặc định (U-11);
 * - vehicle-mix: suy từ thành phần xe (q_j, tải từng trục) – n/3000 và hệ số bình quân 1 trục suy ra (U-09).
 */

const share = z.number().min(0).max(1);
const axleLoad = z.number().positive();

export const axleGroupSchema = z.strictObject({ p: share, P: axleLoad });
export const vehicleTypeSchema = z.strictObject({
  name: z.string().trim().min(1),
  q: share,
  /** Tải từng trục đơn (kN); cụm trục kép/ba chia đều cho từng trục (giả định phải ghi trong thuyết minh). */
  axles: z.array(axleLoad).min(1)
});
export const axleSourceSchema = z.enum(["axle-spectrum", "vehicle-mix"]);

export const trafficInputSchema = z
  .strictObject({
    /** Lưu lượng xe nặng ngày đêm hai chiều năm đầu (xe/ngày.đêm) – Điều A.1. */
    ADTT: z.number().nonnegative(),
    /** Thời hạn phục vụ t (năm) – Bảng 9. */
    designLife: z.number().positive(),
    /** Suất tăng trưởng xe nặng g_r (0,05 = 5 %/năm) – Điều A.4. */
    gr: z.number().min(0),
    /** Hệ số phân chiều k_ch – Điều A.2. */
    kch: z.number().positive().max(1),
    /** Hệ số phân phối làn f_L – Bảng A.1. */
    fL: z.number().positive().max(1),
    /** n/3000: số trục đơn bình quân 1 xe nặng. Bắt buộc khi axleSource = axle-spectrum (U-11). */
    nPer3000: z.number().positive().optional(),
    /** Hệ số phân bố ngang η – Bảng A.2. */
    eta: z.number().positive().max(1),
    axleSource: axleSourceSchema,
    axleSpectrum: z.array(axleGroupSchema).optional(),
    vehicleMix: z.array(vehicleTypeSchema).optional()
  })
  .superRefine((v, ctx) => {
    if (v.axleSource === "axle-spectrum") {
      if (v.axleSpectrum === undefined || v.axleSpectrum.length === 0) {
        ctx.addIssue({ code: "custom", path: ["axleSpectrum"], message: "Cách axle-spectrum cần phổ trục" });
      }
      if (v.nPer3000 === undefined) {
        ctx.addIssue({ code: "custom", path: ["nPer3000"], message: "n/3000 bắt buộc nhập, không có mặc định (U-11)" });
      }
    } else if (v.vehicleMix === undefined || v.vehicleMix.length === 0) {
      ctx.addIssue({ code: "custom", path: ["vehicleMix"], message: "Cách vehicle-mix cần thành phần xe" });
    }
  });
export type TrafficInput = z.infer<typeof trafficInputSchema>;

export interface AxleGroupResult {
  p: number;
  P: number;
  /** k_pi = (P_i/P_s)^16 – BT (A.1). */
  kp: number;
  kpTimesP: number;
}

export interface VehicleTypeResult {
  name: string;
  q: number;
  axles: number[];
  nAxles: number;
  /** K_j = Σ(P/P_s)^16 cho một xe. */
  K: number;
  /** Tỷ lệ đóng góp q_j·K_j / Σq·K (0 nếu Σq·K = 0). */
  contribution: number;
}

export type TrafficValues = {
  axleSource: "axle-spectrum" | "vehicle-mix";
  axleSpectrum: AxleGroupResult[];
  sumP: number;
  sumKpP: number;
  vehicleMix: VehicleTypeResult[];
  sumQ: number;
  /** Σq_j·n_j – n/3000 suy từ thành phần xe. */
  meanAxlesPerVehicle: number;
  /** Σq_j·K_j / Σq_j·n_j – hệ số quy đổi bình quân 1 trục suy từ thành phần xe. */
  meanKPerAxle: number;
  sumQK: number;
  /** n/3000 thực dùng để tính N_s1. */
  nPer3000Used: number;
  /** Σ(k_pi·p_i) thực dùng để tính N_s1. */
  kMeanUsed: number;
  ADTTlane: number;
  Ns1: number;
  Ne: number;
  trafficClass: TrafficClass;
  /** Trục đơn nặng nhất của phổ trục đang dùng (kN) – để kiểm tra P_m (Điều 8.2.7, A.5). */
  maxAxleLoad: number;
};

export interface TrafficResult {
  values: TrafficValues;
  trace: TraceEntry[];
  warnings: CalcWarning[];
}

const SUM_TOL = 1e-4; // bảng tính G27, G52: |Σ − 1| < 0,0001

/** Hệ số quy đổi một trục về trục tiêu chuẩn: k = (P/P_s)^m – BT (9), (A.1). */
export function axleEquivalence(P: number, Ps: number, exponent: number): number {
  return (P / Ps) ** exponent;
}

/**
 * N_e tích lũy trong t năm – BT (A.3):
 * N_e = N_s1·[(1 + g_r)^t − 1]·365/g_r·η; với g_r = 0 lấy giới hạn N_s1·365·t·η.
 */
export function cumulativeAxles(Ns1: number, gr: number, t: number, eta: number): number {
  const years = gr === 0 ? 365 * t : (((1 + gr) ** t - 1) * 365) / gr;
  return Ns1 * years * eta;
}

/**
 * Quy đổi số trục xe tiêu chuẩn N_e (KB4). Tính cả hai cách để đối chiếu (bảng tính hiện cả hai mục II và IV),
 * N_s1 và N_e lấy theo `axleSource`.
 */
export function computeNe(input: TrafficInput, data: Tccs39Data = loadTccs39Data()): TrafficResult {
  const parsed = trafficInputSchema.safeParse(input);
  if (!parsed.success) {
    throw new CalcError("INVALID_INPUT", "Đầu vào giao thông không đúng schema", { issues: parsed.error.issues });
  }
  const inp = parsed.data;
  const rec = new Recorder();
  const Ps = coefficient(data, "Ps").value;
  const m = coefficient(data, "axleEquivalenceExponent").value;

  // --- Mục II: phổ trục nhập trực tiếp ------------------------------------------------------
  const axleSpectrum = (inp.axleSpectrum ?? []).map((g) => {
    const kp = axleEquivalence(g.P, Ps, m);
    return { p: g.p, P: g.P, kp, kpTimesP: kp * g.p };
  });
  const sumP = axleSpectrum.reduce((s, g) => s + g.p, 0);
  const sumKpP = axleSpectrum.reduce((s, g) => s + g.kpTimesP, 0);

  // --- Mục IV: suy từ thành phần xe -----------------------------------------------------------
  const mix = (inp.vehicleMix ?? []).map((v) => ({
    name: v.name,
    q: v.q,
    axles: [...v.axles],
    nAxles: v.axles.length,
    K: v.axles.reduce((s, P) => s + axleEquivalence(P, Ps, m), 0)
  }));
  const sumQ = mix.reduce((s, v) => s + v.q, 0);
  const sumQK = mix.reduce((s, v) => s + v.q * v.K, 0);
  const meanAxlesPerVehicle = mix.reduce((s, v) => s + v.q * v.nAxles, 0);
  const meanKPerAxle = meanAxlesPerVehicle === 0 ? 0 : sumQK / meanAxlesPerVehicle;
  const vehicleMix: VehicleTypeResult[] = mix.map((v) => ({ ...v, contribution: sumQK === 0 ? 0 : (v.q * v.K) / sumQK }));

  // --- Mục III: N_s1, N_e -------------------------------------------------------------------
  const ADTTlane = rec.record("ADTT_làn", inp.ADTT * inp.kch * inp.fL, "xe/ngày.làn", "ADTT·k_ch·f_L", "Điều A.2, A.3");
  let nPer3000Used: number;
  let kMeanUsed: number;
  let maxAxleLoad: number;
  if (inp.axleSource === "axle-spectrum") {
    if (inp.nPer3000 === undefined) throw new CalcError("INVALID_INPUT", "n/3000 bắt buộc nhập (U-11)");
    nPer3000Used = rec.record("n/3000", inp.nPer3000, "trục/xe", "nhập từ số liệu cân xe", "BT (A.2)", "engineer-choice");
    kMeanUsed = rec.record("Σk_pi·p_i", sumKpP, "-", "Σ(P_i/P_s)^16·p_i", "BT (A.1), (A.2)");
    maxAxleLoad = Math.max(...axleSpectrum.map((g) => g.P));
    checkSum(rec, sumP, "SUM-P", "Σp_i của phổ trục khác 100 %", "BT (A.2)");
  } else {
    nPer3000Used = rec.record("n/3000", meanAxlesPerVehicle, "trục/xe", "Σq_j·n_j (suy từ thành phần xe)", "Điều A.5", "engineering-judgment");
    kMeanUsed = rec.record("Σk_pi·p_i", meanKPerAxle, "-", "Σq_j·K_j / Σq_j·n_j", "Điều A.5", "engineering-judgment");
    maxAxleLoad = Math.max(...vehicleMix.flatMap((v) => v.axles));
    checkSum(rec, sumQ, "SUM-Q", "Σq_j của thành phần xe khác 100 %", "Điều A.5");
    rec.warn({
      code: "U-09",
      message: "Phổ trục suy từ thành phần xe và tải trục giả định của từng loại xe là phương pháp của bảng tính; tải trục giả định phải ghi nguồn trong thuyết minh.",
      clause: "Điều A.5",
      engineeringJudgment: true
    });
  }
  rec.record("P_max phổ trục", maxAxleLoad, "kN", "trục đơn nặng nhất của phổ trục đang dùng", "Điều A.5");
  const Ns1 = rec.record("N_s1", ADTTlane * nPer3000Used * kMeanUsed, "trục/ngày.làn", "ADTT_làn·(n/3000)·Σk_pi·p_i", "BT (A.2)");
  const Ne = rec.record("N_e", cumulativeAxles(Ns1, inp.gr, inp.designLife, inp.eta), "lần/làn", inp.gr === 0 ? "N_s1·365·t·η (g_r = 0, giới hạn của BT A.3)" : "N_s1·[(1+g_r)^t − 1]·365/g_r·η", "BT (A.3)");
  const trafficClass = rec.record("quy mô", trafficClassOf(data, Ne), "-", "theo N_e", "Bảng 1");

  const dir = data.laneDistribution.directionFactor;
  if (inp.kch < dir.min || inp.kch > dir.max) {
    rec.warn({ code: "KCH-RANGE", message: `k_ch = ${inp.kch} ngoài khoảng ${dir.min}–${dir.max} của Điều A.2 (chỉ dùng khi có số liệu riêng của tuyến).`, clause: dir.source });
  }

  return {
    values: {
      axleSource: inp.axleSource,
      axleSpectrum,
      sumP,
      sumKpP,
      vehicleMix,
      sumQ,
      meanAxlesPerVehicle,
      meanKPerAxle,
      sumQK,
      nPer3000Used,
      kMeanUsed,
      ADTTlane,
      Ns1,
      Ne,
      trafficClass,
      maxAxleLoad
    },
    trace: rec.trace,
    warnings: rec.warnings
  };
}

function checkSum(rec: Recorder, sum: number, code: string, message: string, clause: string): void {
  if (!compareClose(sum, 1, { rel: 0, abs: SUM_TOL }).ok) rec.warn({ code, message: `${message} (Σ = ${sum}).`, clause });
}
