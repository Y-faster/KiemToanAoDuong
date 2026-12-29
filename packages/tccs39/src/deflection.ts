import { CalcError, compareClose, type CalcWarning, type TraceEntry } from "@kiemtoan/pave-common";
import { z } from "zod";
import { coefficient, loadTccs39Data, type Tccs39Data } from "./data.js";
import { roadClassSchema } from "./input.js";
import { Recorder } from "./trace.js";

/*
 * E_t trên mặt đường nhựa cũ từ số liệu đo võng (Điều 8.3.4 TCCS 39, KB3).
 * Trình tự: hiệu chỉnh từng điểm (TCVN 8867 mục 6.1) → chia đoạn đồng nhất (Phụ lục F) → xét sai số thô trong từng đoạn
 * (Phụ lục E) → W̄, S_w (CT 6, 7) → W_0 theo BT (19) → E_t theo BT (17) hoặc (18).
 * Đơn vị: lý trình m, độ võng 0,01 mm (đơn vị W_0 của BT 17, 18), nhiệt độ °C, tải kN, diện tích vệt bánh cm² (CT 1, 2).
 * Mỗi bảng đo ứng với một làn (mục 5.1.4.2: đường nhiều làn đo làn yếu nhất) và một phương pháp đo.
 */

const positive = z.number().positive();
const text = z.string().trim().min(1);

export const deflectionPointSchema = z.strictObject({
  /** Lý trình (m). */
  chainage: z.number(),
  /** Độ võng đo được (0,01 mm). */
  deflection: positive,
  /** Nhiệt độ mặt đường khi đo (°C). */
  temperature: z.number().optional(),
  /** Lực FWD tại điểm đo (kN), khi khác lực chung của bảng đo. */
  loadKN: positive.optional(),
  /** Kỹ sư xác nhận loại điểm này (sai số thô). */
  excluded: z.boolean()
});

const manualFactor = z.strictObject({ mode: z.literal("manual"), factor: positive, source: text });
const noFactor = z.strictObject({ mode: z.literal("none") });

/** Móng trên của mặt đường cũ, chọn toán đồ K(t): vật liệu hạt hoặc xử lý nhựa (Hình D.1), gia cố xi măng, puzolan (Hình D.2). */
export const oldUpperBaseSchema = z.enum(["granular", "cemented"]);
export type OldUpperBase = z.infer<typeof oldUpperBaseSchema>;
/** Hiệu chỉnh nhiệt độ K_t: "formula" = CT (D-2) với toán đồ đã số hóa, chỉ khi đo cần Benkelman; còn lại kỹ sư nhập hệ số. */
export const temperatureCorrectionSchema = z.discriminatedUnion("mode", [z.strictObject({ mode: z.literal("formula"), /** Hình D.1: tổng bê tông nhựa và lớp xử lý nhựa; Hình D.2: tổng bê tông nhựa (m). */ asphaltThickness: positive, upperBase: oldUpperBaseSchema }), manualFactor, noFactor]);
export const seasonRegionSchema = z.enum(["north", "central", "south"]);
export const seasonSurfaceSchema = z.enum(["sealed", "cracked"]);
export const seasonMonthsSchema = z.enum(["feb-apr", "may-sep", "oct-jan"]);
/** Hiệu chỉnh mùa K_m: Bảng D.2 khi đo cần Benkelman, hoặc hệ số quan trắc địa phương do kỹ sư nhập. */
export const seasonCorrectionSchema = z.discriminatedUnion("mode", [
  z.strictObject({ mode: z.literal("table"), region: seasonRegionSchema, surface: seasonSurfaceSchema, months: seasonMonthsSchema }),
  manualFactor,
  noFactor
]);

export const deflectionMeasurementSchema = z.discriminatedUnion("method", [
  z.strictObject({ method: z.literal("fwd"), loadKN: positive, plateRadius: positive }),
  z.strictObject({
    method: z.literal("benkelman"),
    /** Tải trọng trục sau và diện tích vệt bánh đôi của xe đo; bỏ trống thì K_q = 1 (coi là xe tiêu chuẩn). */
    axle: z.strictObject({ loadKN: positive, contactAreaCm2: positive }).optional()
  })
]);

export const deflectionInputSchema = z.strictObject({
  /** Chỉ dùng cho kết quả tham khảo với K của TCVN 8867; null = không xét. */
  roadClass: roadClassSchema.nullable(),
  measurement: deflectionMeasurementSchema,
  /** Lớp mặt cũ: "dense" = BTN chặt có bột đá; "other" = BTN không bột đá, thấm nhập nhựa và loại thấp hơn. */
  surface: z.enum(["dense", "other"]),
  temperature: temperatureCorrectionSchema,
  season: seasonCorrectionSchema,
  /** Mô tả hư hỏng mặt đường cũ (nứt, lún, cao su…): bắt buộc ghi, TCCS 39 không cho ngưỡng. */
  surfaceCondition: text,
  /** Có cào bóc, bù vênh làm thay đổi mặt đường sau khi đo hay không. */
  milledAfterMeasurement: z.boolean(),
  points: z.array(deflectionPointSchema).min(2),
  /** Ranh giới các đoạn đồng nhất (m) do kỹ sư xác nhận, không gồm hai đầu; rỗng = cả tuyến là một đoạn. */
  boundaries: z.array(z.number())
});
export type DeflectionInput = z.infer<typeof deflectionInputSchema>;
export type DeflectionMethod = DeflectionInput["measurement"]["method"];

export interface CorrectedPoint {
  chainage: number;
  measured: number;
  /** Hệ số quy đổi tải: 1/K_q (Benkelman) hoặc 50/P (FWD). */
  loadFactor: number;
  Kt: number;
  Km: number;
  /** Độ võng tính toán (0,01 mm), CT (3). */
  corrected: number;
  excluded: boolean;
  /** Phần mềm gợi ý xem lại vì có thể là sai số thô (Phụ lục E); không tự loại. */
  suspect: boolean;
  /** Thứ tự đoạn đồng nhất chứa điểm. */
  section: number;
}

export type OutlierVerdict = "justified" | "not-justified";
export interface OutlierTest {
  /** Số điểm lớn nhất, nhỏ nhất đang xét. */
  k1: number;
  k2: number;
  /** L_k theo CT (E.4); null khi các điểm loại không phải giá trị cực trị hoặc vượt số cột của Bảng E.1. */
  L: number | null;
  C: number | null;
  verdict: OutlierVerdict;
}

export interface DeflectionSection {
  name: string;
  from: number;
  to: number;
  length: number;
  /** Số điểm đo và số điểm dùng tính sau khi loại. */
  n: number;
  nUsed: number;
  /** W̄, S_w, W_0 (0,01 mm). */
  mean: number;
  std: number;
  W0: number;
  /** E_t (MPa) dùng kiểm toán. */
  Et: number;
  /** Kiểm tra các điểm kỹ sư đã loại; null = không loại điểm nào. */
  outlier: OutlierTest | null;
  /** Kết quả tham khảo với K của TCVN 8867 khi K lớn hơn hệ số của BT (19); null = không xét. */
  reference: { K: number; W0: number; Et: number } | null;
}

export interface DeflectionResult {
  points: CorrectedPoint[];
  sections: DeflectionSection[];
  trace: TraceEntry[];
  warnings: CalcWarning[];
}

const EDGE = { rel: 1e-9 };
const sum = (xs: readonly number[]): number => xs.reduce((s, x) => s + x, 0);
const meanOf = (xs: readonly number[]): number => sum(xs) / xs.length;
const squares = (xs: readonly number[]): number => {
  const m = meanOf(xs);
  return sum(xs.map((x) => (x - m) ** 2));
};

/** Mọi giá trị bằng nhau (trong sai số dấu phẩy động): không xét được sai số thô. */
const allEqual = (xs: readonly number[]): boolean => compareClose(Math.min(...xs), Math.max(...xs), EDGE).ok;

/** Độ lệch chuẩn mẫu, mẫu số n − 1: TCVN 8867 CT (7). */
export function sampleStd(xs: readonly number[]): number {
  if (xs.length < 2) throw new CalcError("INVALID_INPUT", "Cần ít nhất 2 điểm đo để tính độ lệch chuẩn", { n: xs.length });
  return Math.sqrt(squares(xs) / (xs.length - 1));
}

/** E_t (MPa) từ độ võng đại diện W_0 (0,01 mm): BT (17) với FWD, BT (18) với cần Benkelman. */
export function deflectionModulus(method: DeflectionMethod, W0: number, data: Tccs39Data = loadTccs39Data()): number {
  if (!(W0 > 0)) throw new CalcError("INVALID_INPUT", "W_0 phải dương", { W0 });
  if (method === "fwd") return coefficient(data, "deflectionFWD").value.numerator / W0;
  const b = coefficient(data, "deflectionBenkelman").value;
  return b.coefficient * W0 ** b.exponent;
}

/** D_b (cm), p_b (MPa) của xe đo: TCVN 8867 CT (1), (2). Hệ số 10 trong p_b: kN/cm² → MPa. */
function axleParameters(loadKN: number, contactAreaCm2: number, data: Tccs39Data): { Db: number; pb: number } {
  return { Db: data.deflectionProcessing.standardAxle.contactDiameterFactor * Math.sqrt(contactAreaCm2), pb: (10 * loadKN) / (2 * contactAreaCm2) };
}

/** K_q của xe đo so với xe tiêu chuẩn: TCVN 8867 CT (1), (2), (4). */
export function axleFactor(loadKN: number, contactAreaCm2: number, data: Tccs39Data = loadTccs39Data()): number {
  const s = data.deflectionProcessing.standardAxle;
  const { Db, pb } = axleParameters(loadKN, contactAreaCm2, data);
  return (pb * Db ** s.diameterExponent) / (s.pressureMPa * s.diameterCm ** s.diameterExponent);
}

/** K(t) ở hai đầu trục nhiệt độ của toán đồ ứng với chiều dày lớp nhựa, nội suy tuyến tính giữa các đường 5, 10, 20, 30 cm. */
export function temperatureChartLine(thickness: number, upperBase: z.infer<typeof oldUpperBaseSchema>, data: Tccs39Data = loadTccs39Data()): { cold: number; hot: number } {
  const { chart } = data.deflectionProcessing.temperature;
  const lines = chart[upperBase];
  const h = chart.thicknessM;
  const exact = h.findIndex((x) => compareClose(x, thickness, EDGE).ok);
  const i = exact >= 0 ? exact : h.findIndex((x, k) => x < thickness && thickness < (h[k + 1] ?? x));
  const at = (ys: readonly number[]): number => {
    const y0 = ys[i];
    const y1 = ys[i + 1];
    const x0 = h[i];
    const x1 = h[i + 1];
    if (y0 !== undefined && exact >= 0) return y0;
    if (y0 === undefined || y1 === undefined || x0 === undefined || x1 === undefined) {
      throw new CalcError("OUT_OF_RANGE", `Lớp nhựa cũ dày ${thickness * 100} cm nằm ngoài các đường của toán đồ Hình D.1, D.2 (TCVN 8867).`, { thickness });
    }
    return y0 + ((y1 - y0) * (thickness - x0)) / (x1 - x0);
  };
  return { cold: at(lines.cold), hot: at(lines.hot) };
}

/** K_t = K(T)/K(30) theo TCVN 8867 CT (D-2): đưa độ võng ở T °C về 30 °C. */
export function temperatureFactor(T: number, line: { cold: number; hot: number }, data: Tccs39Data = loadTccs39Data()): number {
  const t = data.deflectionProcessing.temperature;
  const { pivotC, coldC, hotC } = t.chart;
  if (T < coldC || T > hotC) throw new CalcError("OUT_OF_RANGE", `Nhiệt độ mặt đường ${T} °C nằm ngoài trục của toán đồ Hình D.1, D.2. Kiểm tra lại số liệu nhiệt độ.`, { T });
  const K = (x: number): number => (x < pivotC ? 1 + ((line.cold - 1) * (x - pivotC)) / (coldC - pivotC) : 1 + ((line.hot - 1) * (x - pivotC)) / (hotC - pivotC));
  return K(T) / K(t.referenceC);
}

/** L_k của CT (E.2)–(E.4): bỏ k1 giá trị lớn nhất và k2 giá trị nhỏ nhất. */
export function outlierStatistic(values: readonly number[], k1: number, k2: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  const rest = sorted.slice(k2, sorted.length - k1);
  const total = squares(sorted);
  if (rest.length < 1 || allEqual(sorted)) throw new CalcError("INVALID_INPUT", "Không tính được L_k: hết điểm hoặc mọi điểm bằng nhau", { n: values.length, k1, k2 });
  return squares(rest) / total;
}

/** Giá trị C (Bảng E.1, α = 0,05); n ngoài các dòng của bảng lấy dòng nhỏ hơn gần nhất. null = bảng không có k này. */
export function outlierCritical(n: number, k: number, data: Tccs39Data = loadTccs39Data()): number | null {
  const row = data.deflectionProcessing.records.filter((r) => r.n <= n).at(-1);
  return row?.C[k - 1] ?? null;
}

function testOutliers(all: readonly number[], k1: number, k2: number, data: Tccs39Data): OutlierTest {
  const C = k1 + k2 < all.length ? outlierCritical(all.length, k1 + k2, data) : null;
  if (C === null || allEqual(all)) return { k1, k2, L: null, C: null, verdict: "not-justified" };
  const L = outlierStatistic(all, k1, k2);
  return { k1, k2, L, C, verdict: L < C ? "justified" : "not-justified" };
}

/** Các điểm đã loại có đủ căn cứ theo Phụ lục E hay không: phải là các giá trị cực trị và L_k < C. */
function testExcluded(points: readonly CorrectedPoint[], data: Tccs39Data): OutlierTest | null {
  const out = points.filter((p) => p.excluded).map((p) => p.corrected);
  if (out.length === 0) return null;
  const kept = points.filter((p) => !p.excluded).map((p) => p.corrected);
  const max = Math.max(...kept);
  const min = Math.min(...kept);
  const k1 = out.filter((x) => x >= max).length;
  const k2 = out.filter((x) => x <= min && x < max).length;
  if (k1 + k2 !== out.length) return { k1, k2, L: null, C: null, verdict: "not-justified" };
  return testOutliers(points.map((p) => p.corrected), k1, k2, data);
}

/**
 * Điểm nên xem lại: trên các điểm còn giữ, thử loại tối đa `suggestMaxPoints` giá trị cực trị, chọn tổ hợp có L_k/C nhỏ nhất
 * và nhỏ hơn 1. Không xét gộp với điểm đã loại: một sai số thô rất lớn làm L_k nhỏ đến mức điểm bình thường loại kèm cũng "đạt". Chỉ là gợi ý, kỹ sư quyết định (điểm võng lớn có thể là chỗ yếu thật, không phải sai số đo).
 */
function findSuspects(points: readonly CorrectedPoint[], data: Tccs39Data): Set<CorrectedPoint> {
  const kept = points.filter((p) => !p.excluded).sort((a, b) => a.corrected - b.corrected);
  const values = kept.map((p) => p.corrected);
  const limit = data.deflectionProcessing.outlier.suggestMaxPoints;
  let best: { ratio: number; high: number; low: number } | null = null;
  for (let high = 0; high <= limit; high++) {
    for (let low = 0; low <= limit - high; low++) {
      if (high + low === 0) continue;
      const t = testOutliers(values, high, low, data);
      if (t.L === null || t.C === null || t.verdict !== "justified") continue;
      const ratio = t.L / t.C;
      if (best === null || ratio < best.ratio) best = { ratio, high, low };
    }
  }
  if (best === null) return new Set();
  return new Set([...kept.slice(0, best.low), ...kept.slice(kept.length - best.high)]);
}

function parseInput(input: DeflectionInput): DeflectionInput {
  const parsed = deflectionInputSchema.safeParse(input);
  if (!parsed.success) throw new CalcError("INVALID_INPUT", "Số liệu đo võng không đúng schema", { issues: parsed.error.issues });
  const inp = parsed.data;
  if (inp.milledAfterMeasurement) {
    throw new CalcError("INVALID_INPUT", "Mặt đường cũ bị cào bóc hoặc thay đổi sau khi đo võng: phải đo lại trên mặt đường sẽ đặt tấm BTXM (Điều 8.3.4), không dùng số liệu cũ.");
  }
  const points = [...inp.points].sort((a, b) => a.chainage - b.chainage);
  points.slice(1).forEach((p, i) => {
    if (p.chainage === points[i]?.chainage) {
      throw new CalcError("INVALID_INPUT", `Trùng lý trình ${p.chainage} m: mỗi bảng đo ứng với một làn, một phương pháp đo; tách làn khác sang bảng khác.`, { chainage: p.chainage });
    }
  });
  return { ...inp, points };
}

type Corrected = Omit<CorrectedPoint, "suspect" | "section">;

/** Hiệu chỉnh độ võng từng điểm: L_tt = (1/K_q)·K_m·K_t·L, TCVN 8867 CT (3); FWD quy tuyến tính về 50 kN. */
function correct(inp: DeflectionInput, data: Tccs39Data, rec: Recorder): Corrected[] {
  const dp = data.deflectionProcessing;
  const m = inp.measurement;
  let axle = 1;
  if (m.method === "fwd") {
    if (!compareClose(m.plateRadius, dp.fwd.plateRadiusM, EDGE).ok) {
      throw new CalcError("OUT_OF_RANGE", `BT (17) chỉ lập cho bản ép bán kính ${dp.fwd.plateRadiusM * 1000} mm; số liệu đo bằng bản ép ${m.plateRadius * 1000} mm không dùng được.`, { plateRadius: m.plateRadius });
    }
    const loads = inp.points.map((p) => p.loadKN ?? m.loadKN);
    if (loads.some((P) => !compareClose(P, dp.fwd.loadKN, EDGE).ok)) {
      rec.warn({ code: "FWD-LOAD", message: `Lực FWD từ ${Math.min(...loads)} đến ${Math.max(...loads)} kN, khác ${dp.fwd.loadKN} kN của BT (17): độ võng quy đổi tuyến tính theo lực. TCCS 39 không quy định cách quy đổi này.`, clause: "Điều 8.3.4, BT (17)", engineeringJudgment: true });
    }
  } else {
    if (inp.points.some((p) => p.loadKN !== undefined)) throw new CalcError("INVALID_INPUT", "Đo bằng cần Benkelman không nhập lực theo điểm; nhập tải trọng trục và diện tích vệt bánh của xe đo.");
    if (m.axle === undefined) {
      rec.warn({ code: "AXLE-ASSUMED", message: "Chưa nhập tải trọng trục và diện tích vệt bánh của xe đo: coi là xe tiêu chuẩn, K_q = 1.", clause: "TCVN 8867:2025 mục 4.3, 6.1.1", engineeringJudgment: true });
    } else {
      const Kq = rec.record("K_q", axleFactor(m.axle.loadKN, m.axle.contactAreaCm2, data), "-", "K_q = p_b·D_b^1,5/(p·D^1,5)", "TCVN 8867:2025 CT (1), (2), (4)");
      axle = 1 / Kq;
      const { Db, pb } = axleParameters(m.axle.loadKN, m.axle.contactAreaCm2, data);
      const std = dp.standardAxle;
      const off = ([[m.axle.loadKN, std.loadKN], [pb, std.pressureMPa], [Db, std.diameterCm]] satisfies Array<[number, number]>).some(([x, ref]) => Math.abs(x / ref - 1) > std.tolerance + 1e-9);
      if (off) {
        rec.warn({ code: "AXLE-TOLERANCE", message: `Xe đo có tải trọng trục, áp lực bánh hoặc đường kính vệt bánh lệch quá ${std.tolerance * 100}% so với xe đo tiêu chuẩn (${std.loadKN} kN; ${std.pressureMPa} MPa; ${std.diameterCm} cm).`, clause: "TCVN 8867:2025 mục 4.3" });
      }
    }
  }

  let Km = 1;
  const s = inp.season;
  if (s.mode === "table") {
    if (m.method !== "benkelman") throw new CalcError("INVALID_INPUT", "Bảng D.2 của TCVN 8867 lập cho đo cần Benkelman; đo FWD thì nhập K_m theo quan trắc địa phương kèm nguồn.");
    const row = dp.seasonFactors.find((r) => r.region === s.region && r.surface === s.surface);
    if (row === undefined) throw new CalcError("MISSING_DATA", "Bảng D.2 thiếu trường hợp", { ...s });
    Km = rec.record("K_m", row.factors[s.months], "-", "tra theo miền, tình trạng mặt đường, tháng đo", row.source);
  } else if (s.mode === "manual") {
    Km = rec.record("K_m", s.factor, "-", `kỹ sư nhập: ${s.source}`, "TCVN 8867:2025 mục 6.1.2", "engineer-choice");
  } else {
    rec.warn({ code: "KM-ASSUMED", message: "Chưa hiệu chỉnh độ võng về mùa bất lợi nhất (K_m = 1): chỉ đúng khi đo vào mùa bất lợi nhất hoặc nền mặt đường luôn khô ráo.", clause: "TCVN 8867:2025 mục D.2.2", engineeringJudgment: true });
  }

  const t = inp.temperature;
  let ktAt: (T: number | undefined) => number = () => 1;
  if (t.mode === "formula") {
    if (m.method !== "benkelman") throw new CalcError("INVALID_INPUT", "Toán đồ Hình D.1, D.2 của TCVN 8867 dùng cho đo cần Benkelman; đo FWD thì tra toán đồ Phụ lục D TCCS 37 và nhập K_t kèm nguồn.");
    const { minThicknessM, maxThicknessM, chart } = dp.temperature;
    if (t.asphaltThickness > maxThicknessM && !compareClose(t.asphaltThickness, maxThicknessM, EDGE).ok) {
      throw new CalcError("OUT_OF_RANGE", `Lớp nhựa cũ dày hơn ${maxThicknessM * 100} cm: toán đồ Hình D.1, D.2 của TCVN 8867 không có đường tương ứng, kỹ sư xác định K_t và nhập kèm nguồn.`, { asphaltThickness: t.asphaltThickness });
    }
    if (t.asphaltThickness < minThicknessM && !compareClose(t.asphaltThickness, minThicknessM, EDGE).ok) {
      rec.warn({ code: "KT-THIN", message: `Lớp nhựa cũ mỏng hơn ${minThicknessM * 100} cm: tiêu chuẩn không yêu cầu đo nhiệt độ, lấy K_t = 1.`, clause: "TCVN 8867:2025 mục 5.2.2", engineeringJudgment: true });
    } else {
      const line = temperatureChartLine(t.asphaltThickness, t.upperBase, data);
      const { source } = chart[t.upperBase];
      rec.record(`K(${chart.coldC.toFixed(1).replace(".", ",")} °C)`, line.cold, "-", "đọc toán đồ theo chiều dày lớp nhựa cũ, nội suy giữa hai đường", source, "engineer-choice");
      rec.record(`K(${chart.hotC.toFixed(1).replace(".", ",")} °C)`, line.hot, "-", "đọc toán đồ theo chiều dày lớp nhựa cũ, nội suy giữa hai đường; K_t = K(t)/K(30)", `${source}; CT (D-2)`, "engineer-choice");
      if (inp.points.some((p) => p.temperature !== undefined && p.temperature < chart.pivotC)) {
        rec.warn({ code: "KT-COLD", message: `Có điểm đo dưới ${chart.pivotC} °C: ở nửa này toán đồ không ghi chiều dày trên từng đường, đang hiểu lớp nhựa dày hơn thì đường dốc hơn.`, clause: source, engineeringJudgment: true });
      }
      ktAt = (T) => {
        if (T === undefined) throw new CalcError("INVALID_INPUT", "Có điểm đo chưa nhập nhiệt độ mặt đường nên không tính được K_t theo toán đồ.");
        return temperatureFactor(T, line, data);
      };
    }
  } else if (t.mode === "manual") {
    const factor = rec.record("K_t", t.factor, "-", `kỹ sư nhập: ${t.source}`, "TCVN 8867:2025 mục D.2.3; TCCS 37:2022 Phụ lục D", "engineer-choice");
    ktAt = () => factor;
  } else {
    rec.warn({ code: "KT-ASSUMED", message: `Chưa hiệu chỉnh độ võng về ${dp.temperature.referenceC} °C (K_t = 1): đo khi mặt đường nguội hơn sẽ cho E_t lớn hơn thực tế.`, clause: "TCVN 8867:2025 mục D.2.3", engineeringJudgment: true });
  }
  if (inp.points.some((p) => p.temperature !== undefined && p.temperature > dp.temperature.maxMeasuringC)) {
    rec.warn({ code: "HOT-SURFACE", message: `Có điểm đo khi mặt đường nóng hơn ${dp.temperature.maxMeasuringC} °C, tiêu chuẩn không cho đo trong điều kiện này.`, clause: "TCVN 8867:2025 mục 5.2.2" });
  }

  return inp.points.map((p) => {
    const loadFactor = m.method === "fwd" ? dp.fwd.loadKN / (p.loadKN ?? m.loadKN) : axle;
    const Kt = ktAt(p.temperature);
    return { chainage: p.chainage, measured: p.deflection, loadFactor, Kt, Km, corrected: loadFactor * Km * Kt * p.deflection, excluded: p.excluded };
  });
}

interface Span {
  from: number;
  to: number;
  values: number[];
}

/** Các đoạn theo ranh giới: điểm đúng ranh giới thuộc đoạn sau; điểm cuối tuyến thuộc đoạn cuối. */
function split<P extends { chainage: number }>(points: readonly P[], boundaries: readonly number[]): Array<{ from: number; to: number; points: P[] }> {
  const start = points[0]?.chainage ?? 0;
  const end = points.at(-1)?.chainage ?? 0;
  const cuts = [...new Set(boundaries)].sort((a, b) => a - b);
  if (cuts.some((c) => c <= start || c >= end)) {
    throw new CalcError("INVALID_INPUT", `Ranh giới đoạn phải nằm giữa hai điểm đo đầu và cuối (${start} m và ${end} m).`, { boundaries: cuts });
  }
  const edges = [start, ...cuts, end];
  return edges.slice(1).map((to, i) => {
    const from = edges[i] ?? start;
    const last = i === edges.length - 2;
    return { from, to, points: points.filter((p) => p.chainage >= from && (last || p.chainage < to)) };
  });
}

function characteristic(values: readonly number[], data: Tccs39Data): { mean: number; std: number; W0: number } {
  const mean = meanOf(values);
  const std = sampleStd(values);
  return { mean, std, W0: mean + coefficient(data, "deflectionCharacteristic").value.stdMultiplier * std }; // BT (19)
}

export interface SectionSuggestion {
  boundaries: number[];
  /** Hiệu số cộng dồn Z_x (0,01 mm·m) tại từng điểm không bị loại, để vẽ đồ thị. */
  cumulative: Array<{ chainage: number; Z: number }>;
  /** Đoạn ngắn có W_0 riêng cao hơn W_0 của đoạn đã nhận nó (gộp là thiên về không an toàn): kỹ sư xem xét tách riêng. */
  weakSpots: Array<{ from: number; to: number; W0: number }>;
}

/**
 * Gợi ý ranh giới đoạn đồng nhất bằng hiệu số cộng dồn (TCVN 8867 Phụ lục F): ranh giới tại chỗ độ dốc Z_x đổi dấu; đoạn ngắn
 * hơn 500 m nhập vào đoạn kề có độ võng trung bình gần nhất; hai đoạn kề có độ võng đặc trưng chênh trong mức cho phép thì gộp.
 * Phụ lục F không quy định chi tiết các bước gộp nên kết quả chỉ là gợi ý, kỹ sư sửa và xác nhận.
 */
export function suggestSections(input: DeflectionInput, data: Tccs39Data = loadTccs39Data()): SectionSuggestion {
  const inp = parseInput({ ...input, boundaries: [] });
  const pts = correct(inp, data, new Recorder()).filter((p) => !p.excluded);
  if (pts.length < 2) throw new CalcError("INVALID_INPUT", "Cần ít nhất 2 điểm đo không bị loại để chia đoạn", { n: pts.length });
  const steps = pts.slice(1).map((p, i) => {
    const prev = pts[i] ?? p;
    return { length: p.chainage - prev.chainage, mean: (p.corrected + prev.corrected) / 2 };
  });
  const average = sum(steps.map((s) => s.length * s.mean)) / sum(steps.map((s) => s.length));
  let Z = 0;
  const cumulative = pts.map((p, i) => {
    const s = steps[i - 1];
    if (s !== undefined) Z += (s.mean - average) * s.length; // CT (F.1)
    return { chainage: p.chainage, Z };
  });

  // Độ dốc Z_x đổi dấu tại điểm i: điểm i thuộc phía nào do chính độ võng của nó quyết định, ranh giới đặt giữa hai điểm đo.
  const cuts: number[] = [];
  let sign = Math.sign((steps[0]?.mean ?? average) - average);
  steps.slice(1).forEach((s, j) => {
    const next = Math.sign(s.mean - average);
    const [before, at, after] = [pts[j], pts[j + 1], pts[j + 2]];
    if (next === 0 || next === sign || before === undefined || at === undefined || after === undefined) return;
    if (sign !== 0) cuts.push(Math.sign(at.corrected - average) === sign ? (at.chainage + after.chainage) / 2 : (before.chainage + at.chainage) / 2);
    sign = next;
  });

  const { minLengthM, mergeTolerance } = data.deflectionProcessing.sections;
  const initial: Span[] = split(pts, cuts)
    .filter((s) => s.points.length > 0)
    .map((s) => ({ from: s.from, to: s.to, values: s.points.map((p) => p.corrected) }));
  let spans = initial;
  const mergeAt = (i: number): Span[] => spans.flatMap((s, j) => {
    const next = spans[j + 1];
    if (j === i && next !== undefined) return [{ from: s.from, to: next.to, values: [...s.values, ...next.values] }];
    return j === i + 1 ? [] : [s];
  });
  for (;;) {
    const short = spans.map((s, i) => ({ i, length: s.to - s.from, values: s.values })).filter((s) => s.length < minLengthM || s.values.length < 2);
    const target = short.sort((a, b) => a.length - b.length)[0];
    if (target === undefined || spans.length === 1) break;
    const gap = (j: number): number => {
      const s = spans[j];
      return s === undefined ? Number.POSITIVE_INFINITY : Math.abs(meanOf(s.values) - meanOf(target.values));
    };
    spans = mergeAt(gap(target.i - 1) <= gap(target.i + 1) ? target.i - 1 : target.i);
  }
  for (;;) {
    const W0 = spans.map((s) => characteristic(s.values, data).W0);
    // Chênh lệch tính theo trị số nhỏ hơn: khắt khe hơn, ít gộp hơn.
    const gaps = W0.slice(1).map((w, i) => ({ i, d: Math.abs(w - (W0[i] ?? w)) / Math.min(w, W0[i] ?? w) }));
    const closest = gaps.sort((a, b) => a.d - b.d)[0];
    if (closest === undefined || closest.d > mergeTolerance[inp.surface]) break;
    spans = mergeAt(closest.i);
  }
  const weakSpots = initial.flatMap((s) => {
    const host = spans.find((x) => x.from <= s.from && s.to <= x.to);
    const W0 = s.values.length < 2 ? meanOf(s.values) : characteristic(s.values, data).W0;
    return host !== undefined && host.values.length > s.values.length && W0 > characteristic(host.values, data).W0 ? [{ from: s.from, to: s.to, W0 }] : [];
  });
  return { boundaries: spans.slice(1).map((s) => s.from), cumulative, weakSpots };
}

/** E_t của từng đoạn đồng nhất từ số liệu đo võng, theo ranh giới kỹ sư xác nhận. */
export function deflectionSections(input: DeflectionInput, data: Tccs39Data = loadTccs39Data()): DeflectionResult {
  const inp = parseInput(input);
  const rec = new Recorder();
  const dp = data.deflectionProcessing;
  const method = inp.measurement.method;
  const corrected = correct(inp, data, rec).map((p): CorrectedPoint => ({ ...p, suspect: false, section: 0 }));
  const roadClass = inp.roadClass;
  const K = roadClass === null ? undefined : dp.reliabilityK.find((r) => r.roadClasses.includes(roadClass))?.K;
  const multiplier = coefficient(data, "deflectionCharacteristic").value.stdMultiplier;
  const etSource = method === "fwd" ? "E_t = 18621/W_0" : "E_t = 13739·W_0^−1,04";

  const parts = split(corrected, inp.boundaries);
  const short: string[] = [];
  const few: string[] = [];
  const unjustified: string[] = [];
  const points: CorrectedPoint[] = [];
  const sections = parts.map((part, index): DeflectionSection => {
    const name = `Đoạn ${index + 1}`;
    const values = part.points.filter((p) => !p.excluded).map((p) => p.corrected);
    if (values.length < 2) throw new CalcError("INVALID_INPUT", `${name} (${part.from}–${part.to} m) chỉ còn ${values.length} điểm đo, không tính được độ lệch chuẩn: sửa ranh giới hoặc đo bổ sung.`, { from: part.from, to: part.to });
    const { mean, std, W0 } = characteristic(values, data);
    rec.record(`${name}: W̄`, mean, "0,01 mm", "W̄ = ΣW_i/n", "BT (19); TCVN 8867:2025 CT (6)");
    rec.record(`${name}: S_w`, std, "0,01 mm", "S_w = √[Σ(W_i − W̄)²/(n − 1)]", "BT (19); TCVN 8867:2025 CT (7)");
    rec.record(`${name}: W_0`, W0, "0,01 mm", `W_0 = W̄ + ${String(multiplier).replace(".", ",")}·S_w`, "BT (19)");
    const Et = rec.record(`${name}: E_t`, deflectionModulus(method, W0, data), "MPa", etSource, method === "fwd" ? "BT (17)" : "BT (18)");
    const outlier = testExcluded(part.points, data);
    const suspects = findSuspects(part.points, data);
    points.push(...part.points.map((p) => ({ ...p, section: index, suspect: suspects.has(p) })));
    const length = part.to - part.from;
    if (length < dp.sections.minLengthM && !compareClose(length, dp.sections.minLengthM, EDGE).ok) short.push(name);
    if (values.length < dp.sections.minPointsPerLane) few.push(`${name} (${values.length} điểm)`);
    if (outlier?.verdict === "not-justified") unjustified.push(name);
    const refW0 = K !== undefined && K > multiplier && !compareClose(K, multiplier, EDGE).ok ? mean + K * std : null;
    return {
      name,
      from: part.from,
      to: part.to,
      length,
      n: part.points.length,
      nUsed: values.length,
      mean,
      std,
      W0,
      Et,
      outlier,
      reference: refW0 === null || K === undefined ? null : { K, W0: refW0, Et: deflectionModulus(method, refW0, data) }
    };
  });

  if (short.length > 0) rec.warn({ code: "SECTION-SHORT", message: `${short.join(", ")} ngắn hơn ${dp.sections.minLengthM} m: thường nhập với đoạn kề, trừ đoạn quá yếu cần xử lý riêng.`, clause: "TCVN 8867:2025 mục F.2" });
  if (few.length > 0) rec.warn({ code: "FEW-POINTS", message: `${few.join(", ")} có ít hơn ${dp.sections.minPointsPerLane} điểm đo trên một làn: độ võng đại diện chưa đủ tin cậy.`, clause: "TCVN 8867:2025 mục 5.1.2.2" });
  if (unjustified.length > 0) rec.warn({ code: "EXCLUDED-UNJUSTIFIED", message: `${unjustified.join(", ")}: các điểm đã loại không đủ căn cứ theo tiêu chuẩn loại trừ giá trị cực trị (L_k không nhỏ hơn C, không phải giá trị cực trị, hoặc nhiều hơn số điểm Bảng E.1 cho phép xét). Khôi phục điểm đo hoặc ghi rõ lý do.`, clause: "TCVN 8867:2025 mục 6.1.3, Phụ lục E", engineeringJudgment: true });
  if (points.some((p) => p.suspect)) rec.warn({ code: "OUTLIER-SUSPECT", message: "Có điểm đo có thể là sai số thô, cần xem lại trước khi dùng. Điểm võng lớn cũng có thể là chỗ mặt đường yếu thật, khi đó giữ lại hoặc tách đoạn xử lý riêng.", clause: "TCVN 8867:2025 mục 6.1.3, Phụ lục E" });
  rec.warn({ code: "OLD-SURFACE-CONDITION", message: `Tình trạng mặt đường cũ do kỹ sư ghi nhận: ${inp.surfaceCondition}. TCCS 39 không quy định ngưỡng hư hỏng hay E_t tối thiểu; kỹ sư đánh giá việc đặt tấm trực tiếp.`, clause: "Điều 8.3.4", engineeringJudgment: true });
  return { points, sections, trace: rec.trace, warnings: rec.warnings };
}
